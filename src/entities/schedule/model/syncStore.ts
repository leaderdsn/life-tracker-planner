import { defineStore } from 'pinia'
import { computed, ref } from 'vue'

import { env } from '@/shared/config'

import { createTransport, generateHouseholdId, mergeProfiles, pruneAcks } from '../lib'
import { guestCache } from '../lib/sync/guestCache'

import { useDeviceStore } from './deviceStore'

import type {
  AlarmAck,
  AlarmKey,
  DeviceRole,
  Participant,
  ParticipantProfile,
  RingingInfo,
  ScheduleEvent,
  SharedSchedule,
  SyncedCompletion,
  SyncStatus,
  SyncTransport,
  Unsubscribe,
} from './types'

/** Links opened on other devices must not point to a local dev server. */
function appBaseUrl(): string {
  const local = /^(localhost|127.0.0.1|[::1])$/.test(location.hostname)
  if (local && env.publicUrl) return env.publicUrl.endsWith('/') ? env.publicUrl : `${env.publicUrl}/`
  return `${location.origin}${import.meta.env.BASE_URL}`
}

export const useSyncStore = defineStore('sync', () => {
  const device = useDeviceStore()
  const status = ref<SyncStatus>('off')
  const remoteSchedule = ref<SharedSchedule | null>(null)
  const remoteProfiles = ref<Record<string, ParticipantProfile>>({})
  const remoteCompletions = ref<Record<string, SyncedCompletion>>({})
  const rawRinging = ref<Record<AlarmKey, RingingInfo>>({})
  const acks = ref<Record<AlarmKey, AlarmAck>>({})
  /** bumps after every successful connect() so the admin can publish right away */
  const connectCount = ref(0)
  /** true once the remote schedule (null for a fresh household included) arrived since the last connect */
  const remoteReceived = ref(false)
  const retrying = ref(false)
  const canRetry = computed(() => status.value === 'offline' && Boolean(device.householdId))

  let transport: SyncTransport | null = null
  let connectedTo: string | null = null
  let account: string | undefined
  let cache: ReturnType<typeof guestCache> | undefined
  let unsubs: Unsubscribe[] = []

  /** Remote participants with their profiles applied; what a device without local data picks from at login. */
  const remoteParticipants = computed<Participant[]>(() =>
    remoteSchedule.value ? mergeProfiles(remoteSchedule.value.participants, remoteProfiles.value) : [],
  )

  /** Alarms that are ringing and not yet acknowledged by anyone. */
  const ringing = computed(() =>
    Object.fromEntries(Object.entries(rawRinging.value).filter(([key]) => !(key in acks.value))),
  )

  const guestLink = computed(() =>
    device.householdId
      ? `${appBaseUrl()}?guest=${device.householdId}`
      : '',
  )

  const inviteLink = computed(() => (device.householdId ? `${appBaseUrl()}?join=${device.householdId}` : ''))

  function start(requestedAccount: string | null | undefined = connectedTo === device.householdId ? account : undefined) {
    const guestAccount = requestedAccount ?? undefined
    const id = device.householdId
    if (!id || (transport && connectedTo === id && account === guestAccount)) return
    stop()
    const t = createTransport()
    transport = t
    connectedTo = id
    account = guestAccount
    cache = guestAccount ? guestCache(id, guestAccount) : undefined
    const saved = cache?.load()
    if (saved?.schedule) {
      remoteSchedule.value = saved.schedule
      remoteProfiles.value = saved.profiles
      remoteCompletions.value = saved.completions
      acks.value = pruneAcks(saved.acks, Date.now())
    }
    remoteReceived.value = false
    unsubs = [
      t.onStatus((s) => {
        if (s === 'denied') {
          cache?.clear()
          clearRemote()
        }
        status.value = s
      }),
      t.onSchedule((s) => {
        remoteSchedule.value = s
        remoteReceived.value = true
        cache?.write('schedule', s)
      }),
      t.onProfiles((p) => { remoteProfiles.value = p; cache?.write('profiles', p) }),
      t.onCompletions((c) => { remoteCompletions.value = c; cache?.write('completions', c) }),
      t.onRinging((r) => (rawRinging.value = r)),
      t.onAcks((a) => { acks.value = pruneAcks(a, Date.now()); cache?.write('acks', acks.value) }),
    ]
    void t.connect(id).then(() => {
      if (transport === t) connectCount.value++
    })
  }

  function clearRemote() {
    remoteReceived.value = false
    remoteSchedule.value = null
    remoteProfiles.value = {}
    remoteCompletions.value = {}
    rawRinging.value = {}
    acks.value = {}
  }

  async function retryConnection() {
    const id = device.householdId
    if (!id || !canRetry.value || retrying.value) return
    const current = transport
    if (!current || connectedTo !== id) {
      start(account)
      return
    }
    retrying.value = true
    try {
      if (current.retryConnection) await current.retryConnection(id)
      else {
        await current.connect(id)
        if (transport === current) connectCount.value++
      }
    } catch {
      if (transport === current && status.value === 'connecting') status.value = 'offline'
    } finally {
      if (transport === current) retrying.value = false
    }
  }

  function stop() {
    unsubs.forEach((u) => u())
    unsubs = []
    transport?.disconnect()
    transport = null
    connectedTo = null
    cache?.clear()
    cache = undefined
    account = undefined
    retrying.value = false
    remoteReceived.value = false
    if (env.firebase) clearRemote()
    status.value = 'off'
  }

  /** Creates the household on first use and connects; returns its id. */
  function enableSync(): string {
    const id = device.householdId ?? generateHouseholdId()
    device.setHousehold(id)
    start()
    return id
  }

  function pushSchedule(schedule: SharedSchedule, baseline?: SharedSchedule) {
    const result = baseline ? transport?.pushSchedule(schedule, baseline) : transport?.pushSchedule(schedule)
    return result?.catch(() => undefined)
  }

  async function prepareSchedule(snapshot: SharedSchedule) {
    if (!transport) throw new Error('Нет подключения к комнате')
    await transport.pushSchedule(snapshot, snapshot)
  }

  async function createOwnEvents(events: ScheduleEvent[], participantId: string) {
    if (!transport?.createOwnEvents) throw new Error('Нет подключения к комнате')
    await transport.createOwnEvents(events, participantId)
  }

  async function deleteOwnEvents(eventIds: string[], dates?: string[]) {
    if (!transport?.deleteOwnEvents) throw new Error('Нет подключения к комнате')
    await transport.deleteOwnEvents(eventIds, dates)
  }

  async function leaveSharedEvent(eventId: string, participantId: string) {
    if (!transport?.leaveSharedEvent) throw new Error('Нет подключения к комнате')
    await transport.leaveSharedEvent(eventId, participantId)
  }

  async function updateEventDetails(event: ScheduleEvent) {
    if (!transport?.updateEventDetails) throw new Error('Нет подключения к комнате')
    await transport.updateEventDetails(event)
  }

  async function pushProfile(participantId: string, profile: ParticipantProfile, patch?: ParticipantProfile) {
    if (!transport) return env.firebase ? 'Нет подключения к комнате' : true
    try {
      await transport.pushProfile(participantId, profile, patch)
      return true
    } catch (reason) {
      const code = (reason as { code?: string } | null)?.code
      if (code === 'PERMISSION_DENIED' || code === 'permission-denied') {
        return 'Firebase отказал в записи (PERMISSION_DENIED). Проверьте права на профиль и опубликованные правила базы.'
      }
      return reason instanceof Error ? reason.message : 'Ошибка записи профиля'
    }
  }

  function setCompletion(key: string, value: SyncedCompletion | null) {
    if (!transport) return
    if (env.firebase) return transport.setCompletion(key, value).catch(() => undefined)
    const next = { ...remoteCompletions.value }
    if (value) next[key] = value
    else delete next[key]
    remoteCompletions.value = next
    return transport.setCompletion(key, value).catch(() => undefined)
  }

  function setRinging(key: AlarmKey, info: RingingInfo | null) {
    if (!info && !(key in rawRinging.value)) return
    const next = { ...rawRinging.value }
    if (info) next[key] = info
    else delete next[key]
    rawRinging.value = next
    return transport?.setRinging(key, info).catch(() => undefined)
  }

  async function ack(key: AlarmKey, by: DeviceRole, credit?: AlarmAck['credit'], effect?: AlarmAck['effect']) {
    if (key in acks.value) return
    const current = transport
    // applied locally first so the screen reacts without waiting for the network
    acks.value = { ...acks.value, [key]: { by, at: Date.now(), ...(effect ? { effect } : {}), ...(!current && credit ? { credit } : {}) } }
    try { await current?.ack(key, by, credit, effect) }
    catch {
      // A refused score must not prevent a normal dismissal (e.g. a protected profile).
      if (credit && current === transport) await current?.ack(key, by, undefined, effect).catch(() => undefined)
    }
  }

  const silence = (key: AlarmKey) => ack(key, 'admin')

  function silenceAll() {
    Object.keys(ringing.value).forEach((key) => void silence(key))
  }

  return {
    status,
    canRetry,
    retrying,
    remoteSchedule,
    remoteProfiles,
    remoteCompletions,
    remoteParticipants,
    connectCount,
    remoteReceived,
    ringing,
    acks,
    guestLink,
    inviteLink,
    start,
    retryConnection,
    stop,
    enableSync,
    pushSchedule,
    prepareSchedule,
    createOwnEvents,
    deleteOwnEvents,
    leaveSharedEvent,
    updateEventDetails,
    pushProfile,
    setCompletion,
    setRinging,
    ack,
    silence,
    silenceAll,
  }
})
