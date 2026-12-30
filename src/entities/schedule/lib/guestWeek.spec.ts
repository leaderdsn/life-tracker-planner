import { describe, expect, it } from 'vitest'

import type { Participant } from '../model/types'
import { guestWeekResults } from './guestWeek'

const participants: Participant[] = [
  { id: 'a', name: 'Аня', color: '#fff', order: 0 },
  { id: 'b', name: 'Боря', color: '#fff', order: 1 },
  { id: 'c', name: 'Вера', color: '#fff', order: 2 },
]

describe('guestWeekResults', () => {
  it('only counts guest marks in the finished week and names every tied winner', () => {
    const result = guestWeekResults(new Date(2026, 0, 12, 12), participants, [
      { eventId: 'monday', date: '2026-01-05', status: 'done', guestBy: 'a' },
      { eventId: 'sunday', date: '2026-01-11', status: 'done', guestBy: 'b' },
      { eventId: 'older', date: '2026-01-04', status: 'done', guestBy: 'c' },
      { eventId: 'newer', date: '2026-01-12', status: 'done', guestBy: 'c' },
      { eventId: 'ordinary', date: '2026-01-10', status: 'done' },
      { eventId: 'skipped', date: '2026-01-10', status: 'skipped', guestBy: 'c' },
    ])
    expect(result.scores.map(({ count }) => count)).toEqual([1, 1, 0])
    expect(result.winners.map(({ participant }) => participant.name)).toEqual(['Аня', 'Боря'])
  })

  it('does not congratulate anyone when the finished week has no score', () => {
    expect(guestWeekResults(new Date(2026, 0, 12), participants, []).winners).toEqual([])
  })
})
