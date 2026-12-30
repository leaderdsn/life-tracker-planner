import { describe, expect, it } from 'vitest'

import type { AlarmAck, Participant } from '../model/types'
import { guestWeekResults } from './guestWeek'

const participants: Participant[] = [
  { id: 'a', name: 'Аня', color: '#fff', order: 0 },
  { id: 'b', name: 'Боря', color: '#fff', order: 1 },
  { id: 'c', name: 'Вера', color: '#fff', order: 2 },
]

describe('guestWeekResults', () => {
  it('only counts guest marks in the finished week and names every tied winner', () => {
    const ack = (participantKey: string, date: string, by: AlarmAck['by'] = 'guest'): AlarmAck =>
      ({ by, at: 0, credit: { participantKey, date, eventKey: 'lesson' } })
    const result = guestWeekResults(new Date(2026, 0, 12, 12), participants, {
      monday: ack('a', '2026-01-05'), sunday: ack('b', '2026-01-11'),
      older: ack('c', '2026-01-04'), newer: ack('c', '2026-01-12'),
      ordinary: { by: 'guest', at: 0 }, admin: ack('c', '2026-01-10', 'admin'),
    })
    expect(result.scores.map(({ count }) => count)).toEqual([1, 1, 0])
    expect(result.winners.map(({ participant }) => participant.name)).toEqual(['Аня', 'Боря'])
  })

  it('does not congratulate anyone when the finished week has no score', () => {
    expect(guestWeekResults(new Date(2026, 0, 12), participants, {}).winners).toEqual([])
  })
})
