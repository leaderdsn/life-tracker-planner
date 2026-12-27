import { describe, expect, it } from 'vitest'

import { parseIsoDate } from '@/shared/lib'

import { createEmptySnapshot } from '../../config'
import { occurrences } from '../occurrences'

import { encodeRoomSchedule, mergeScheduleChanges, parseShared } from './sharedSchedule'

const wire = {
  ...createEmptySnapshot(),
  participants: [{ id: 'p1', name: 'Аня', color: '#ffffff', order: 0 }],
  events: [{ id: 'e.1', participantIds: ['p1'], day: 'mon', title: 'Вокал', start: '08:00', end: '09:00', category: 'activity', showInAll: false }],
}

describe('shared schedule with participant edits', () => {
  it('updates appointment details without reassigning or hiding the base event', () => {
    const change = { date: '2026-03-07', title: 'Репетиция', start: '10:00', category: 'activity', remindBefore: 120 }
    const schedule = parseShared({ ...wire, eventDetails: {
      'e%2E1': { ...change, participantIds: ['another'], showInAll: true },
      orphan: change,
    } })
    expect(schedule?.events).toEqual([{ ...change, id: 'e.1', participantIds: ['p1'], showInAll: false }])
  })

  it('retains the original event if an edit has an impossible date', () => {
    const schedule = parseShared({ ...wire, eventDetails: {
      'e%2E1': { date: '2026-02-31', title: 'Репетиция', start: '10:00', category: 'activity' },
    } })
    expect(schedule?.events).toEqual(wire.events)
  })

  it('keeps a legacy description unless the synced details explicitly clear it', () => {
    const snapshot = { ...wire, events: [{ ...wire.events[0], note: 'Принести билеты' }] }
    const detail = { day: 'mon', title: 'Кино', start: '10:00', category: 'leisure' }
    expect(parseShared({ ...snapshot, eventDetails: { 'e%2E1': detail } })?.events[0]).toMatchObject({ note: 'Принести билеты', category: 'leisure' })
    expect(parseShared({ ...snapshot, eventDetails: { 'e%2E1': { ...detail, note: '' } } })?.events[0]).not.toHaveProperty('note')
    const upgraded = encodeRoomSchedule(parseShared(snapshot)!)
    expect(parseShared(upgraded)?.events[0]?.note).toBe('Принести билеты')
  })

  it('keeps an excluded date in Firebase snapshots even when a participant changes the series details', () => {
    const schedule = parseShared({ ...wire,
      events: [{ ...wire.events[0], excludedDates: ['2026-03-02'] }],
      eventDetails: { 'e%2E1': { day: 'mon', title: 'Репетиция', start: '10:00', category: 'activity' } },
    })
    const dates = occurrences(schedule?.events ?? [], parseIsoDate('2026-03-02'), parseIsoDate('2026-03-09'))
    expect(dates.map((item) => [item.date, item.event.title])).toEqual([['2026-03-09', 'Репетиция']])
  })

  it('round-trips an upgraded room without losing visibility or disguising a shared series as personal', () => {
    const legacy = parseShared(wire)!
    const event = { ...legacy.events[0]!, shared: true as const, excludedDates: ['2026-03-02'] }
    const room = { ...legacy, events: [event] }
    expect(parseShared(encodeRoomSchedule(room))?.events).toEqual([event])
  })

  it('does not rejoin a departed member or resurrect a deleted event when saving a concurrent admin edit', () => {
    const base = parseShared(wire)!
    const shared = { ...base.events[0]!, participantIds: ['p1', 'p2'], shared: true as const }
    const solo = { ...base.events[0]!, id: 'solo' }
    const participants = [...base.participants, { id: 'p2', name: 'Миша', color: '#fefefe', order: 1 }]
    const baseline = { ...base, participants, events: [shared, solo] }
    const remote = { ...baseline, events: [{ ...shared, participantIds: ['p2'], excludedDates: ['2026-03-02'] }] }
    const draft = { ...baseline, events: [{ ...shared, title: 'Репетиция' }, { ...solo, title: 'Тест' }] }
    expect(mergeScheduleChanges(remote, baseline, draft).events).toEqual([
      { ...shared, participantIds: ['p2'], title: 'Репетиция', excludedDates: ['2026-03-02'] },
    ])
  })
})
