import { isDismissPreference, yandexMusicPlayerUrl } from '@/shared/lib'

import { ALARM_SOUNDS, DEFAULT_SETTINGS, SCHEMA_VERSION, STORAGE_KEY } from '../config'

import { isReminderLead, normalizeEvent } from './validation'

import type { AlarmSound, Completion, HiddenSections, Participant, ScheduleEvent, ScheduleSnapshot, Settings } from '../model/types'

type Obj = Record<string, unknown>

const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v)

function fail(message: string): never {
  throw new Error(message)
}

function parseParticipants(raw: unknown): Participant[] {
  if (!Array.isArray(raw)) fail('В файле нет списка участников')
  return raw.map((p, order) => {
    if (!isObj(p) || typeof p.id !== 'string' || typeof p.name !== 'string' || !p.name.trim()) {
      fail(`Участник №${order + 1} описан неверно`)
    }
    return {
      id: p.id,
      name: p.name.trim(),
      color: typeof p.color === 'string' ? p.color : '#E4D9F5',
      order: typeof p.order === 'number' ? p.order : order,
      ...(typeof p.pinHash === 'string' && p.pinHash ? { pinHash: p.pinHash } : {}),
      ...(isDismissPreference(p.dismissEffect) ? { dismissEffect: p.dismissEffect } : {}),
      ...(typeof p.avatar === 'string' && p.avatar.startsWith('data:image/') ? { avatar: p.avatar } : {}),
      ...(ALARM_SOUNDS.find((x) => x === p.alarmSound) ? { alarmSound: p.alarmSound as AlarmSound } : {}),
      ...(isBirthDate(p.birthDate) ? { birthDate: p.birthDate } : {}),
    }
  })
}

function parseEvents(raw: unknown, participantIds: Set<string>): ScheduleEvent[] {
  if (!Array.isArray(raw)) fail('В файле нет списка событий')
  return raw.map((e, i) => {
    if (!isObj(e) || typeof e.id !== 'string') fail(`Событие №${i + 1} описано неверно`)
    try {
      const event = normalizeEvent(e as unknown as ScheduleEvent)
      if (!event.participantIds.every((id) => participantIds.has(id))) {
        fail('указан неизвестный участник')
      }
      return event
    } catch (err) {
      const reason = err instanceof Error ? err.message : 'ошибка'
      const label = typeof e.title === 'string' && e.title ? `«${e.title}»` : `№${i + 1}`
      throw new Error(`Событие ${label}: ${reason}`)
    }
  })
}

function parseCompletions(raw: unknown): Completion[] {
  if (raw === undefined) return []
  if (!Array.isArray(raw)) fail('Отметки выполнения описаны неверно')
  return raw.filter(
    (c): c is Completion =>
      isObj(c) &&
      typeof c.eventId === 'string' &&
      typeof c.date === 'string' &&
      (c.status === 'done' || c.status === 'skipped'),
  )
}

const num = (v: unknown, fallback: number, min: number) =>
  typeof v === 'number' && Number.isFinite(v) && v >= min ? v : fallback

function parseHiddenSections(raw: unknown): HiddenSections {
  const s = isObj(raw) ? raw : {}
  return {
    progress: s.progress === true,
    yearSummary: s.yearSummary === true,
    legend: s.legend === true,
  }
}

function parseSettings(raw: unknown): Settings {
  const s = isObj(raw) ? raw : {}
  const q = s.quietHours
  return {
    notificationsEnabled:
      typeof s.notificationsEnabled === 'boolean' ? s.notificationsEnabled : DEFAULT_SETTINGS.notificationsEnabled,
    defaultRemindBefore:
      isReminderLead(s.defaultRemindBefore) ? s.defaultRemindBefore : DEFAULT_SETTINGS.defaultRemindBefore,
    sound: typeof s.sound === 'boolean' ? s.sound : DEFAULT_SETTINGS.sound,
    quietHours:
      q === null
        ? null
        : isObj(q) && typeof q.from === 'string' && typeof q.to === 'string'
          ? { from: q.from, to: q.to }
          : DEFAULT_SETTINGS.quietHours && { ...DEFAULT_SETTINGS.quietHours },
    guestAlarmLead: isReminderLead(s.guestAlarmLead) ? s.guestAlarmLead : DEFAULT_SETTINGS.guestAlarmLead,
    guestIdleReturn: num(s.guestIdleReturn, DEFAULT_SETTINGS.guestIdleReturn, 1),
    guestMusicEnabled: s.guestMusicEnabled === true,
    guestMusicUrl: yandexMusicPlayerUrl(s.guestMusicUrl),
    alarmSound: ALARM_SOUNDS.find((x) => x === s.alarmSound) ?? DEFAULT_SETTINGS.alarmSound,
    alarmVolume: Math.min(1, num(s.alarmVolume, DEFAULT_SETTINGS.alarmVolume, 0)),
    autoComplete: typeof s.autoComplete === 'boolean' ? s.autoComplete : DEFAULT_SETTINGS.autoComplete,
    hiddenSections: parseHiddenSections(s.hiddenSections),
    adminPinHash: typeof s.adminPinHash === 'string' && s.adminPinHash ? s.adminPinHash : null,
    guestPinHash: typeof s.guestPinHash === 'string' && s.guestPinHash ? s.guestPinHash : null,
  }
}

/** Upgrades older snapshots step by step to the current schema and validates the result. */
export function migrate(raw: unknown): ScheduleSnapshot {
  if (!isObj(raw)) fail('Файл не похож на расписание')
  const version = raw.version
  if (typeof version !== 'number') fail('В файле не указана версия данных')
  if (version > SCHEMA_VERSION) fail('Файл создан в более новой версии приложения')

  const participants = parseParticipants(raw.participants)
  return {
    version: SCHEMA_VERSION,
    participants,
    events: parseEvents(raw.events, new Set(participants.map((p) => p.id))),
    completions: parseCompletions(raw.completions),
    settings: parseSettings(raw.settings),
  }
}

export function parseSnapshot(text: string): ScheduleSnapshot {
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    fail('Не удалось прочитать файл: это не JSON')
  }
  return migrate(raw)
}

export function load(): ScheduleSnapshot | null {
  try {
    const text = localStorage.getItem(STORAGE_KEY)
    return text ? parseSnapshot(text) : null
  } catch {
    return null
  }
}

export function save(snapshot: ScheduleSnapshot): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot))
  } catch {
    // Storage may be full or unavailable; the app keeps working in memory.
  }
}
import { isBirthDate } from '@/shared/lib'
