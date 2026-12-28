import { describe, expect, it } from 'vitest'

import { alarmSoundFor } from './alarmSound'

import type { AlarmSound } from '@/entities/schedule'

const people: { id: string; alarmSound?: AlarmSound }[] = [
  { id: 'a', alarmSound: 'bell' },
  { id: 'b' },
  { id: 'c', alarmSound: 'beep' },
]

describe('alarmSoundFor', () => {
  it.each<[string, string[], AlarmSound]>([
    ['own sound', ['a'], 'bell'],
    ['first participant wins', ['c', 'a'], 'beep'],
    ['skips participants without a sound', ['b', 'c'], 'beep'],
    ['falls back to the default', ['b'], 'chime'],
    ['unknown participant', ['zzz'], 'chime'],
  ])('%s', (_name, ids, expected) => {
    expect(alarmSoundFor({ participantIds: ids }, people, 'chime')).toBe(expected)
  })

  it('uses the birthday melody only on the birthday of an assigned participant', () => {
    const participants = [...people, { id: 'd', alarmSound: 'harp' as const, birthDate: '2015-06-12' }]
    const event = { participantIds: ['d'] }
    expect(alarmSoundFor(event, participants, 'chime', new Date(2026, 5, 11, 23, 59))).toBe('harp')
    expect(alarmSoundFor(event, participants, 'chime', new Date(2026, 5, 12))).toBe('birthday')
    expect(alarmSoundFor(event, participants, 'chime', new Date(2026, 5, 13))).toBe('harp')
    expect(alarmSoundFor({ participantIds: ['a'] }, participants, 'chime', new Date(2026, 5, 12))).toBe('bell')
  })

  it('uses the ordinary sound for a shared event if only one participant has a birthday', () => {
    const participants = [...people, { id: 'd', alarmSound: 'harp' as const, birthDate: '2015-06-12' }]
    expect(alarmSoundFor({ participantIds: ['a', 'd'] }, participants, 'chime', new Date(2026, 5, 12))).toBe('bell')
  })
})
