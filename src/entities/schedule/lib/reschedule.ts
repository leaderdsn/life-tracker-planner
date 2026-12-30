import { addDays, minutes, parseIsoDate, toIsoDate } from '@/shared/lib'

import type { IsoDate, ScheduleEvent, Time } from '../model/types'

import { occurrences } from './occurrences'
import { normalizeEvent } from './validation'

export type OccurrenceRef = { eventId: string; date: IsoDate }
export type OccurrenceEdit = OccurrenceRef & { target: { date: IsoDate; start: Time } | null }

export const occurrenceRefKey = ({ eventId, date }: OccurrenceRef) => `${date}:${eventId}`

const validDate = (date: string) => /^\d{4}-\d{2}-\d{2}$/.test(date) && toIsoDate(parseIsoDate(date)) === date
const validTime = (time: string) => /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time)
const formatTime = (at: number) => `${String(Math.floor(at / 60)).padStart(2, '0')}:${String(at % 60).padStart(2, '0')}`

export function planReschedule(
  events: ScheduleEvent[],
  edits: OccurrenceEdit[],
  newId: (taken: Set<string>) => string,
) {
  const next = new Map(events.map((event) => [event.id, event]))
  const taken = new Set(next.keys())
  const seen = new Set<string>()
  const changed: OccurrenceRef[] = []
  const relocated = new Map<string, OccurrenceRef>()
  for (const edit of edits) {
    const { eventId, date, target } = edit
    const event = next.get(eventId)
    const key = occurrenceRefKey(edit)
    if (seen.has(key) || !event || !validDate(date)) throw new Error('Исходное занятие больше недоступно')
    seen.add(key)
    const day = parseIsoDate(date)
    if (!occurrences([event], day, day).length) throw new Error('На исходную дату занятия уже нет')
    if (target && (!validDate(target.date) || !validTime(target.start))) throw new Error('Укажите корректные дату и время')
    if (target?.date === date && target.start === event.start) continue

    const recurring = !event.date
    if (recurring) next.set(eventId, { ...event, excludedDates: [...(event.excludedDates ?? []), date].sort() })
    else if (!target) next.delete(eventId)
    changed.push({ eventId, date })
    if (!target) continue

    const end = event.end ? minutes(target.start) + minutes(event.end) - minutes(event.start) : undefined
    if (end !== undefined && end >= 24 * 60) throw new Error('Занятие с указанным временем окончания должно закончиться до полуночи')
    const id = recurring ? newId(taken) : eventId
    taken.add(id)
    next.set(id, normalizeEvent({ ...event, id, day: undefined, excludedDates: undefined, date: target.date, start: target.start,
      end: end === undefined ? undefined : formatTime(end) }))
    relocated.set(id, edit)
  }

  const result = [...next.values()]
  const conflicts = new Map<string, OccurrenceRef>()
  for (const [id] of relocated) {
    const day = parseIsoDate(next.get(id)!.date!)
    const nearby = occurrences(result, addDays(day, -1), addDays(day, 1))
    const moved = nearby.find((item) => item.event.id === id)!
    for (const other of nearby) {
      if (other === moved || moved.startAt >= other.endAt || other.startAt >= moved.endAt ||
        !other.event.participantIds.some((pid) => moved.event.participantIds.includes(pid))) continue
      const source = relocated.get(other.event.id) ?? { eventId: other.event.id, date: other.date }
      conflicts.set(occurrenceRefKey(source), { eventId: source.eventId, date: source.date })
    }
  }
  return { events: result, changed, conflicts: [...conflicts.values()] }
}
