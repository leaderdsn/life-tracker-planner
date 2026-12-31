import type { AlarmSound, EventCategory, ScheduleSnapshot, Settings, Weekday } from '../model/types'

export const WEEKDAYS: Weekday[] = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun']

export const WEEKDAY_SHORT: Record<Weekday, string> = {
  mon: 'ПН',
  tue: 'ВТ',
  wed: 'СР',
  thu: 'ЧТ',
  fri: 'ПТ',
  sat: 'СБ',
  sun: 'ВС',
}

export const WEEKDAY_NAMES: Record<Weekday, string> = {
  mon: 'Понедельник',
  tue: 'Вторник',
  wed: 'Среда',
  thu: 'Четверг',
  fri: 'Пятница',
  sat: 'Суббота',
  sun: 'Воскресенье',
}

export const PASTEL_COLORS = [
  '#FCE8B2',
  '#CFE2FF',
  '#CDEFD6',
  '#E4D9F5',
  '#F9D3D9',
  '#FFD9C2',
  '#C9ECEF',
  '#E3EBB5',
  '#F7B7A3',
  '#A8E6CF',
  '#A5D8F3',
  '#B8B8F0',
  '#E8B4D8',
  '#F5CF8B',
  '#B5C9A8',
  '#8FD3D0',
]

export const COLOR_NAMES: Record<string, string> = {
  '#FCE8B2': 'Сливочный',
  '#CFE2FF': 'Голубой',
  '#CDEFD6': 'Фисташковый',
  '#E4D9F5': 'Сиреневый',
  '#F9D3D9': 'Розовый',
  '#FFD9C2': 'Персиковый',
  '#C9ECEF': 'Бирюзовый',
  '#E3EBB5': 'Салатовый',
  '#F7B7A3': 'Коралловый',
  '#A8E6CF': 'Мятный',
  '#A5D8F3': 'Небесный',
  '#B8B8F0': 'Барвинок',
  '#E8B4D8': 'Орхидея',
  '#F5CF8B': 'Медовый',
  '#B5C9A8': 'Шалфей',
  '#8FD3D0': 'Морской',
}

export const VIVID_COLOR_NAMES: Readonly<Record<string, string>> = {
  '#C62828': 'Красный',
  '#D94717': 'Коралловый',
  '#F57C00': 'Оранжевый',
  '#E5A900': 'Золотой',
  '#73A300': 'Лаймовый',
  '#27833A': 'Зелёный',
  '#00844D': 'Изумрудный',
  '#00897B': 'Бирюзовый',
  '#008CC4': 'Голубой',
  '#235BCC': 'Синий',
  '#4337A9': 'Индиго',
  '#7937BF': 'Фиолетовый',
  '#A423AF': 'Пурпурный',
  '#CB2869': 'Малиновый',
  '#842848': 'Бордовый',
  '#875024': 'Каштановый',
}

export const VIVID_COLORS: readonly string[] = Object.keys(VIVID_COLOR_NAMES)

export const CATEGORY_LABELS: Record<EventCategory, string> = {
  activity: 'Занятие',
  study: 'Учёба',
  routine: 'Режим',
  logistics: 'Дорога',
  work: 'Работа',
  leisure: 'Досуг',
  sport: 'Спорт',
  health: 'Здоровье',
  household: 'Домашние дела',
}

export const MAX_EVENT_NOTE_LENGTH = 4000

export const REMIND_OPTIONS = [0, 5, 10, 15, 30, 60]
export const MAX_REMINDER_MINUTES = 24 * 60
export const MAX_REMINDER_LEAD_MS = MAX_REMINDER_MINUTES * 60_000

export const STORAGE_KEY = 'life-tracker:v1'

export const SCHEMA_VERSION = 2

export const DEVICE_STORAGE_KEY = 'life-tracker:device'

export const GUEST_CACHE_KEY = 'life-tracker:guest-cache'

export const SOUND_GROUPS: { label: string; sounds: AlarmSound[] }[] = [
  { label: 'Мелодичные', sounds: ['chime', 'bell', 'marimba', 'xylophone', 'cuckoo', 'glass', 'gong', 'celesta', 'handpan', 'vibraphone'] },
  { label: 'Спокойные', sounds: ['harp', 'piano', 'soft', 'birds', 'drops', 'bubbles', 'wind', 'flute', 'shimmer', 'nightwave'] },
  { label: 'Короткие', sounds: ['woodblock', 'ticktock', 'doubletone', 'click', 'tap', 'pluck', 'pop', 'token', 'snap', 'knock'] },
  { label: 'Громкие', sounds: ['beep', 'digital', 'pulse', 'radar', 'buzzer', 'sweep', 'klaxon', 'pager', 'tripleburst', 'rise'] },
]

export const ALARM_SOUNDS: AlarmSound[] = SOUND_GROUPS.flatMap((group) => group.sounds)

export const SOUND_LABELS: Record<AlarmSound, string> = {
  chime: 'Перезвон',
  bell: 'Колокольчик',
  marimba: 'Маримба',
  xylophone: 'Ксилофон',
  cuckoo: 'Кукушка',
  harp: 'Арфа',
  piano: 'Пианино',
  soft: 'Мягкий',
  birds: 'Птицы',
  drops: 'Капли',
  beep: 'Сигнал',
  digital: 'Будильник',
  glass: 'Хрустальный звон',
  gong: 'Гонг',
  woodblock: 'Деревянный стук',
  ticktock: 'Тик-так',
  bubbles: 'Пузырьки',
  wind: 'Дуновение',
  pulse: 'Пульс',
  radar: 'Радар',
  doubletone: 'Двойной тон',
  celesta: 'Челеста',
  handpan: 'Хэндпан',
  vibraphone: 'Вибрафон',
  flute: 'Флейта',
  shimmer: 'Мерцание',
  nightwave: 'Ночная волна',
  click: 'Щелчок',
  tap: 'Лёгкое постукивание',
  pluck: 'Щипок струны',
  pop: 'Хлопок',
  token: 'Жетон',
  snap: 'Треск',
  knock: 'Стук в дверь',
  buzzer: 'Зуммер',
  sweep: 'Частотный сигнал',
  klaxon: 'Клаксон',
  pager: 'Пейджер',
  tripleburst: 'Серия импульсов',
  rise: 'Нарастающий сигнал',
}

export const GUEST_LEAD_OPTIONS = [0, 5, 10, 15, 30, 45, 60]

export const GUEST_IDLE_OPTIONS = [30, 60, 120, 300]

/** acknowledgements older than this are dropped */
export const ACK_TTL_MS = 2 * 24 * 60 * 60_000

export const PUSH_DELAY_MS = 1000

export const HOUSEHOLD_ID_LENGTH = 24

export const DEFAULT_SETTINGS: Settings = {
  notificationsEnabled: false,
  defaultRemindBefore: 10,
  sound: true,
  quietHours: { from: '22:00', to: '07:00' },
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
}

export const UNDO_TIMEOUT_MS = 10_000

export function createEmptySnapshot(): ScheduleSnapshot {
  return {
    version: SCHEMA_VERSION,
    participants: [],
    events: [],
    completions: [],
    settings: {
      ...DEFAULT_SETTINGS,
      quietHours: DEFAULT_SETTINGS.quietHours && { ...DEFAULT_SETTINGS.quietHours },
      hiddenSections: { ...DEFAULT_SETTINGS.hiddenSections },
    },
  }
}
