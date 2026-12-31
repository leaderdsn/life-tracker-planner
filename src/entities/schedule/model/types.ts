import type { AlarmSoundName, DismissEffect, DismissPreference } from '@/shared/lib'

export type Weekday = 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat' | 'sun'

export type EventCategory = 'activity' | 'study' | 'routine' | 'logistics' | 'work' | 'leisure' | 'sport' | 'health' | 'household'

/** 'YYYY-MM-DD' in local time */
export type IsoDate = string

/** 'HH:MM', 24h */
export type Time = string

export type Participant = ParticipantProfile & {
  id: string
  name: string
  color: string
  order: number
  /** SHA-256 of `${householdId ?? "local"}:${id}:${pin}`; null/undefined = no PIN */
  pinHash?: string | null
  birthDate?: IsoDate
}

/** Fields a participant may edit about themself; synced separately from the schedule. */
export type ParticipantProfile = {
  /** data URL, 128×128 */
  avatar?: string
  dismissEffect?: DismissPreference
  alarmSound?: AlarmSound
}

/** Weekly recurring when `day` is set, one-off when `date` is set. */
export type ScheduleEvent = {
  id: string
  participantIds: string[]
  seriesId?: string
  day?: Weekday
  date?: IsoDate
  /** Calendar dates skipped by this weekly series. */
  excludedDates?: IsoDate[]
  /** Shared series remain shared if only one member is left. */
  shared?: true
  start: Time
  end?: Time
  title: string
  place?: string
  note?: string
  category: EventCategory
  /** minutes before start; undefined = default from settings */
  remindBefore?: number
  /** false = hidden only in the admin «Все» tab (week, day, month); undefined means shown */
  showInAll?: boolean
  /** reason shown in the "?" badge; cleared once the user edits or confirms the event */
  needsReview?: string
}

export type CompletionStatus = 'done' | 'skipped'

export type Completion = {
  eventId: string
  date: IsoDate
  status: CompletionStatus
  /** Encoded participant key credited by the guest board. */
  guestBy?: string
}

export type Occurrence = {
  event: ScheduleEvent
  date: IsoDate
  /** epoch ms; end defaults to start + 30 min */
  startAt: number
  endAt: number
}

export type GridRow = {
  time: Time
  cells: Partial<Record<Weekday, ScheduleEvent[]>>
}

export type Grid = {
  days: Weekday[]
  rows: GridRow[]
}

export type EventStatus = 'past' | 'current' | 'next' | 'upcoming'

export type Conflict = {
  participantId: string
  eventIds: [string, string]
  /** weekday for weekly events, date for one-offs */
  day: string
}

export type ProgressCounter = { done: number; total: number }

export type ProgressPeriod = 'day' | 'week' | 'month'

/** participantId -> counter */
export type Progress = Record<string, ProgressCounter>

export type PageSection = 'progress' | 'yearSummary' | 'legend'

export type HiddenSections = Record<PageSection, boolean>

export type Settings = {
  notificationsEnabled: boolean
  /** minutes */
  defaultRemindBefore: number
  sound: boolean
  /** start inclusive, end exclusive; may wrap past midnight; null = off */
  quietHours: { from: Time; to: Time } | null
  /** minutes before start when the guest screen starts ringing */
  guestAlarmLead: number
  /** seconds without interaction before the guest screen returns to «Все» */
  guestIdleReturn: number
  guestMusicEnabled: boolean
  guestMusicUrl: string
  alarmSound: AlarmSound
  /** 0..1 */
  alarmVolume: number
  /** SHA-256 hex of the admin PIN; null = not set */
  adminPinHash: string | null
  /** SHA-256 hex of the guest-screen PIN for muting and returning to the schedule; null = no PIN */
  guestPinHash: string | null
  /** derive 'done' for occurrences whose participant moved on to the next one */
  autoComplete: boolean
  /** sections hidden for every schedule page */
  hiddenSections: HiddenSections
}

export type AlarmSound = AlarmSoundName

export type ScheduleSnapshot = {
  version: number
  participants: Participant[]
  events: ScheduleEvent[]
  completions: Completion[]
  settings: Settings
}

export type DeviceRole = 'admin' | 'guest' | 'participant'

/** Stored per device, never synced. */
export type DeviceConfig = {
  role: DeviceRole
  householdId: string | null
  /** set when role is participant */
  participantId: string | null
  /** admin only: no sound on this device */
  muted: boolean
}

export type SyncedCompletion = {
  status: CompletionStatus
  by: DeviceRole
  at: number
  guestBy?: string
}

/** `${eventId}|${date}` */
export type AlarmKey = string

export type RingingInfo = {
  title: string
  participantNames: string[]
  startedAt: number
}

export type AlarmAck = {
  effect?: DismissEffect
  by: DeviceRole
  at: number
  credit?: { participantKey: string; eventKey: string; date: IsoDate }
}

export type SyncStatus = 'off' | 'connecting' | 'online' | 'offline' | 'denied'

/** Part of the snapshot shared between devices; completions stay local. */
export type SharedSchedule = Pick<ScheduleSnapshot, 'version' | 'participants' | 'events' | 'settings'>

export type Unsubscribe = () => void

export type SyncTransport = {
  connect(householdId: string): Promise<void>
  retryConnection?(householdId: string): Promise<void>
  disconnect(): void
  getStatus(): SyncStatus
  onStatus(cb: (status: SyncStatus) => void): Unsubscribe
  pushSchedule(schedule: SharedSchedule, baseline?: SharedSchedule): Promise<void>
  updateEventDetails?(event: ScheduleEvent): Promise<void>
  createOwnEvents?(events: ScheduleEvent[], participantId: string): Promise<void>
  deleteOwnEvents?(eventIds: string[], dates?: IsoDate[]): Promise<void>
  leaveSharedEvent?(eventId: string, participantId: string): Promise<void>
  onSchedule(cb: (schedule: SharedSchedule | null) => void): Unsubscribe
  setRinging(key: AlarmKey, info: RingingInfo | null): Promise<void>
  onRinging(cb: (ringing: Record<AlarmKey, RingingInfo>) => void): Unsubscribe
  ack(key: AlarmKey, by: DeviceRole, credit?: AlarmAck['credit'], effect?: AlarmAck['effect']): Promise<void>
  onAcks(cb: (acks: Record<AlarmKey, AlarmAck>) => void): Unsubscribe
  pushProfile(participantId: string, profile: ParticipantProfile, patch?: ParticipantProfile): Promise<void>
  onProfiles(cb: (profiles: Record<string, ParticipantProfile>) => void): Unsubscribe
  /** key = `${eventId}|${date}`; null clears */
  setCompletion(key: string, value: SyncedCompletion | null): Promise<void>
  onCompletions(cb: (completions: Record<string, SyncedCompletion>) => void): Unsubscribe
}
