import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'

import { useScheduleStore } from '@/entities/schedule'

import { useYearSummaryCollapsed } from '../model/useSectionCollapsed'
import YearSummary from './YearSummary.vue'

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date(2026, 11, 28, 12))
  localStorage.clear()
  setActivePinia(createPinia())
  useYearSummaryCollapsed().collapsed.value = false
})

afterEach(() => {
  vi.useRealTimers()
})

describe('YearSummary collapse', () => {
  it('сворачивает и разворачивает итоги года', async () => {
    useScheduleStore().addParticipant({ name: 'Миша', color: '#fff' })
    const wrapper = mount(YearSummary, { props: { participantId: 'all' } })
    const toggle = wrapper.get('.year-summary__toggle')
    expect(wrapper.text()).toContain('Итоги 2026 года')
    expect(toggle.attributes('aria-expanded')).toBe('true')
    expect(toggle.attributes('title')).toBe('Свернуть итоги года')

    await toggle.trigger('click')
    await nextTick()
    expect(wrapper.classes()).toContain('is-collapsed')
    expect(wrapper.get('.year-summary__toggle').attributes('title')).toBe('Развернуть итоги года')
    expect(wrapper.get('.year-summary__toggle').attributes('aria-expanded')).toBe('false')
    expect(wrapper.get('.year-summary__body').isVisible()).toBe(false)
    expect(localStorage.getItem('life-tracker:year-summary-collapsed')).toBe('1')

    wrapper.unmount()
  })
})
