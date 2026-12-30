import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it } from 'vitest'
import { nextTick } from 'vue'

import { useLegendCollapsed } from '../model/useLegendCollapsed'
import LegendContent from './LegendContent.vue'
import ScheduleLegend from './ScheduleLegend.vue'

beforeEach(() => {
  localStorage.clear()
  setActivePinia(createPinia())
  useLegendCollapsed().collapsed.value = false
})

function mountLegend() {
  return mount(ScheduleLegend, { global: { stubs: { LegendContent: true } } })
}

describe('ScheduleLegend toggle', () => {
  it('explains all five access icons in the legend', () => {
    const wrapper = mount(LegendContent)
    const access = wrapper.findAll('section').find((section) => section.get('button').text() === 'Роли и права доступа')!
    expect(access.findAll('.access-badge')).toHaveLength(5)
    expect(access.findAll('.legend-row__text').map((row) => row.text())).toEqual([
      'Владелец комнаты',
      'Соадминистратор',
      'Может редактировать назначенные занятия',
      'Может создавать и удалять свои занятия',
      'Может исключать себя из общих занятий',
    ])
  })

  it('remembers sections independently when the legend is reopened', async () => {
    const sectionToggle = (wrapper: ReturnType<typeof mount<typeof LegendContent>>, title: string) =>
      wrapper.findAll('.legend-section__toggle').find((button) => button.text() === title)!
    const wrapper = mount(LegendContent)
    await sectionToggle(wrapper, 'Роли и права доступа').trigger('click')
    expect(sectionToggle(wrapper, 'Время').attributes('aria-expanded')).toBe('true')
    expect(JSON.parse(localStorage.getItem('life-tracker:legend-sections') ?? '[]')).toEqual(['access'])
    wrapper.unmount()

    const reopened = mount(LegendContent)
    const access = sectionToggle(reopened, 'Роли и права доступа')
    expect(access.attributes('aria-expanded')).toBe('false')
    expect(reopened.get(`[id="${access.attributes('aria-controls')}"]`).isVisible()).toBe(false)
    await access.trigger('click')
    expect(JSON.parse(localStorage.getItem('life-tracker:legend-sections') ?? '[]')).toEqual([])
    reopened.unmount()
  })

  it('кнопка без текста: только значок, подсказка и aria-label', () => {
    const toggle = mountLegend().get('.schedule-legend__toggle')
    expect(toggle.text()).toBe('')
    expect(toggle.find('svg').exists()).toBe(true)
    expect(toggle.attributes('title')).toBe('Скрыть обозначения')
    expect(toggle.attributes('aria-label')).toBe('Скрыть обозначения')
    expect(toggle.attributes('aria-expanded')).toBe('true')
  })

  it('в свёрнутом виде подпись меняется, остаётся только полоска с кнопкой', async () => {
    const wrapper = mountLegend()
    await wrapper.get('.schedule-legend__toggle').trigger('click')
    await nextTick()
    const toggle = wrapper.get('.schedule-legend__toggle')
    expect(wrapper.classes()).toContain('is-collapsed')
    expect(toggle.attributes('title')).toBe('Показать обозначения')
    expect(toggle.attributes('aria-label')).toBe('Показать обозначения')
    expect(toggle.attributes('aria-expanded')).toBe('false')
    expect(wrapper.get('.schedule-legend__body').isVisible()).toBe(false)
  })
})
