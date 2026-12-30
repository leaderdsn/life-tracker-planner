import { addDays, databaseKey, startOfWeek, toIsoDate } from '@/shared/lib'

import type { AlarmAck, Participant } from '../model/types'

export function guestWeekResults(now: Date, participants: Participant[], acknowledgements: Record<string, AlarmAck>) {
  const end = startOfWeek(now)
  const start = addDays(end, -7)
  const from = toIsoDate(start)
  const until = toIsoDate(end)
  const counts = new Map<string, number>()
  for (const { by, credit } of Object.values(acknowledgements)) {
    if (by !== 'guest' || !credit || credit.date < from || credit.date >= until) continue
    counts.set(credit.participantKey, (counts.get(credit.participantKey) ?? 0) + 1)
  }
  const scores = participants.map((participant) => ({ participant, count: counts.get(databaseKey(participant.id)) ?? 0 }))
    .sort((a, b) => b.count - a.count)
  const highest = scores[0]?.count ?? 0
  return { start, last: addDays(end, -1), scores, winners: highest ? scores.filter((score) => score.count === highest) : [] }
}
