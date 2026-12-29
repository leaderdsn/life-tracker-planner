import { createPinia, disposePinia, setActivePinia } from 'pinia'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { DEVICE_STORAGE_KEY, useDeviceStore } from '@/entities/schedule'
import { useRoomStore } from '@/entities/room'

import { useCalendarThemeStore } from './calendarThemeStore'

afterEach(() => {
  vi.useRealTimers()
  localStorage.clear()
})

describe('calendar display preferences', () => {
  it('imports existing preferences once and follows the same account on a second device', () => {
    const key = 'app:calendar-theme:test-room:admin@example.com'
    const listeners = new Set<(value: unknown) => void>()
    let remote: object | null = null
    function openDevice() {
      const pinia = createPinia()
      setActivePinia(pinia)
      const room = useRoomStore()
      room.enabled = true
      room.session = { role: 'admin', room: 'test-room', owner: true, email: 'admin@example.com', emailVerified: true }
      vi.spyOn(room, 'watchRestrictedThemes').mockReturnValue(() => {})
      vi.spyOn(room, 'watchAppearance').mockImplementation((receive) => {
        listeners.add(receive)
        receive(remote)
        return () => { listeners.delete(receive) }
      })
      const writes = vi.spyOn(room, 'saveAppearance').mockImplementation((initial, changes) => {
        remote = { ...(remote ?? initial), ...changes }
        listeners.forEach((receive) => receive(remote))
        return Promise.resolve()
      })
      return { pinia, themes: useCalendarThemeStore(), writes }
    }

    const fresh = openDevice()
    expect(fresh.writes).not.toHaveBeenCalled()
    localStorage.setItem(key, JSON.stringify({ transparentPanels: true }))
    const existing = openDevice()
    expect(existing.writes).toHaveBeenCalledTimes(1)
    expect(fresh.themes.preferences.transparentPanels).toBe(true)
    fresh.themes.setTransparentPanels(false)
    expect(existing.themes.preferences.transparentPanels).toBe(false)
    localStorage.setItem(key, JSON.stringify({ transparentPanels: true }))
    const reopened = openDevice()
    expect(reopened.themes.preferences.transparentPanels).toBe(false)
    expect(reopened.writes).not.toHaveBeenCalled()
    for (const device of [fresh, existing, reopened]) disposePinia(device.pinia)
    expect(listeners.size).toBe(0)
  })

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
