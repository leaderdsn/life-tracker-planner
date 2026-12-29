import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import MultiSelect from 'primevue/multiselect'
import Select from 'primevue/select'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { useScheduleStore } from '../model/scheduleStore'
import EventForm from './EventForm.vue'

import type { ScheduleEvent } from '../model/types'

beforeEach(() => {
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: () => undefined, removeEventListener: () => undefined }))
  localStorage.clear()
  setActivePinia(createPinia())
})

const base: ScheduleEvent = {
  id: 'e1',
  participantIds: ['r'],
  day: 'mon',
  start: '09:00',
  title: 'Вокал',
  category: 'activity',
}

function mountForm(initial?: ScheduleEvent) {
  return mount(EventForm, { props: { participantIds: ['r'], submitLabel: 'Сохранить', initial } })
}

const toggle = (wrapper: ReturnType<typeof mountForm>) => wrapper.get('input[id$="-show-all"]')
const submitted = (wrapper: ReturnType<typeof mountForm>) =>
  (wrapper.emitted('submit')![0] as [Record<string, unknown>[]])[0][0]

it('сохраняет нескольких выбранных участников одного занятия', async () => {
  const store = useScheduleStore()
  const first = store.addParticipant({ name: 'Руслан', color: '#00897B' })
  const second = store.addParticipant({ name: 'Ратмир', color: '#3748BF' })
  const initial = { ...base, participantIds: [first.id] }
  const wrapper = mount(EventForm, { props: { initial, participantIds: initial.participantIds, chooseParticipants: true, submitLabel: 'Сохранить' } })
  const participants = wrapper.getComponent(MultiSelect)
  expect(participants.props('modelValue')).toEqual([first.id])
  expect(participants.props('options')).toContainEqual(second)
  participants.vm.$emit('update:modelValue', [first.id, second.id])
  await wrapper.get('form').trigger('submit')
  expect(submitted(wrapper)).toMatchObject({ participantIds: [first.id, second.id] })
})

describe('EventForm «Показывать во вкладке «Все»»', () => {
  it('включено по умолчанию и подписано', () => {
    const wrapper = mountForm()
    expect(wrapper.text()).toContain('Показывать во вкладке «Все»')
    expect((toggle(wrapper).element as HTMLInputElement).checked).toBe(true)
  })

  it('по умолчанию не пишет showInAll: false', async () => {
    const wrapper = mountForm(base)
    await wrapper.get('form').trigger('submit')
    expect(submitted(wrapper)).not.toHaveProperty('showInAll', false)
  })

  it('выключенный переключатель сохраняет showInAll: false', async () => {
    const wrapper = mountForm(base)
    await toggle(wrapper).setValue(false)
    await wrapper.get('form').trigger('submit')
    expect(submitted(wrapper)).toHaveProperty('showInAll', false)
  })

  it('у скрытого события при редактировании выключен', () => {
    expect((toggle(mountForm({ ...base, showInAll: false })).element as HTMLInputElement).checked).toBe(false)
  })
})

describe('EventForm «Своё время»', () => {
  it('сохраняет 120 минут при отправке формы без отдельного подтверждения', async () => {
    const wrapper = mountForm(base)
    const select = wrapper.findAllComponents(Select).find((component) => component.props('inputId')?.endsWith('-remind'))!
    select.vm.$emit('update:modelValue', 'custom')
    await wrapper.vm.$nextTick()
    await wrapper.get('input[id$="-remind-custom"]').setValue('120')
    await wrapper.get('form').trigger('submit')
    expect(submitted(wrapper)).toHaveProperty('remindBefore', 120)
  })

  it('показывает сохранённый интервал и не принимает дробное значение', async () => {
    const wrapper = mountForm({ ...base, remindBefore: 120 })
    const input = wrapper.get<HTMLInputElement>('input[id$="-remind-custom"]')
    expect(input.element.value).toBe('120')
    await input.setValue('2.5')
    await wrapper.get('form').trigger('submit')
    expect(wrapper.emitted('submit')).toBeUndefined()
    expect(wrapper.get('[role="alert"]').text()).toContain('Введите целое число')
  })
})

it('редактирует многострочное описание и может очистить его', async () => {
  const wrapper = mountForm({ ...base, note: 'Старая заметка', category: 'leisure' })
  const field = wrapper.get<HTMLTextAreaElement>('textarea[id$="-note"]')
  expect(field.element.value).toBe('Старая заметка')
  await field.setValue('Билеты в телефоне\nВстречаемся у входа')
  await wrapper.get('form').trigger('submit')
  expect(submitted(wrapper)).toMatchObject({ note: 'Билеты в телефоне\nВстречаемся у входа', category: 'leisure' })
  await field.setValue('')
  await wrapper.get('form').trigger('submit')
  expect(wrapper.emitted('submit')?.[1]?.[0]).toEqual([expect.not.objectContaining({ note: expect.anything() })])
})
