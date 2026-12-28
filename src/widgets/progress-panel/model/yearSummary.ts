import type { Completion, ScheduleEvent } from '@/entities/schedule'

export function yearForSummary(today: Date): number | null {
  const month = today.getMonth()
  const day = today.getDate()
  if (month === 11 && day >= 15) return today.getFullYear()
  if (month === 0 && day <= 8) return today.getFullYear() - 1
  return null
}

export function summarizeYear(
  year: number,
  today: string,
  events: readonly ScheduleEvent[],
  completions: readonly Completion[],
  participantIds: readonly string[],
) {
  const start = `${year}-01-01`
  const end = `${year}-12-31`
  const eventParticipants = new Map(events.map((event) => [event.id, event.participantIds]))
  const results = new Map(participantIds.map((id) => [id, { done: 0, skipped: 0, days: new Set<string>() }]))

  for (const mark of completions) {
    if (mark.date < start || mark.date > end || mark.date > today) continue
    for (const id of eventParticipants.get(mark.eventId) ?? []) {
      const result = results.get(id)
      if (!result) continue
      if (mark.status === 'done') {
        result.done++
        result.days.add(mark.date)
      } else result.skipped++
    }
  }

  return new Map([...results].map(([id, { done, skipped, days }]) => [id, { done, skipped, days: days.size }]))
}
