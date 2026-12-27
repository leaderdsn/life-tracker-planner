import { databaseKey as encodeKey } from '@/shared/lib'

import { ALARM_SOUNDS } from '../../config'

import { createEmitter } from './emitter'
import { parseShared } from './sharedSchedule'

import type { FirebaseConfig } from '@/shared/config'

import type {
  AlarmAck,
  AlarmKey,
  AlarmSound,
  DeviceRole,
  ParticipantProfile,
  RingingInfo,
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
    }))).map(([date, mark]) => [`${event}|${date}`, mark] as const),
  )
  return Object.fromEntries(entries)
}

/** Firebase Realtime Database using the authenticated room session. */
export class FirebaseTransport implements SyncTransport {
  private config: FirebaseConfig
  private db: Database | null = null
  private base = ''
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
      watch(`${this.base}/schedule`, (v) => this.scheduleEmitter.emit(parseShared(v)))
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
          decodeMap(v, (r): AlarmAck => ({ by: r.by === 'admin' ? 'admin' : 'guest', at: Number(r.at) || 0 })),
        ),
      )
      watch(`${this.base}/profiles`, (v) =>
        this.profilesEmitter.emit(
          decodeMap(v, (r): ParticipantProfile => ({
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
    this.setStatus('off')
  }

  getStatus = () => this.status
  onStatus = (cb: (status: SyncStatus) => void) => this.statusEmitter.on(cb)
  onSchedule = (cb: (schedule: SharedSchedule | null) => void) => this.scheduleEmitter.on(cb)
  onRinging = (cb: (ringing: Record<AlarmKey, RingingInfo>) => void) => this.ringingEmitter.on(cb)
  onAcks = (cb: (acks: Record<AlarmKey, AlarmAck>) => void) => this.acksEmitter.on(cb)

  onProfiles = (cb: (profiles: Record<string, ParticipantProfile>) => void) => this.profilesEmitter.on(cb)
  onCompletions = (cb: (completions: Record<string, SyncedCompletion>) => void) => this.completionsEmitter.on(cb)

  private async write(path: string, value: unknown) {
    if (!this.db) return
    const savedDb = this.db
    const session = this.session
    const base = this.base
    const { ref, set } = await import('firebase/database')
    if (this.session !== session) return
    // the database rejects undefined; a JSON round trip drops it
    await set(ref(savedDb, `${base}/${path}`), value === null ? null : JSON.parse(JSON.stringify(value)))
  }

  pushSchedule(schedule: SharedSchedule): Promise<void> {
    const participants = schedule.participants.map((p) => ({ ...p, pinHash: null }))
    const settings = { ...schedule.settings, adminPinHash: null }
    const roster = Object.fromEntries(participants.map((p) => [encodeKey(p.id), p.id]))
    const assignments = Object.fromEntries(schedule.events.map((e) => [encodeKey(e.id),
      Object.fromEntries(e.participantIds.filter((id) => Object.prototype.hasOwnProperty.call(roster, encodeKey(id))).map((id) => [encodeKey(id), true])),
    ]))
    return this.write('schedule', { ...schedule, participants, settings, roster, assignments })
  }

  setRinging(key: AlarmKey, info: RingingInfo | null): Promise<void> {
    return this.write(`ringing/${encodeKey(key)}`, info)
  }

  pushProfile(participantId: string, profile: ParticipantProfile): Promise<void> {
    // the stamp keeps the node alive when every field was cleared, since empty nodes vanish
    return this.write(`profiles/${encodeKey(participantId)}`, { ...profile, at: Date.now() })
  }

  setCompletion(key: string, value: SyncedCompletion | null): Promise<void> {
    const split = key.lastIndexOf('|')
    if (split < 1) return Promise.resolve()
    return this.write(`completions/${encodeKey(key.slice(0, split))}/${encodeKey(key.slice(split + 1))}`, value)
  }

  ack(key: AlarmKey, by: DeviceRole): Promise<void> {
    return this.write(`acks/${encodeKey(key)}`, { by, at: Date.now() })
  }
}
