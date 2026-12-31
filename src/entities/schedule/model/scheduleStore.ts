import { defineStore } from 'pinia'
import { computed, ref, watch } from 'vue'

import { env } from '@/shared/config'
import { parseIsoDate, toIsoDate } from '@/shared/lib'

import { createEmptySnapshot, GUEST_CACHE_KEY, PUSH_DELAY_MS, SCHEMA_VERSION, STORAGE_KEY, UNDO_TIMEOUT_MS } from '../config'
import {
  canEdit,
  canToggle,
  completionKey,
  effectiveCompletionFor,
  findConflicts,
  hashParticipantPin,
  load,
  mergeCompletions,
  mergeProfiles,
  normalizeEvent,
  occurrences,
  parseShared,
  parseSnapshot,
  progress,
  randomId,
  save,
  slugify,
  toProfile,
  toShared,
  uniqueId,
  withoutProfile,
} from '../lib'
import type { CompletionSyncState, ImportPlan } from '../lib'
import { occurrenceRefKey, planReschedule } from '../lib/reschedule'
import type { OccurrenceEdit } from '../lib/reschedule'
import { editableEventDetails } from '../lib/sync/sharedSchedule'

import { useDeviceStore } from './deviceStore'
import { useSyncStore } from './syncStore'

import type {
  Completion,
  IsoDate,
  Participant,
  ParticipantProfile,
  ProgressCounter,
  ScheduleEvent,
  ScheduleSnapshot,
  Settings,
  SharedSchedule,
} from './types'

type NewEvent = Omit<ScheduleEvent, 'id'>

const SAVE_DELAY_MS = 300

type RemoteCache = { schedule: SharedSchedule; profiles: Record<string, ParticipantProfile> }

function loadRemoteCache(): RemoteCache | null {
  try {
    const raw = JSON.parse(localStorage.getItem(GUEST_CACHE_KEY) ?? 'null') as { profiles?: unknown } | null
    const schedule = parseShared(raw)
    if (!schedule) return null
    const profiles = typeof raw?.profiles === 'object' && raw.profiles !== null ? raw.profiles : {}
    return { schedule, profiles: profiles as Record<string, ParticipantProfile> }
  } catch {
    return null
  }
}

function saveRemoteCache(cache: RemoteCache) {
  try {
    localStorage.setItem(GUEST_CACHE_KEY, JSON.stringify({ ...cache.schedule, profiles: cache.profiles }))
  } catch {
    // The cache only helps offline boots.
  }
}

const fromShared = (shared: SharedSchedule): ScheduleSnapshot => ({ ...shared, completions: [] })

const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value))

const NO_PROGRESS: ProgressCounter = { done: 0, total: 0 }

export const useScheduleStore = defineStore('schedule', () => {
  const cloud = Boolean(env.firebase)
  const device = useDeviceStore()
  const sync = useSyncStore()
  const isGuest = computed(() => device.role === 'guest')
  const isParticipant = computed(() => device.role === 'participant')
  const isAdmin = computed(() => device.role === 'admin')
  /** guest and participant devices mirror the shared copy instead of owning data */
  const isRemote = computed(() => !isAdmin.value)

  const initialRemote = (): ScheduleSnapshot => {
    // Same-device guest: no remote copy yet, fall back to the admin's local data (read-only).
    const cached = loadRemoteCache()
    if (cached) {
      const data = fromShared(cached.schedule)
      return { ...data, participants: mergeProfiles(data.participants, cached.profiles) }
    }
    const local = load()
    return local ? { ...local, completions: [] } : createEmptySnapshot()
  }
  const initial = cloud ? createEmptySnapshot() : isRemote.value ? initialRemote() : (load() ?? createEmptySnapshot())
  const participants = ref<Participant[]>(initial.participants)
  const events = ref<ScheduleEvent[]>(initial.events)
  const completions = ref<Completion[]>(initial.completions)
  const settings = ref<Settings>(initial.settings)

  const ownParticipant = computed(() =>
    isParticipant.value ? participants.value.find((p) => p.id === device.participantId) : undefined,
  )
  const ownEvents = computed(() => {
    const id = device.participantId
    return isParticipant.value && id ? events.value.filter((e) => e.participantIds.includes(id)) : []
  })

  const sortedParticipants = computed(() => [...participants.value].sort((a, b) => a.order - b.order))
  const participantById = computed(() => (id: string) => participants.value.find((p) => p.id === id))
  const eventsOf = computed(
    () => (id: string) =>
      id === 'all' ? events.value : events.value.filter((e) => e.participantIds.includes(id)),
  )
  const titles = computed(() =>
    [...new Set(events.value.map((e) => e.title))].sort((a, b) => a.localeCompare(b, 'ru')),
  )
  const conflictIds = computed(() => new Set(findConflicts(events.value).flatMap((c) => c.eventIds)))

  function snapshot(): ScheduleSnapshot {
    return {
      version: SCHEMA_VERSION,
      participants: participants.value,
      events: events.value,
      completions: completions.value,
      settings: settings.value,
    }
  }

  let saveTimer: ReturnType<typeof setTimeout> | undefined
  let pushTimer: ReturnType<typeof setTimeout> | undefined
  let applyingCloud = false
  let pendingBase: SharedSchedule | undefined
  watch(
    [participants, events, completions, settings],
    () => {
      if (cloud || !isAdmin.value) return
      clearTimeout(saveTimer)
      saveTimer = setTimeout(() => save(clone(snapshot())), SAVE_DELAY_MS)
    },
    { deep: true },
  )

  function pushNow() {
    pushTimer = undefined
    const baseline = pendingBase
    pendingBase = undefined
    if (isAdmin.value && sync.remoteReceived) void sync.pushSchedule(clone(toShared(snapshot())), baseline)
  }

  // Admin publishes changes (last write wins); profiles and completions travel separately.
  watch(
    [participants, events, settings],
    () => {
      if (!isAdmin.value || applyingCloud) return
      if (cloud && sync.remoteReceived) pendingBase ??= clone(sync.remoteSchedule ?? toShared(createEmptySnapshot()))
      clearTimeout(pushTimer)
      pushTimer = setTimeout(pushNow, PUSH_DELAY_MS)
    },
    { deep: true, flush: cloud ? 'sync' : 'pre' },
  )
  watch(
    () => sync.status,
    (status) => !cloud && status === 'online' && pushNow(),
  )
  watch(() => sync.connectCount, () => { if (!cloud) pushNow() })

  /** An admin device never writes before it has seen the remote copy; a non-empty remote wins over local data. */
  function adoptRemoteAsAdmin() {
    if (!isAdmin.value || !device.householdId || !sync.remoteReceived) return
    const remote = sync.remoteSchedule
    if (!remote) {
      pushNow()
      return
    }
    clearTimeout(pushTimer)
    participants.value = mergeProfiles(clone(remote.participants), sync.remoteProfiles)
    events.value = clone(remote.events)
    settings.value = clone(remote.settings)
  }
  watch(() => sync.remoteReceived, () => { if (!cloud) adoptRemoteAsAdmin() })

  // Guest and participant mirror the remote copy and keep the last one for offline boots.
  const cachedProfiles = cloud ? {} : loadRemoteCache()?.profiles ?? {}

  function applyRemote() {
    const profiles = { ...cachedProfiles, ...sync.remoteProfiles }
    const remote = sync.remoteSchedule
    if (remote) {
      participants.value = mergeProfiles(remote.participants, profiles)
      events.value = remote.events
      settings.value = remote.settings
      saveRemoteCache({ schedule: clone(remote), profiles: clone(profiles) })
    } else {
      participants.value = mergeProfiles(participants.value, profiles)
    }
  }

  if (cloud) {
    watch([() => sync.remoteSchedule, () => sync.remoteReceived], ([remote, received]) => {
      if (received && isAdmin.value && pushTimer !== undefined) return
      applyingCloud = true
      try {
        const data = remote ?? createEmptySnapshot()
        participants.value = mergeProfiles(clone(data.participants), sync.remoteProfiles)
        events.value = clone(data.events)
        settings.value = clone(data.settings)
      } finally { applyingCloud = false }
    })
    watch(() => sync.remoteProfiles, (profiles, previous) => {
      applyingCloud = true
      try {
        const base = participants.value.map((p) => p.id in previous && !(p.id in profiles) ? withoutProfile(p) : p)
        participants.value = mergeProfiles(base, profiles)
      }
      finally { applyingCloud = false }
    })
  }

  watch(
    [() => sync.remoteSchedule, () => sync.remoteProfiles],
    () => {
      if (!cloud && isRemote.value) applyRemote()
    },
    { immediate: true },
  )

  // Admin takes profile changes made by participants; local ones are published once connected.
  let seedProfiles = false
  watch(
    () => sync.remoteProfiles,
    (remote) => {
      if (cloud || !isAdmin.value) return
      participants.value = mergeProfiles(participants.value, remote)
      if (!seedProfiles) return
      seedProfiles = false
      for (const p of participants.value) {
        const profile = toProfile(p)
        if (!(p.id in remote) && Object.keys(profile).length) void sync.pushProfile(p.id, profile)
      }
    },
  )

  // Completions: per-key last write wins on every device; the local copy is kept.
  const syncState: CompletionSyncState = { stamps: {}, known: new Set() }
  let seedCompletions = false
  watch(
    () => sync.remoteCompletions,
    (remote) => {
      if (cloud) {
        // The Firebase SDK emits optimistic writes and the server's rollback or confirmation.
        completions.value = mergeCompletions([], remote, { stamps: {}, known: new Set() })
        return
      }
      completions.value = mergeCompletions(completions.value, remote, syncState)
      syncState.known = new Set(Object.keys(remote))
      if (!seedCompletions || !isAdmin.value) return
      seedCompletions = false
      for (const c of completions.value) {
        const key = completionKey(c.eventId, c.date)
        if (!(key in remote)) void sync.setCompletion(key, {
          status: c.status, by: c.guestBy ? 'guest' : 'admin', at: Date.now(),
          ...(c.guestBy ? { guestBy: c.guestBy } : {}),
        })
      }
    },
  )
  watch(
    () => sync.connectCount,
    () => {
      if (cloud) return
      seedProfiles = true
      seedCompletions = true
      syncState.known = new Set()
    },
  )

  /** Applies a local change to the marks and publishes the difference. */
  function commitCompletions(next: Completion[]) {
    const before = new Map(completions.value.map((c) => [completionKey(c.eventId, c.date), c]))
    const after = new Map(next.map((c) => [completionKey(c.eventId, c.date), c]))
    const at = Date.now()
    for (const [key, c] of after) {
      if (before.get(key)?.status === c.status && before.get(key)?.guestBy === c.guestBy) continue
      syncState.stamps[key] = at
      const guestBy = c.guestBy ? { guestBy: c.guestBy } : {}
      const by = isAdmin.value && c.guestBy ? 'guest' : device.role
      void sync.setCompletion(key, { status: c.status, by, at, ...guestBy })
    }
    for (const key of before.keys()) {
      if (after.has(key)) continue
      syncState.stamps[key] = at
      void sync.setCompletion(key, null)
    }
    completions.value = next
  }

  // Switching role on this device swaps the data set.
  watch(isRemote, (remote) => {
    if (cloud) return
    clearTimeout(saveTimer)
    clearTimeout(pushTimer)
    if (remote) {
      restore(initialRemote())
      applyRemote()
    } else if (!device.householdId || !participants.value.length) {
      restore(load() ?? createEmptySnapshot())
    }
    adoptRemoteAsAdmin()
  })

  // Without Firebase an admin tab in the same browser is the only source; follow its saves.
  if (!env.firebase && typeof window !== 'undefined') {
    window.addEventListener('storage', (e) => {
      if (e.key !== STORAGE_KEY || !isRemote.value) return
      const local = load()
      if (!local) return
      participants.value = mergeProfiles(local.participants, sync.remoteProfiles)
      events.value = local.events
      settings.value = local.settings
    })
  }

  function assertEditable() {
    if (canEdit(device.role)) return
    throw new Error(
      isGuest.value ? 'На гостевом экране расписание нельзя менять' : 'Расписание может менять только администратор',
    )
  }

  if (device.householdId) sync.start()

  const undoSnapshot = ref<ScheduleSnapshot | null>(null)
  const canUndo = computed(() => undoSnapshot.value !== null)
  let undoTimer: ReturnType<typeof setTimeout> | undefined

  watch(() => device.householdId, () => {
    if (!cloud) return
    clearTimeout(pushTimer)
    pushTimer = undefined
    pendingBase = undefined
    clearTimeout(undoTimer)
    undoSnapshot.value = null
    syncState.stamps = {}
    syncState.known.clear()
    completions.value = []
  }, { flush: 'sync' })

  function rememberForUndo() {
    undoSnapshot.value = clone(snapshot())
    clearTimeout(undoTimer)
    undoTimer = setTimeout(() => (undoSnapshot.value = null), UNDO_TIMEOUT_MS)
  }

  function restore(data: ScheduleSnapshot) {
    participants.value = data.participants
    events.value = data.events
    if (isAdmin.value) {
      commitCompletions(data.completions)
      if (cloud) data.participants.forEach((p) => { void sync.pushProfile(p.id, toProfile(p)) })
    } else completions.value = data.completions
    settings.value = data.settings
  }

  function undo(): boolean {
    if (!undoSnapshot.value) return false
    restore(undoSnapshot.value)
    undoSnapshot.value = null
    clearTimeout(undoTimer)
    return true
  }

  function addParticipant({ name, color, id }: { name: string; color: string; id?: string }): Participant {
    assertEditable()
    const trimmed = name.trim()
    if (!trimmed) throw new Error('Введите имя')
    const participant: Participant = {
      id: id ?? uniqueId(slugify(trimmed), new Set(participants.value.map((p) => p.id))),
      name: trimmed,
      color,
      order: participants.value.reduce((max, p) => Math.max(max, p.order), -1) + 1,
    }
    participants.value.push(participant)
    return participant
  }

  function updateParticipant(id: string, patch: Partial<Omit<Participant, 'id'>>) {
    assertEditable()
    const p = participants.value.find((x) => x.id === id)
    if (!p) return
    if (patch.name !== undefined && !patch.name.trim()) throw new Error('Введите имя')
    Object.assign(p, patch, patch.name !== undefined ? { name: patch.name.trim() } : {})
    if ('avatar' in patch || 'alarmSound' in patch || 'dismissEffect' in patch) void sync.pushProfile(id, toProfile(p))
  }

  /** Sets or clears a participant's PIN, salted with the household and participant. */
  function setParticipantPin(id: string, pin: string | null): Promise<void> {
    assertEditable()
    const household = device.householdId
    return (pin ? hashParticipantPin(pin, id, household) : Promise.resolve(null)).then((pinHash) =>
      updateParticipant(id, { pinHash }),
    )
  }

  function updateProfile(id: string, patch: ParticipantProfile) {
    if (!isAdmin.value && !(isParticipant.value && device.participantId === id)) {
      throw new Error('Можно менять только свой профиль')
    }
    const i = participants.value.findIndex((x) => x.id === id)
    const current = participants.value[i]
    if (!current) return false
    const next: Participant = { ...current }
    if ('avatar' in patch) {
      if (patch.avatar) next.avatar = patch.avatar
      else delete next.avatar
    }
    if ('dismissEffect' in patch) {
      if (patch.dismissEffect) next.dismissEffect = patch.dismissEffect
      else delete next.dismissEffect
    }
    if ('alarmSound' in patch) {
      if (patch.alarmSound) next.alarmSound = patch.alarmSound
      else delete next.alarmSound
    }
    // In a cloud room the profile listener applies the write and its eventual server result.
    if (!cloud) participants.value[i] = next
    return sync.pushProfile(id, toProfile(next), patch)
  }

  /** Same permissions as updateProfile: a participant device may only touch its own participant. */
  const updateOwnProfile = updateProfile

  function removeParticipant(id: string) {
    assertEditable()
    rememberForUndo()
    participants.value = participants.value.filter((p) => p.id !== id)
    const gone = new Set<string>()
    events.value = events.value.flatMap((e) => {
      if (!e.participantIds.includes(id)) return [e]
      const rest = e.participantIds.filter((x) => x !== id)
      if (!rest.length) {
        gone.add(e.id)
        return []
      }
      return [{ ...e, participantIds: rest }]
    })
    commitCompletions(completions.value.filter((c) => !gone.has(c.eventId)))
  }

  function addEvents(list: NewEvent[]): ScheduleEvent[] {
    assertEditable()
    const taken = new Set(events.value.map((e) => e.id))
    const created = list.map((e) => {
      const id = randomId(taken)
      taken.add(id)
      return normalizeEvent({ ...e, id })
    })
    events.value.push(...created)
    return created
  }

  function addEvent(event: NewEvent): ScheduleEvent {
    return addEvents([event])[0] as ScheduleEvent
  }

  function updateEvent(id: string, patch: Partial<Omit<ScheduleEvent, 'id'>>) {
    assertEditable()
    const index = events.value.findIndex((e) => e.id === id)
    const current = events.value[index]
    if (!current) return
    events.value[index] = normalizeEvent({ ...current, ...patch, id, needsReview: undefined })
  }

  function weeklySeries(event: ScheduleEvent): ScheduleEvent[] {
    if (!event.day || event.date) return [event]
    if (event.seriesId) return events.value.filter((other) => other.seriesId === event.seriesId && other.day && !other.date)
    // Legacy entries have no series ID. Compare the schedule details and the full roster.
    const signature = (item: ScheduleEvent) => JSON.stringify([
      item.title, item.start, item.end, item.place, item.note, item.category, item.remindBefore,
      item.showInAll, item.shared, item.needsReview, [...item.participantIds].sort(),
    ])
    const key = signature(event)
    return events.value.filter((other) => other.day && !other.date && !other.seriesId && signature(other) === key)
  }

  function replaceWeeklySeries(id: string, drafts: NewEvent[]) {
    assertEditable()
    const event = events.value.find((item) => item.id === id)
    if (!event || !drafts.length) throw new Error('Занятие больше недоступно')
    const members = weeklySeries(event)
    const existing = new Set(members.map((item) => item.id))
    const taken = new Set(events.value.map((item) => item.id))
    const seriesId = event.seriesId ?? randomId(new Set(events.value.map((item) => item.seriesId ?? '')))
    const kept = new Set<string>()
    const next = drafts.map((draft) => {
      const match = members.find((item) => item.day === draft.day) ??
        (drafts.length === 1 && (draft.date || members.length === 1) ? event : undefined)
      const nextId = match?.id ?? randomId(taken)
      taken.add(nextId)
      kept.add(nextId)
      return normalizeEvent({ ...draft, id: nextId, seriesId, needsReview: undefined,
        excludedDates: match?.day === draft.day ? match?.excludedDates : undefined })
    })
    rememberForUndo()
    events.value = [...events.value.filter((item) => !existing.has(item.id)), ...next]
    if (members.some((item) => !kept.has(item.id))) {
      commitCompletions(completions.value.filter((item) => !existing.has(item.eventId) || kept.has(item.eventId)))
    }
  }

  function canEditEvent(event: Pick<ScheduleEvent, 'participantIds'> | undefined) {
    return Boolean(event && (isAdmin.value || (isParticipant.value && device.canEditAssigned &&
      device.participantId && event.participantIds.includes(device.participantId))))
  }

  const canManageOwnEvents = computed(() => cloud && isParticipant.value && !!device.participantId && device.eventManagement !== null)

  function canDeleteOwnEvent(event: ScheduleEvent | undefined) {
    return Boolean(canManageOwnEvents.value && event && !event.shared && event.participantIds.length === 1 && event.participantIds[0] === device.participantId)
  }

  function canLeaveSharedEvent(event: ScheduleEvent | undefined) {
    return Boolean(canManageOwnEvents.value && device.eventManagement === 'own-and-leave' && event &&
      event.participantIds.length > 1 && device.participantId && event.participantIds.includes(device.participantId))
  }

  async function prepareRoomEvents() {
    if (!isAdmin.value || !sync.remoteReceived) throw new Error('Расписание комнаты ещё не загружено')
    await sync.prepareSchedule(clone(sync.remoteSchedule ?? toShared(createEmptySnapshot())))
  }

  async function addOwnEvents(list: NewEvent[]) {
    const id = device.participantId
    if (!canManageOwnEvents.value || !id) throw new Error('Нет права добавлять занятия')
    const created = list.map((event) => normalizeEvent({ ...editableEventDetails({ ...event, id: '' }), id: crypto.randomUUID(), participantIds: [id] }))
    await sync.createOwnEvents(created, id)
  }

  function canExcludeDates(event: ScheduleEvent | undefined, dates: IsoDate[]) {
    return !!event?.day && !event.date && dates.length > 0 && dates.every((date) => {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false
      const day = parseIsoDate(date)
      return toIsoDate(day) === date && occurrences([event], day, day).length > 0
    })
  }

  async function deleteOwnEvent(id: string, dates?: IsoDate[]) {
    const event = events.value.find((item) => item.id === id)
    if (!event || !canDeleteOwnEvent(event)) throw new Error('Нет права удалять это занятие')
    if (dates && !canExcludeDates(event, dates)) throw new Error('На одну из выбранных дат занятия уже нет')
    const series = dates ? [event] : weeklySeries(event)
    if (!series.every(canDeleteOwnEvent)) throw new Error('Нет права удалить всю серию')
    await sync.deleteOwnEvents(series.map((member) => member.id), dates ? [...new Set(dates)] : undefined)
  }

  async function leaveSharedEvent(id: string) {
    const participantId = device.participantId
    if (!participantId || !canLeaveSharedEvent(events.value.find((item) => item.id === id))) throw new Error('Нельзя выйти из этого занятия')
    await sync.leaveSharedEvent(id, participantId)
  }

  async function editAssignedEvent(id: string, patch: Partial<Omit<ScheduleEvent, 'id'>>) {
    const event = events.value.find((item) => item.id === id)
    if (!cloud || !isParticipant.value || !event || !canEditEvent(event)) throw new Error('Нет права редактировать это занятие')
    const next = normalizeEvent({ ...event, ...editableEventDetails({ ...event, ...patch }) })
    if (next.day && next.day !== event.day && weeklySeries(event).some((item) => item.day === next.day)) {
      throw new Error('В этот день занятие серии уже есть')
    }
    await sync.updateEventDetails(next)
  }

  function confirmEvent(id: string) {
    assertEditable()
    const e = events.value.find((x) => x.id === id)
    if (e) delete e.needsReview
  }

  function removeEvent(id: string, scope: 'single' | 'series' = 'single') {
    assertEditable()
    const event = events.value.find((item) => item.id === id)
    if (!event) return
    const members = scope === 'series' ? weeklySeries(event) : [event]
    const removed = new Set(members.map((member) => member.id))
    rememberForUndo()
    events.value = events.value.filter((item) => !removed.has(item.id))
    commitCompletions(completions.value.filter((item) => !removed.has(item.eventId)))
  }

  function removeEventOccurrence(id: string, date: IsoDate): boolean {
    return removeEventOccurrences(id, [date])
  }

  function canRescheduleOccurrence(event: ScheduleEvent, date: IsoDate, now = Date.now()) {
    if (!isAdmin.value) return false
    const day = parseIsoDate(date)
    const dayOccs = occurrences(events.value, day, day)
    const occurrence = dayOccs.find((item) => item.event.id === event.id)
    return !!occurrence && event.participantIds.every((pid) => {
      const state = effectiveCompletionFor(occurrence, pid, dayOccs, completions.value, settings.value.autoComplete, now)
      return state !== 'done' && state !== 'auto'
    })
  }

  function previewReschedule(edits: OccurrenceEdit[], allocate = false) {
    assertEditable()
    let sequence = 0
    const plan = planReschedule(events.value, edits, (taken) => {
      if (allocate) return randomId(taken)
      let id: string
      do { id = `reschedule-draft-${++sequence}` } while (taken.has(id))
      return id
    })
    for (const { eventId, date } of plan.changed) {
      const event = events.value.find((item) => item.id === eventId)
      if (!event || !canRescheduleOccurrence(event, date)) throw new Error('Завершённое занятие нельзя изменить переносом')
    }
    return plan
  }

  function applyReschedule(edits: OccurrenceEdit[]) {
    const plan = previewReschedule(edits, true)
    if (plan.conflicts.length) throw new Error('Сначала устраните пересечения занятий')
    if (!plan.changed.length) return false
    const affected = new Set(plan.changed.map(occurrenceRefKey))
    rememberForUndo()
    events.value = plan.events
    commitCompletions(completions.value.filter((c) => !affected.has(occurrenceRefKey(c))))
    return true
  }

  function removeEventOccurrences(id: string, dates: IsoDate[]): boolean {
    assertEditable()
    const event = events.value.find((item) => item.id === id)
    if (!event || !canExcludeDates(event, dates)) return false
    rememberForUndo()
    const selected = new Set(dates)
    event.excludedDates = [...new Set([...(event.excludedDates ?? []), ...selected])].sort()
    commitCompletions(completions.value.filter((c) => c.eventId !== id || !selected.has(c.date)))
    return true
  }

  function completionFor(eventId: string, date: IsoDate): Completion | undefined {
    return completions.value.find((c) => c.eventId === eventId && c.date === date)
  }

  /** Cycle: auto -> skipped, skipped -> cleared, none -> done, done -> none. A participant may only mark own events. */
  function toggleCompletion(eventId: string, date: IsoDate, participantId?: string) {
    const event = events.value.find((e) => e.id === eventId)
    if (!isAdmin.value) {
      const own = device.participantId
      if (!canToggle(device.role, own, event) || (participantId !== undefined && participantId !== own)) {
        throw new Error(
          isGuest.value ? 'На гостевом экране расписание нельзя менять' : 'Можно отмечать только свои занятия',
        )
      }
    }
    const pid = participantId ?? (isParticipant.value ? (device.participantId ?? undefined) : event?.participantIds[0])
    const day = parseIsoDate(date)
    const dayOccs = occurrences(events.value, day, day)
    const occ = dayOccs.find((o) => o.event.id === eventId)
    const state =
      occ && pid
        ? effectiveCompletionFor(occ, pid, dayOccs, completions.value, settings.value.autoComplete, Date.now())
        : completionFor(eventId, date)?.status ?? null
    const next = completions.value.filter((c) => !(c.eventId === eventId && c.date === date))
    if (state === 'auto') next.push({ eventId, date, status: 'skipped' })
    else if (state === null) next.push({ eventId, date, status: 'done' })
    commitCompletions(next)
  }

  function ownOccurrences(from: Date, to: Date) {
    return occurrences(ownEvents.value, from, to)
  }

  function ownProgress(from: Date, to: Date, now = Date.now()): ProgressCounter {
    const id = device.participantId
    if (!id) return NO_PROGRESS
    const options = { autoComplete: settings.value.autoComplete, now }
    return progress(completions.value, ownOccurrences(from, to), [id], options)[id] ?? NO_PROGRESS
  }

  function updateSettings(patch: Partial<Settings>) {
    assertEditable()
    settings.value = { ...settings.value, ...patch }
  }

  function exportJson(): string {
    return JSON.stringify(snapshot(), null, 2)
  }

  function importJson(text: string) {
    assertEditable()
    const data = parseSnapshot(text)
    rememberForUndo()
    restore(data)
  }

  function applyImport(plan: ImportPlan) {
    assertEditable()
    rememberForUndo()
    participants.value = plan.result.participants
    events.value = plan.result.events
    commitCompletions(plan.result.completions)
  }

  function clearSchedule() {
    assertEditable()
    rememberForUndo()
    participants.value = []
    events.value = []
    commitCompletions([])
  }

  return {
    isGuest,
    isParticipant,
    isAdmin,
    ownParticipant,
    ownEvents,
    ownOccurrences,
    ownProgress,
    participants,
    events,
    completions,
    settings,
    sortedParticipants,
    participantById,
    eventsOf,
    titles,
    conflictIds,
    canUndo,
    addParticipant,
    updateParticipant,
    setParticipantPin,
    updateProfile,
    updateOwnProfile,
    removeParticipant,
    addEvent,
    addEvents,
    updateEvent,
    weeklySeries,
    replaceWeeklySeries,
    canEditEvent,
    canManageOwnEvents,
    canDeleteOwnEvent,
    canLeaveSharedEvent,
    prepareRoomEvents,
    addOwnEvents,
    deleteOwnEvent,
    leaveSharedEvent,
    editAssignedEvent,
    confirmEvent,
    removeEvent,
    removeEventOccurrence,
    removeEventOccurrences,
    canRescheduleOccurrence,
    previewReschedule,
    applyReschedule,
    toggleCompletion,
    completionFor,
    updateSettings,
    undo,
    exportJson,
    importJson,
    applyImport,
    clearSchedule,
  }
})
