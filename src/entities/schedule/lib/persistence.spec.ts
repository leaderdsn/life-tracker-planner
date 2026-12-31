import { beforeEach, describe, expect, it } from 'vitest'

import { SCHEMA_VERSION, STORAGE_KEY } from '../config'
import { createSampleSnapshot } from '../model/sample.fixture'

import { load, migrate, parseSnapshot, save } from './persistence'

const valid = () => ({
  version: 1,
  participants: [{ id: 'a', name: 'Аня', color: '#CFE2FF' }],
  events: [{ id: 'e1', participantIds: ['a'], day: 'mon', start: '8.30', title: 'вокал', category: 'activity' }],
})

describe('parseSnapshot', () => {
  it('normalizes events and fills defaults', () => {
    const res = parseSnapshot(JSON.stringify(valid()))
    expect(res.events[0]).toMatchObject({ start: '08:30', title: 'Вокал' })
    expect(res.participants[0]?.order).toBe(0)
    expect(res.completions).toEqual([])
    expect(res.settings.defaultRemindBefore).toBe(10)
  })

  it.each<[string, string, string]>([
    ['not json', '{oops', 'Не удалось прочитать файл: это не JSON'],
    ['not an object', '[]', 'Файл не похож на расписание'],
    ['missing version', '{}', 'В файле не указана версия данных'],
    ['future version', JSON.stringify({ ...valid(), version: 99 }), 'Файл создан в более новой версии приложения'],
    ['no participants', JSON.stringify({ ...valid(), participants: undefined }), 'В файле нет списка участников'],
    ['no events', JSON.stringify({ ...valid(), events: 5 }), 'В файле нет списка событий'],
    [
      'bad event',
      JSON.stringify({ ...valid(), events: [{ ...valid().events[0], start: 'abc' }] }),
      'Событие «вокал»: Не понимаю время «abc»',
    ],
    [
      'unknown participant',
      JSON.stringify({ ...valid(), events: [{ ...valid().events[0], participantIds: ['zzz'] }] }),
      'Событие «вокал»: указан неизвестный участник',
    ],
  ])('rejects %s', (_name, text, message) => {
    expect(() => parseSnapshot(text)).toThrow(message)
  })
})

describe('migrate', () => {
  it('keeps the sample snapshot intact', () => {
    const sample = createSampleSnapshot()
    const res = migrate(JSON.parse(JSON.stringify(sample)))
    expect(res.events).toHaveLength(sample.events.length)
    expect(res.participants).toEqual(sample.participants)
  })
})

describe('load / save', () => {
  beforeEach(() => localStorage.clear())

  it('returns null for empty or corrupted storage', () => {
    expect(load()).toBeNull()
    localStorage.setItem(STORAGE_KEY, 'garbage')
    expect(load()).toBeNull()
  })

  it('round-trips a snapshot', () => {
    const snap = migrate(valid())
    save(snap)
    expect(load()).toEqual(snap)
  })
})

describe('migration v1 -> v2', () => {
  const v1Settings = { notificationsEnabled: true, defaultRemindBefore: 15, sound: false, quietHours: null }

  it('fills guest settings defaults and keeps old values', () => {
    const res = migrate({ ...valid(), settings: v1Settings })
    expect(res.version).toBe(SCHEMA_VERSION)
    expect(res.settings).toEqual({
      ...v1Settings,
      guestAlarmLead: 30,
      guestIdleReturn: 60,
      guestMusicEnabled: false,
      guestMusicUrl: '',
      alarmSound: 'chime',
      alarmVolume: 0.8,
      adminPinHash: null,
      guestPinHash: null,
      autoComplete: false,
      hiddenSections: { progress: false, yearSummary: false, legend: false },
    })
  })

  it('restores valid hidden section flags and ignores malformed values', () => {
    const res = migrate({ ...valid(), settings: { hiddenSections: { progress: true, yearSummary: 'yes', legend: 1 } } })
    expect(res.settings.hiddenSections).toEqual({ progress: true, yearSummary: false, legend: false })
    expect(migrate({ ...valid(), settings: { hiddenSections: 'bad' } }).settings.hiddenSections)
      .toEqual({ progress: false, yearSummary: false, legend: false })
  })

  it.each<[string, unknown, unknown]>([
    ['unknown sound', { alarmSound: 'siren' }, 'chime'],
    ['known sound', { alarmSound: 'bell' }, 'bell'],
  ])('validates %s', (_name, patch, expected) => {
    expect(migrate({ ...valid(), settings: patch }).settings.alarmSound).toBe(expected)
  })

  it('parses the guest PIN hash and drops malformed values', () => {
    expect(migrate({ ...valid(), settings: { guestPinHash: 'guest-hash' } }).settings.guestPinHash).toBe('guest-hash')
    expect(migrate({ ...valid(), settings: { guestPinHash: 1234 } }).settings.guestPinHash).toBeNull()
  })

  it.each<[string, unknown, number]>([
    ['volume above 1', 7, 1],
    ['negative volume', -1, 0.8],
    ['valid volume', 0.3, 0.3],
  ])('clamps %s', (_name, alarmVolume, expected) => {
    expect(migrate({ ...valid(), settings: { alarmVolume } }).settings.alarmVolume).toBe(expected)
  })
})
