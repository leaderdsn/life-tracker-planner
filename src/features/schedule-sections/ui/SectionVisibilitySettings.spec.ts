import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it } from 'vitest'
import { nextTick } from 'vue'

import { usePageSectionsStore } from '../model/pageSections'
import SectionVisibilitySettings from './SectionVisibilitySettings.vue'

const SelectStub = {
  props: ['modelValue', 'options', 'inputId'],
  emits: ['update:modelValue'],
  template: `<select :id="inputId" :value="modelValue" @change="$emit('update:modelValue', $event.target.value)">
    <option v-for="option in options" :key="option.value" :value="option.value">{{ option.label }}</option>
  </select>`,
}

beforeEach(() => {
  localStorage.clear()
  setActivePinia(createPinia())
})

describe('SectionVisibilitySettings', () => {
  it('показывает выбор области для каждого раздела', async () => {
    const wrapper = mount(SectionVisibilitySettings, { global: { stubs: { Select: SelectStub } } })
    const sections = usePageSectionsStore()
    expect(wrapper.text()).toContain('Показывать всем')
    expect(wrapper.text()).toContain('Скрыть у себя')
    expect(wrapper.text()).toContain('Скрыть у всех')

    const selects = wrapper.findAll('select')
    expect(selects).toHaveLength(3)
    await selects[0]!.setValue('self')
    await nextTick()
    expect(sections.modes.progress).toBe('self')

    await selects[1]!.setValue('all')
    await nextTick()
    expect(sections.modes.yearSummary).toBe('all')

    await selects[2]!.setValue('all')
    await nextTick()
    expect(sections.modes.legend).toBe('all')
  })
})
