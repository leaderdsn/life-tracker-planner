import { defineStore } from 'pinia'
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'

import { useRoomStore } from '@/entities/room'
import { useScheduleStore } from '@/entities/schedule'

import { isCalendarTheme, isThemeAvailable } from '../config/calendarThemes'

import { calendarTheme, isBirthdayOn } from './calendarTheme'

import type { CalendarTheme } from '../config/calendarThemes'

type Preferences = { enabled: boolean; manual: CalendarTheme | 'auto' }
const defaults = (): Preferences => ({ enabled: true, manual: 'auto' })

function readPreferences(key: string | null): Preferences {
  if (!key) return defaults()
  try {
    const raw = JSON.parse(localStorage.getItem(key) ?? 'null') as Partial<Preferences> | null
    return { enabled: raw?.enabled !== false, manual: raw?.manual && isCalendarTheme(raw.manual) ? raw.manual : 'auto' }
  } catch { return defaults() }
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
    return !rooms.enabled && schedule.isAdmin ? 'app:calendar-theme:local' : null
  })
  const preferences = ref(readPreferences(storageKey.value))

  watch(storageKey, (key) => { preferences.value = readPreferences(key) }, { flush: 'sync' })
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

  const active = computed<CalendarTheme>(() => {
    if (canCustomize.value && !preferences.value.enabled) return 'standard'
    if (canChooseAny.value && manual.value !== 'auto') return manual.value
    const dates = visibleParticipants.value.flatMap((participant) => participant.birthDate ? [participant.birthDate] : [])
    return calendarTheme(now.value, dates, eligible.value)
  })

  function save(changes: Partial<Preferences>) {
    const key = storageKey.value
    if (!key || !canCustomize.value) return
    preferences.value = { ...preferences.value, ...changes }
    try { localStorage.setItem(key, JSON.stringify(preferences.value)) } catch { /* Apply for this session. */ }
  }

  function setManual(value: unknown) {
    if (canChooseAny.value && typeof value === 'string' && (value === 'auto' || (isCalendarTheme(value) && isThemeAvailable(value, eligible.value)))) {
      save({ manual: value })
    }
  }

  return { active, birthdayIds, canCustomize, canChooseAny, preferences, eligible, manual, setManual, setEnabled: (enabled: boolean) => save({ enabled }),
    refreshDate: () => { now.value = new Date() } }
})

export function useCalendarAppearance() {
  const store = useCalendarThemeStore()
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
  })
}
