import { databaseKey, parseIsoDate, toIsoDate } from '@/shared/lib'

import { SCHEMA_VERSION } from '../../config'
import { migrate } from '../persistence'
import { withoutProfile } from '../profiles'
import { normalizeEvent } from '../validation'

import type { ScheduleEvent, ScheduleSnapshot, SharedSchedule } from '../../model/types'

export function editableEventDetails(event: ScheduleEvent) {
  const { title, day, date, start, end, place, category, remindBefore, note } = event
  return { title, day, date, start, end, place, category, remindBefore, note }
}

const record = (value: unknown): Record<string, unknown> => value && typeof value === 'object' ? value as Record<string, unknown> : {}

export function encodeEntry(event: ScheduleEvent) {
  const shared = event.shared || event.participantIds.length > 1
  const { needsReview, showInAll, seriesId } = event
  return {
    id: event.id,
    owner: shared ? undefined : databaseKey(event.participantIds[0] ?? ''),
    members: shared ? Object.fromEntries(event.participantIds.map((id) => [databaseKey(id), true])) : undefined,
    details: editableEventDetails(event),
    excluded: event.excludedDates?.length ? Object.fromEntries(event.excludedDates.map((date) => [date, true])) : undefined,
    meta: seriesId || needsReview || showInAll === false ? { needsReview, showInAll, seriesId } : undefined,
  }
}

function decodeEntries(raw: Record<string, unknown>): ScheduleEvent[] {
  const roster = record(raw.roster)
  return Object.values(record(raw.entries)).flatMap((value) => {
    const entry = record(value)
    const owner = entry.owner
    const keys = typeof owner === 'string' ? [owner] : Object.keys(record(entry.members))
    const participantIds = keys.map((key) => roster[key]).filter((id): id is string => typeof id === 'string')
    const details = record(entry.details)
    if (typeof entry.id !== 'string' || !participantIds.length) return []
    if (typeof details.date === 'string' && toIsoDate(parseIsoDate(details.date)) !== details.date) return []
    try {
      return [normalizeEvent({ ...record(entry.meta), ...details, id: entry.id, participantIds,
        excludedDates: Object.keys(record(entry.excluded)), shared: typeof owner !== 'string' ? true : undefined,
      } as ScheduleEvent)]
    } catch { return [] }
  })
}

export function encodeRoomSchedule(schedule: SharedSchedule) {
  const participants = schedule.participants.map((p) => ({ ...p, pinHash: null }))
  const roster = Object.fromEntries(participants.map((p) => [databaseKey(p.id), p.id]))
  const entries = Object.fromEntries(schedule.events.map((event) => [databaseKey(event.id), encodeEntry(event)]))
  return JSON.parse(JSON.stringify({ version: schedule.version, entriesVersion: 1, participants,
    settings: { ...schedule.settings, adminPinHash: null }, roster, entries })) as object
}

export function mergeScheduleChanges(remote: SharedSchedule, baseline: SharedSchedule, draft: SharedSchedule): SharedSchedule {
  const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
  const byId = new Map(baseline.events.map((event) => [event.id, event]))
  const draftIds = new Set(draft.events.map((event) => event.id))
  const events = new Map(remote.events.map((event) => [event.id, event]))
  for (const id of byId.keys()) if (!draftIds.has(id)) events.delete(id)
  for (const event of draft.events) {
    const original = byId.get(event.id)
    if (same(event, original)) continue
    const current = events.get(event.id)
    if (!original) { events.set(event.id, event); continue }
    if (!current) continue // A participant deleted it while an administrator's draft was open.
    const delta = Object.fromEntries([...new Set([...Object.keys(original), ...Object.keys(event)])]
      .filter((key) => key !== 'excludedDates' && !same(event[key as keyof ScheduleEvent], original[key as keyof ScheduleEvent]))
      .map((key) => [key, event[key as keyof ScheduleEvent]]))
    const dates = new Set(current.excludedDates)
    for (const date of original.excludedDates ?? []) if (!event.excludedDates?.includes(date)) dates.delete(date)
    for (const date of event.excludedDates ?? []) if (!original.excludedDates?.includes(date)) dates.add(date)
    events.set(event.id, normalizeEvent({ ...current, ...delta, excludedDates: [...dates] }))
  }
  const participants = same(draft.participants, baseline.participants) ? remote.participants : draft.participants
  const participantIds = new Set(participants.map((p) => p.id))
  return { ...draft, participants, settings: same(draft.settings, baseline.settings) ? remote.settings : draft.settings,
    events: [...events.values()].flatMap((event) => {
      const ids = event.participantIds.filter((id) => participantIds.has(id))
      return ids.length ? [{ ...event, participantIds: ids }] : []
    }),
  }
}

function applyDetails(event: ScheduleEvent, raw: unknown): ScheduleEvent {
  if (!raw || typeof raw !== 'object') return event
  try {
    const details = editableEventDetails(raw as ScheduleEvent)
    if (details.date && toIsoDate(parseIsoDate(details.date)) !== details.date) return event
    return normalizeEvent({ ...event, ...details, note: details.note ?? event.note })
  } catch { return event }
}

export function toShared(s: ScheduleSnapshot | SharedSchedule): SharedSchedule {
  return { version: s.version, participants: s.participants.map(withoutProfile), events: s.events, settings: s.settings }
}

/** Validates data from the wire; the database drops empty arrays and nulls, so they are restored. */
export function parseShared(raw: unknown): SharedSchedule | null {
  if (typeof raw !== 'object' || raw === null) return null
  const r = raw as Record<string, unknown>
  const settings = (typeof r.settings === 'object' && r.settings !== null ? r.settings : {}) as Record<string, unknown>
  try {
    const schedule = toShared(
      migrate({
        version: SCHEMA_VERSION,
        participants: Array.isArray(r.participants) ? r.participants : [],
        events: r.entriesVersion === 1 ? decodeEntries(r) : Array.isArray(r.events) ? r.events : [],
        settings: { ...settings, quietHours: settings.quietHours ?? null },
      }),
    )
    if (r.entriesVersion !== 1 && r.eventDetails && typeof r.eventDetails === 'object') {
      const details = r.eventDetails as Record<string, unknown>
      schedule.events = schedule.events.map((event) => applyDetails(event, details[databaseKey(event.id)]))
    }
    return schedule
  } catch {
    return null
  }
}
