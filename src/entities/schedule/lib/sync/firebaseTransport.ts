import { databaseKey as encodeKey, isDismissEffect, isDismissPreference } from '@/shared/lib'

import { ALARM_SOUNDS } from '../../config'

import { createEmitter } from './emitter'
import { editableEventDetails, encodeEntry, encodeRoomSchedule, mergeScheduleChanges, parseShared } from './sharedSchedule'

import type { FirebaseConfig } from '@/shared/config'

import type {
  AlarmAck,
  AlarmKey,
  AlarmSound,
  DeviceRole,
  ParticipantProfile,
  RingingInfo,
  ScheduleEvent,
  SharedSchedule,
  SyncStatus,
  SyncedCompletion,
  SyncTransport,
  Unsubscribe,
} from '../../model/types'
import type { Database } from 'firebase/database'

function decodeMap<T>(raw: unknown, fix: (v: Record<string, unknown>) => T): Record<AlarmKey, T> {
  const out: Record<AlarmKey, T> = Object.create(null)
  if (typeof raw === 'object' && raw !== null) {
    for (const [k, v] of Object.entries(raw)) {
      if (typeof v === 'object' && v !== null) {
        try { out[decodeURIComponent(k)] = fix(v as Record<string, unknown>) } catch { /* Invalid wire key. */ }
      }
    }
  }
  return out
}

function decodeCompletions(raw: unknown): Record<string, SyncedCompletion> {
  const entries = Object.entries(decodeMap(raw, (r) => r)).flatMap(([event, dates]) =>
    Object.entries(decodeMap(dates, (r): SyncedCompletion => ({
      status: r.status === 'skipped' ? 'skipped' : 'done',
      by: r.by === 'admin' || r.by === 'participant' ? r.by : 'guest',
      at: Number(r.at) || 0,
      ...(typeof r.guestBy === 'string' ? { guestBy: r.guestBy } : {}),
    }))).map(([date, mark]) => [`${event}|${date}`, mark] as const),
  )
  return Object.fromEntries(entries)
}

/** Firebase Realtime Database using the authenticated room session. */
export class FirebaseTransport implements SyncTransport {
  private config: FirebaseConfig
  private db: Database | null = null
  private base = ''
  private normalized = false
  private session = 0
  private status: SyncStatus = 'off'
  private unsubs: Unsubscribe[] = []
  private statusEmitter = createEmitter<SyncStatus>()
  private scheduleEmitter = createEmitter<SharedSchedule | null>()
  private ringingEmitter = createEmitter<Record<AlarmKey, RingingInfo>>()
  private acksEmitter = createEmitter<Record<AlarmKey, AlarmAck>>()
  private profilesEmitter = createEmitter<Record<string, ParticipantProfile>>()
  private completionsEmitter = createEmitter<Record<string, SyncedCompletion>>()

  constructor(config: FirebaseConfig) {
    this.config = config
  }

  private setStatus(status: SyncStatus) {
    this.status = status
    this.statusEmitter.emit(status)
  }

  async connect(householdId: string): Promise<void> {
    this.disconnect()
    const session = this.session
    this.base = `rooms/${householdId}/data`
    this.setStatus('connecting')
    try {
      const [{ getApps, initializeApp }, { getAuth }, rtdb] = await Promise.all([
        import('firebase/app'),
        import('firebase/auth'),
        import('firebase/database'),
      ])
      const app = getApps().find((candidate) => candidate.name === '[DEFAULT]') ?? initializeApp(this.config)
      const auth = getAuth(app)
      await auth.authStateReady()
      if (session !== this.session) return
      if (!auth.currentUser) throw new Error('Room session is required')

      const db = rtdb.getDatabase(app)
      this.db = db
      const watch = (path: string, cb: (value: unknown) => void) => {
        this.unsubs.push(rtdb.onValue(rtdb.ref(db, path), (snap) => {
          if (session === this.session) cb(snap.val())
        }, () => {
          if (session !== this.session) return
          this.disconnect()
          this.setStatus('denied')
        }))
      }

      watch('.info/connected', (on) => this.setStatus(on ? 'online' : 'offline'))
      watch(`${this.base}/schedule`, (v) => {
        this.normalized = (v as { entriesVersion?: number } | null)?.entriesVersion === 1
        this.scheduleEmitter.emit(parseShared(v))
      })
      watch(`${this.base}/ringing`, (v) =>
        this.ringingEmitter.emit(
          decodeMap(v, (r) => ({
            title: typeof r.title === 'string' ? r.title : '',
            participantNames: Array.isArray(r.participantNames) ? r.participantNames.map(String) : [],
            startedAt: Number(r.startedAt) || 0,
          })),
        ),
      )
      watch(`${this.base}/acks`, (v) =>
        this.acksEmitter.emit(
          decodeMap(v, (r): AlarmAck => {
            const credit = r.credit as Partial<NonNullable<AlarmAck['credit']>> | null | undefined
            const { participantKey, eventKey, date } = credit ?? {}
            return { by: r.by === 'admin' ? 'admin' : 'guest', at: Number(r.at) || 0,
              ...(isDismissEffect(r.effect) ? { effect: r.effect } : {}),
              ...(r.by === 'guest' && typeof participantKey === 'string' && typeof eventKey === 'string' && typeof date === 'string'
                ? { credit: { participantKey, eventKey, date } } : {}) }
          }),
        ),
      )
      watch(`${this.base}/profiles`, (v) =>
        this.profilesEmitter.emit(
          decodeMap(v, (r): ParticipantProfile => ({
            ...(isDismissPreference(r.dismissEffect) ? { dismissEffect: r.dismissEffect } : {}),
            ...(typeof r.avatar === 'string' ? { avatar: r.avatar } : {}),
            ...(ALARM_SOUNDS.find((s) => s === r.alarmSound) ? { alarmSound: r.alarmSound as AlarmSound } : {}),
          })),
        ),
      )
      watch(`${this.base}/completions`, (v) =>
        this.completionsEmitter.emit(decodeCompletions(v)),
      )
    } catch {
      if (session === this.session) this.setStatus('offline')
    }
  }

  disconnect(): void {
    this.session++
    this.unsubs.forEach((u) => u())
    this.unsubs = []
    this.db = null
    this.normalized = false
    this.setStatus('off')
  }

  async retryConnection(householdId: string): Promise<void> {
    const db = this.db
    if (!db) return this.connect(householdId)
    const session = this.session
    const { goOffline, goOnline } = await import('firebase/database')
    if (session !== this.session || this.status !== 'offline') return
    // Reset the SDK's reconnect delay while retaining subscriptions and pending writes.
    goOffline(db)
    goOnline(db)
  }

  getStatus = () => this.status
  onStatus = (cb: (status: SyncStatus) => void) => this.statusEmitter.on(cb)
  onSchedule = (cb: (schedule: SharedSchedule | null) => void) => this.scheduleEmitter.on(cb)
  onRinging = (cb: (ringing: Record<AlarmKey, RingingInfo>) => void) => this.ringingEmitter.on(cb)
  onAcks = (cb: (acks: Record<AlarmKey, AlarmAck>) => void) => this.acksEmitter.on(cb)

  onProfiles = (cb: (profiles: Record<string, ParticipantProfile>) => void) => this.profilesEmitter.on(cb)
  onCompletions = (cb: (completions: Record<string, SyncedCompletion>) => void) => this.completionsEmitter.on(cb)

  private async write(path: string, value: unknown) {
    if (!this.db) throw new Error('Нет подключения к комнате')
    const savedDb = this.db
    const session = this.session
    const base = this.base
    const { ref, set } = await import('firebase/database')
    if (this.session !== session) throw new Error('Подключение к комнате изменилось')
    // the database rejects undefined; a JSON round trip drops it
    await set(ref(savedDb, `${base}/${path}`), value === null ? null : JSON.parse(JSON.stringify(value)))
  }

  async pushSchedule(schedule: SharedSchedule, baseline?: SharedSchedule): Promise<void> {
    const db = this.db
    if (!db) throw new Error('Нет подключения к комнате')
    const session = this.session
    const base = this.base
    const { ref, get, runTransaction } = await import('firebase/database')
    const target = ref(db, `${base}/schedule`)
    await get(target) // Hydrate the transaction's local view even when joining a room for the first time.
    if (session !== this.session) throw new Error('Подключение к комнате изменилось')
    // Firebase retries on concurrent updates; do not overwrite unrelated participant changes.
    await runTransaction(target, (raw: unknown) => {
      const current = parseShared(raw)
      return encodeRoomSchedule(current && baseline ? mergeScheduleChanges(current, baseline, schedule) : schedule)
    }, { applyLocally: false })
  }

  updateEventDetails(event: ScheduleEvent): Promise<void> {
    const key = encodeKey(event.id)
    // Keep an explicit empty note so clearing also overrides legacy notes stored outside details.
    return this.write(this.normalized ? `schedule/entries/${key}/details` : `schedule/eventDetails/${key}`, { ...editableEventDetails(event), note: event.note ?? '' })
  }

  async createOwnEvents(events: ScheduleEvent[], participantId: string): Promise<void> {
    const db = this.db
    if (!db) throw new Error('Нет подключения к комнате')
    const session = this.session
    const base = this.base
    const { ref, update } = await import('firebase/database')
    if (session !== this.session) throw new Error('Подключение к комнате изменилось')
    const entries = events.map((event) => [encodeKey(event.id), encodeEntry({ ...event, participantIds: [participantId], shared: undefined })])
    await update(ref(db, `${base}/schedule/entries`), JSON.parse(JSON.stringify(Object.fromEntries(entries))))
  }

  async deleteOwnEvents(eventIds: string[], dates?: string[]): Promise<void> {
    const changes: Record<string, true | null> = {}
    for (const id of eventIds) {
      const key = encodeKey(id)
      if (dates) {
        for (const date of dates) changes[`${key}/excluded/${encodeKey(date)}`] = true
      } else changes[key] = null
    }
    if (!Object.keys(changes).length) return
    const db = this.db
    if (!db) throw new Error('Нет подключения к комнате')
    const session = this.session
    const base = this.base
    const { ref, update } = await import('firebase/database')
    if (session !== this.session) throw new Error('Подключение к комнате изменилось')
    await update(ref(db, `${base}/schedule/entries`), changes)
  }

  leaveSharedEvent(eventId: string, participantId: string): Promise<void> {
    return this.write(`schedule/entries/${encodeKey(eventId)}/members/${encodeKey(participantId)}`, null)
  }

  setRinging(key: AlarmKey, info: RingingInfo | null): Promise<void> {
    return this.write(`ringing/${encodeKey(key)}`, info)
  }

  async pushProfile(participantId: string, profile: ParticipantProfile, patch?: ParticipantProfile): Promise<void> {
    const path = `profiles/${encodeKey(participantId)}`
    if (!patch) return this.write(path, { ...profile, at: Date.now() })
    const db = this.db
    if (!db) throw new Error('Нет подключения к комнате')
    const session = this.session
    const base = this.base
    const { ref, update } = await import('firebase/database')
    if (session !== this.session) throw new Error('Подключение к комнате изменилось')
    const fields = Object.fromEntries(Object.entries(patch).map(([field, value]) => [field, value ?? null]))
    await update(ref(db, `${base}/${path}`), { ...fields, at: Date.now() })
  }

  setCompletion(key: string, value: SyncedCompletion | null): Promise<void> {
    const split = key.lastIndexOf('|')
    if (split < 1) return Promise.resolve()
    return this.write(`completions/${encodeKey(key.slice(0, split))}/${encodeKey(key.slice(split + 1))}`, value)
  }

  ack(key: AlarmKey, by: DeviceRole, credit?: AlarmAck['credit'], effect?: AlarmAck['effect']): Promise<void> {
    return this.write(`acks/${encodeKey(key)}`, { by, at: Date.now(), ...(effect ? { effect } : {}), ...(credit ? { credit } : {}) })
  }
}
