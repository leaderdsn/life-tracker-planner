import { defineStore } from 'pinia'
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'

import { roomError, useRoomStore } from '@/entities/room'
import { useScheduleStore } from '@/entities/schedule'
import { isBirthDate } from '@/shared/lib'

import { isCalendarTheme, isFederalHoliday, isThemeAvailable } from '../config/calendarThemes'

import { calendarTheme, federalHolidayOn, isBirthdayOn } from './calendarTheme'

import type { CalendarTheme, FederalHoliday } from '../config/calendarThemes'

type RelativeBirthday = { id: string; name: string; date: string; visible: boolean }
type Preferences = { enabled: boolean; transparentPanels: boolean; manual: CalendarTheme | 'auto'; hiddenHolidays: FederalHoliday[]; relatives: RelativeBirthday[] }
const defaults = (): Preferences => ({ enabled: true, transparentPanels: false, manual: 'auto', hiddenHolidays: [], relatives: [] })

function isRelative(value: unknown): value is RelativeBirthday {
  if (!value || typeof value !== 'object') return false
  const entry = value as Partial<RelativeBirthday>
  return typeof entry.id === 'string' && typeof entry.name === 'string' && Boolean(entry.name.trim()) &&
    isBirthDate(entry.date) && typeof entry.visible === 'boolean'
}

function parsePreferences(value: unknown): Preferences {
  const raw = value as Partial<Preferences> | null
  return {
    enabled: raw?.enabled !== false,
    transparentPanels: raw?.transparentPanels === true,
    manual: raw?.manual && isCalendarTheme(raw.manual) ? raw.manual : 'auto',
    hiddenHolidays: Array.isArray(raw?.hiddenHolidays) ? raw.hiddenHolidays.filter((id) => typeof id === 'string' && isFederalHoliday(id)) : [],
    relatives: Array.isArray(raw?.relatives) ? raw.relatives.filter(isRelative) : [],
  }
}

function readPreferences(key: string | null): Preferences | null {
  if (!key) return null
  try {
    const stored = localStorage.getItem(key)
    return stored ? parsePreferences(JSON.parse(stored)) : null
  } catch { return null }
}

export const useCalendarThemeStore = defineStore('calendar-theme', () => {
  const rooms = useRoomStore()
  const schedule = useScheduleStore()
  const now = ref(new Date())
  const restricted = ref(false)
  const canCustomize = computed(() => rooms.enabled ? rooms.session?.role === 'admin' : schedule.isAdmin)
  const canChooseAny = computed(() => rooms.isThemeOwner() && rooms.session?.role === 'admin' && rooms.session.emailVerified)
  const eligible = computed(() => canChooseAny.value || restricted.value)
  const storageKey = computed(() => {
    const session = rooms.session
    if (session?.role === 'admin') return `app:calendar-theme:${session.room}:${session.email}`
    return !rooms.enabled && (schedule.isAdmin || schedule.isGuest) ? 'app:calendar-theme:local' : null
  })
  const preferences = ref(defaults())
  const syncError = ref('')

  function applyPreferences(key: string, value: Preferences) {
    preferences.value = value
    try { localStorage.setItem(key, JSON.stringify(value)) } catch { /* Apply for this session. */ }
  }

  watch(storageKey, (key, _, cleanup) => {
    const cached = readPreferences(key)
    preferences.value = cached ?? defaults()
    syncError.value = ''
    if (!key || !rooms.enabled || rooms.session?.role !== 'admin') return
    const report = (error: unknown) => { if (key === storageKey.value) syncError.value = roomError(error) }
    let seeded = false
    cleanup(rooms.watchAppearance((value) => {
      if (key !== storageKey.value) return
      if (value !== null) {
        applyPreferences(key, parsePreferences(value))
      } else if (cached && !seeded) {
        seeded = true
        void rooms.saveAppearance(cached).catch(report)
      }
    }, report))
  }, { immediate: true, flush: 'sync' })
  watch(() => rooms.session, (session, _, cleanup) => {
    restricted.value = false
    if (session) cleanup(rooms.watchRestrictedThemes(session.room, (enabled) => { restricted.value = enabled }))
  }, { immediate: true, flush: 'sync' })

  const manual = computed(() => {
    const value = preferences.value.manual
    return value !== 'auto' && isThemeAvailable(value, eligible.value) ? value : 'auto'
  })

  const visibleParticipants = computed(() => (rooms.enabled && !rooms.session ? [] : schedule.participants))
  const birthdayIds = computed(() => new Set(visibleParticipants.value
    .filter((participant) => participant.birthDate && isBirthdayOn(participant.birthDate, now.value))
    .map((participant) => participant.id)))
  const relativeBirthdaysToday = computed(() => preferences.value.relatives.filter((entry) => entry.visible && isBirthdayOn(entry.date, now.value)))
  const birthdayNames = computed(() => [...new Set([
    ...visibleParticipants.value.filter((p) => birthdayIds.value.has(p.id)).map((p) => p.name),
    ...relativeBirthdaysToday.value.map((entry) => entry.name),
  ])])
  const appearanceEnabled = computed(() => preferences.value.enabled)
  const todayHoliday = computed(() => federalHolidayOn(now.value, preferences.value.hiddenHolidays))

  const active = computed<CalendarTheme>(() => {
    if (!appearanceEnabled.value) return 'standard'
    if (birthdayIds.value.size) return 'birthday'
    if (canChooseAny.value && manual.value !== 'auto') return manual.value
    return calendarTheme(now.value, [], eligible.value, preferences.value.hiddenHolidays)
  })
  const bannerTheme = computed<CalendarTheme>(() => {
    if (!appearanceEnabled.value) return 'standard'
    if (birthdayNames.value.length) return 'birthday'
    if (todayHoliday.value) return todayHoliday.value
    if (isFederalHoliday(active.value) && preferences.value.hiddenHolidays.includes(active.value)) return 'standard'
    return active.value
  })

  function save(changes: Partial<Preferences>) {
    const key = storageKey.value
    if (!key || !canCustomize.value) return
    const value = { ...preferences.value, ...changes }
    applyPreferences(key, value)
    if (rooms.enabled) {
      syncError.value = ''
      void rooms.saveAppearance(value, changes).catch((error: unknown) => {
        if (key === storageKey.value) syncError.value = roomError(error)
      })
    }
  }

  function setManual(value: unknown) {
    if (canChooseAny.value && typeof value === 'string' && (value === 'auto' || (isCalendarTheme(value) && isThemeAvailable(value, eligible.value)))) {
      save({ manual: value })
    }
  }

  function setHolidayVisible(holiday: FederalHoliday, visible: boolean) {
    const hiddenHolidays = preferences.value.hiddenHolidays.filter((id) => id !== holiday)
    if (!visible) hiddenHolidays.push(holiday)
    save({ hiddenHolidays })
  }

  function saveRelative(name: string, date: string, id?: string): boolean {
    name = name.trim()
    if (!canCustomize.value || !name || name.length > 80 || !isBirthDate(date)) return false
    const relatives = preferences.value.relatives
    save({ relatives: id
      ? relatives.map((entry) => entry.id === id ? { ...entry, name, date } : entry)
      : [...relatives, { id: crypto.randomUUID(), name, date, visible: true }] })
    return true
  }

  function setRelativeVisible(id: string, visible: boolean) {
    save({ relatives: preferences.value.relatives.map((entry) => entry.id === id ? { ...entry, visible } : entry) })
  }

  function removeRelative(id: string) {
    save({ relatives: preferences.value.relatives.filter((entry) => entry.id !== id) })
  }

  return { active, bannerTheme, birthdayIds, birthdayNames, canCustomize, canChooseAny, preferences, eligible, manual, setManual, syncError,
    setTransparentPanels: (transparentPanels: boolean) => save({ transparentPanels }),
    setHolidayVisible, saveRelative, setRelativeVisible, removeRelative, setEnabled: (enabled: boolean) => save({ enabled }),
    refreshDate: () => { now.value = new Date() } }
})

export function useCalendarAppearance() {
  const store = useCalendarThemeStore()
  watch(() => store.preferences.transparentPanels, (enabled) => {
    document.documentElement.classList.toggle('transparent-panels', enabled)
  }, { immediate: true })
  watch(() => store.active, (theme) => { document.documentElement.dataset.calendarTheme = theme }, { immediate: true })
  let timer: ReturnType<typeof setInterval> | undefined
  onMounted(() => {
    timer = setInterval(store.refreshDate, 15_000)
    document.addEventListener('visibilitychange', store.refreshDate)
  })
  onUnmounted(() => {
    clearInterval(timer)
    document.removeEventListener('visibilitychange', store.refreshDate)
    delete document.documentElement.dataset.calendarTheme
    document.documentElement.classList.remove('transparent-panels')
  })
}
