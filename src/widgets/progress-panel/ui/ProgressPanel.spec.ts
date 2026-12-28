import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it } from 'vitest'
import { nextTick } from 'vue'

import { useProgressCollapsed } from '../model/useSectionCollapsed'
import ProgressPanel from './ProgressPanel.vue'

beforeEach(() => {
  localStorage.clear()
  setActivePinia(createPinia())
  useProgressCollapsed().collapsed.value = false
})

describe('ProgressPanel collapse', () => {
  it('сворачивает и разворачивает раздел', async () => {
    const wrapper = mount(ProgressPanel, { props: { participantId: 'all' } })
    const toggle = wrapper.get('.progress-panel__toggle')
    expect(wrapper.text()).toContain('Выполнено')
    expect(toggle.attributes('aria-expanded')).toBe('true')
    expect(toggle.attributes('title')).toBe('Свернуть раздел «Выполнено»')

    await toggle.trigger('click')
    await nextTick()
    expect(wrapper.classes()).toContain('is-collapsed')
    expect(wrapper.get('.progress-panel__toggle').attributes('title')).toBe('Развернуть раздел «Выполнено»')
    expect(wrapper.get('.progress-panel__toggle').attributes('aria-expanded')).toBe('false')
    expect(wrapper.get('.progress-panel__sections').isVisible()).toBe(false)
    expect(localStorage.getItem('life-tracker:progress-collapsed')).toBe('1')

    await wrapper.get('.progress-panel__toggle').trigger('click')
    await nextTick()
    expect(wrapper.classes()).not.toContain('is-collapsed')
    expect(wrapper.get('.progress-panel__sections').attributes('style') ?? '').not.toContain('display: none')
  })
})
