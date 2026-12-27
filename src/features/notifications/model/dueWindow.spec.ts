import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { useScheduleStore } from '@/entities/schedule'

import { useReminderScheduler } from './useReminderScheduler'

describe('due window with a throttled tick', () => {
  beforeEach(() => {
    localStorage.clear()
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2024, 2, 4, 14, 40))
    setActivePinia(createPinia())
    const store = useScheduleStore()
    store.events = []
    store.addEvent({ participantIds: ['misha'], day: 'mon', start: '15:00', title: 'Вокал', category: 'activity' })
    store.addEvent({ participantIds: ['petya'], day: 'mon', start: '15:00', title: 'Плавание', category: 'activity' })
    store.updateSettings({ notificationsEnabled: true, quietHours: null, defaultRemindBefore: 10 })
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('fires once for every participant after a one-minute tick gap', () => {
    const onToast = vi.fn()
    const scheduler = useReminderScheduler({ onToast })
    vi.setSystemTime(new Date(2024, 2, 4, 14, 51))
    scheduler.tick()
    expect(onToast).toHaveBeenCalledTimes(2)
    scheduler.tick()
    expect(onToast).toHaveBeenCalledTimes(2)
    scheduler.stop()
  })

  it('reminds about a Tuesday event two hours before it, on Monday evening', () => {
    const store = useScheduleStore()
    store.addEvent({ participantIds: ['misha'], day: 'tue', start: '00:30', title: 'Поездка', category: 'activity', remindBefore: 120 })
    vi.setSystemTime(new Date(2024, 2, 4, 22, 29))
    const onToast = vi.fn()
    const scheduler = useReminderScheduler({ onToast })
    try {
      expect(onToast).not.toHaveBeenCalled()
      vi.setSystemTime(new Date(2024, 2, 4, 22, 30))
      scheduler.tick()
      expect(onToast).toHaveBeenCalledExactlyOnceWith(expect.stringContaining('Через 120 мин: Поездка'))
    } finally {
      scheduler.stop()
    }
  })
})
