import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'

import { useDeviceStore, useScheduleStore } from '@/entities/schedule'

import { usePageSectionsStore } from './pageSections'

const LOCAL_KEY = 'life-tracker:hidden-sections:local'

beforeEach(() => {
  localStorage.clear()
  vi.useFakeTimers()
  setActivePinia(createPinia())
})

afterEach(() => {
  vi.useRealTimers()
})

describe('page section visibility', () => {
  it('по умолчанию показывает все разделы', () => {
    const sections = usePageSectionsStore()
    expect(sections.hidden).toEqual({ progress: false, yearSummary: false, legend: false })
    expect(sections.modes).toEqual({ progress: 'off', yearSummary: 'off', legend: 'off' })
  })

  it('скрывает раздел только у администратора на этом устройстве', async () => {
    const sections = usePageSectionsStore()
    const device = useDeviceStore()
    const schedule = useScheduleStore()

    sections.setMode('progress', 'self')
    await nextTick()
    expect(sections.hidden.progress).toBe(true)
    expect(sections.modes.progress).toBe('self')
    expect(schedule.settings.hiddenSections.progress).toBe(false)
    expect(JSON.parse(localStorage.getItem(LOCAL_KEY) as string)).toMatchObject({ progress: true })

    device.setRole('participant')
    await nextTick()
    expect(sections.hidden.progress).toBe(false)
    expect(sections.modes.progress).toBe('off')

    sections.setMode('legend', 'all')
    expect(schedule.settings.hiddenSections.legend).toBe(false)

    device.setRole('admin')
    await nextTick()
    expect(sections.hidden.progress).toBe(true)
  })

  it('скрывает раздел у всех через общие настройки', async () => {
    const sections = usePageSectionsStore()
    const device = useDeviceStore()
    const schedule = useScheduleStore()

    sections.setMode('yearSummary', 'all')
    expect(sections.hidden.yearSummary).toBe(true)
    expect(sections.modes.yearSummary).toBe('all')
    expect(schedule.settings.hiddenSections.yearSummary).toBe(true)

    await nextTick()
    vi.advanceTimersByTime(400)
    device.setRole('participant')
    await nextTick()
    expect(sections.hidden.yearSummary).toBe(true)
  })

  it('переключает режим и снимает скрытие', async () => {
    const sections = usePageSectionsStore()
    const schedule = useScheduleStore()

    sections.setMode('progress', 'self')
    sections.setMode('progress', 'all')
    await nextTick()
    expect(schedule.settings.hiddenSections.progress).toBe(true)
    expect(sections.modes.progress).toBe('all')
    expect(JSON.parse(localStorage.getItem(LOCAL_KEY) as string)).toMatchObject({ progress: false })

    sections.setMode('progress', 'off')
    await nextTick()
    expect(schedule.settings.hiddenSections.progress).toBe(false)
    expect(sections.hidden.progress).toBe(false)
    expect(sections.modes.progress).toBe('off')
  })
})
