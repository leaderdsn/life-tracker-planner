import { createPinia, setActivePinia } from 'pinia'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { DEVICE_STORAGE_KEY, useDeviceStore } from '@/entities/schedule'

import { useCalendarThemeStore } from './calendarThemeStore'

afterEach(() => {
  vi.useRealTimers()
  localStorage.clear()
})

describe('calendar display preferences', () => {
  it('prioritizes a relative birthday in the banner without changing the theme', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2027, 4, 9, 12))
    localStorage.setItem(DEVICE_STORAGE_KEY, JSON.stringify({ role: 'admin', householdId: null, participantId: null }))
    setActivePinia(createPinia())
    const themes = useCalendarThemeStore()
    expect(themes.bannerTheme).toBe('victory-day')

    expect(themes.saveRelative('Бабушка Оля', '1960-05-09')).toBe(true)
    expect(themes.active).toBe('victory-day')
    expect(themes.bannerTheme).toBe('birthday')
    expect(themes.birthdayNames).toEqual(['Бабушка Оля'])

    const entry = themes.preferences.relatives[0]!
    themes.setRelativeVisible(entry.id, false)
    expect(themes.bannerTheme).toBe('victory-day')
    themes.setHolidayVisible('victory-day', false)

    setActivePinia(createPinia())
    const restored = useCalendarThemeStore()
    expect(restored.preferences.relatives).toEqual([{ ...entry, visible: false }])
    expect(restored.bannerTheme).toBe('spring')
    restored.setRelativeVisible(entry.id, true)
    expect(restored.bannerTheme).toBe('birthday')

    useDeviceStore().setRole('guest')
    expect(restored.canCustomize).toBe(false)
    expect(restored.active).toBe('spring')
    expect(restored.bannerTheme).toBe('birthday')
  })
})
