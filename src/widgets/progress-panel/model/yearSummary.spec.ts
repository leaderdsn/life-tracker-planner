import { describe, expect, it } from 'vitest'

import { summarizeYear, yearForSummary } from './yearSummary'

import type { Completion, ScheduleEvent } from '@/entities/schedule'

describe('yearForSummary', () => {
  it('opens on December 15 and keeps the same year through January 8', () => {
    expect(yearForSummary(new Date(2026, 11, 14, 23, 59))).toBeNull()
    expect(yearForSummary(new Date(2026, 11, 15))).toBe(2026)
    expect(yearForSummary(new Date(2026, 11, 31))).toBe(2026)
    expect(yearForSummary(new Date(2027, 0, 1))).toBe(2026)
    expect(yearForSummary(new Date(2027, 0, 8, 23, 59))).toBe(2026)
    expect(yearForSummary(new Date(2027, 0, 9))).toBeNull()
  })
})

describe('summarizeYear', () => {
  it('counts shared marks for each included participant and does not invent recurring history', () => {
    const events: ScheduleEvent[] = [
      { id: 'solo', participantIds: ['a'], title: 'Вокал', start: '10:00', day: 'wed', category: 'activity' },
      { id: 'shared', participantIds: ['a', 'b'], title: 'Бассейн', start: '11:00', day: 'wed', category: 'sport' },
    ]
    const marks: Completion[] = [
      { eventId: 'solo', date: '2026-01-07', status: 'done' },
      { eventId: 'shared', date: '2026-01-07', status: 'done' },
      { eventId: 'solo', date: '2026-01-14', status: 'skipped' },
      { eventId: 'deleted', date: '2026-01-14', status: 'done' },
      { eventId: 'solo', date: '2025-12-31', status: 'done' },
      { eventId: 'solo', date: '2026-12-30', status: 'done' },
      { eventId: 'shared', date: '2027-01-06', status: 'done' },
    ]
    const results = summarizeYear(2026, '2026-12-28', events, marks, ['a', 'b', 'c'])
    expect(results.get('a')).toEqual({ done: 2, skipped: 1, days: 1 })
    expect(results.get('b')).toEqual({ done: 1, skipped: 0, days: 1 })
    expect(results.get('c')).toEqual({ done: 0, skipped: 0, days: 0 })

    const personal = summarizeYear(2026, '2027-01-08', events, marks, ['b'])
    expect([...personal]).toEqual([['b', { done: 1, skipped: 0, days: 1 }]])
  })
})
