import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import Button from 'primevue/button'
import PrimeVue from 'primevue/config'
import ToastService from 'primevue/toastservice'
import { describe, expect, it } from 'vitest'

import { useScheduleStore } from '@/entities/schedule'

import ScheduleWeek from './ScheduleWeek.vue'

const ANCHOR = '2026-03-02'

function mountWeek(participantId: string) {
  localStorage.clear()
  const pinia = createPinia()
  setActivePinia(pinia)
  const store = useScheduleStore()
  store.participants.splice(0, store.participants.length, { id: 'r', name: 'Миша', color: '#bde0fe', order: 0 })
  store.events.splice(
    0,
    store.events.length,
    { id: 'a', participantIds: ['r'], day: 'mon', start: '09:00', title: 'Вокал', category: 'activity' },
    { id: 'b', participantIds: ['r'], day: 'mon', start: '11:00', title: 'Секретное', category: 'activity', showInAll: false },
  )
  return mount(ScheduleWeek, {
    props: { participantId, anchor: ANCHOR },
    global: {
      plugins: [pinia, PrimeVue, ToastService],
      components: { Button },
      stubs: {
        AppDialog: { template: '<section><slot /><slot name="footer" /></section>' },
      },
    },
  })
}

describe('ScheduleWeek и вкладка «Все»', () => {
  it('скрытые события и их строки времени пропадают', () => {
    const wrapper = mountWeek('all')
    expect(wrapper.text()).toContain('Вокал')
    expect(wrapper.text()).not.toContain('Секретное')
    expect(wrapper.findAll('tbody tr')).toHaveLength(1)
  })

  it('в личной вкладке скрытое событие остаётся со значком', () => {
    const wrapper = mountWeek('r')
    expect(wrapper.text()).toContain('Секретное')
    expect(wrapper.findAll('.event-chip__badge--hidden')).toHaveLength(1)
  })

  it('передаёт дату открытой карточки и скрывает только выбранный повтор', async () => {
    const wrapper = mountWeek('all')
    await wrapper.get('button.event-chip__main').trigger('click')
    expect(wrapper.emitted('open-event')).toEqual([['a', ANCHOR]])

    useScheduleStore().removeEventOccurrence('a', ANCHOR)
    await wrapper.vm.$nextTick()
    expect(wrapper.text()).not.toContain('Вокал')

    await wrapper.setProps({ anchor: '2026-03-09' })
    expect(wrapper.text()).toContain('Вокал')
  })
})

describe('перенос занятий', () => {
  it('сохраняет перенос на свободное время без диалога', async () => {
    const wrapper = mountWeek('r')
    const store = useScheduleStore()
    store.updateSettings({ autoComplete: false })
    await wrapper.vm.$nextTick()
    const handle = wrapper.get('button[aria-label="Перенести: Вокал"]')
    const dataTransfer = { setData() {}, setDragImage() {}, dropEffect: '', effectAllowed: '' }
    await handle.trigger('dragstart', { dataTransfer })
    await wrapper.get('tbody tr:nth-child(2) td:nth-of-type(2)').trigger('drop', { dataTransfer })
    expect(wrapper.findComponent({ name: 'RescheduleDialog' }).exists()).toBe(false)
    expect(store.events).toContainEqual(expect.objectContaining({ title: 'Вокал', date: '2026-03-03', start: '11:00' }))
    wrapper.unmount()
  })

  it('подсвечивает слот, предлагает разрешение скрытого конфликта и сохраняет все изменения одним действием', async () => {
    const wrapper = mountWeek('all')
    const store = useScheduleStore()
    store.updateSettings({ autoComplete: false })
    store.addEvent({ participantIds: ['other'], day: 'wed', start: '11:00', title: 'Видимый слот', category: 'activity' })
    await wrapper.vm.$nextTick()
    const handle = wrapper.get('button[aria-label="Перенести: Вокал"]')
    const cell = wrapper.get('tbody tr:nth-child(2) td')
    const dataTransfer = { setData() {}, setDragImage() {}, dropEffect: '', effectAllowed: '' }
    const drop = async () => {
      await handle.trigger('dragstart', { dataTransfer })
      await cell.trigger('dragover', { dataTransfer })
      expect(cell.classes()).toContain('is-drop-target')
      await cell.trigger('drop', { dataTransfer })
      expect(cell.classes()).not.toContain('is-drop-target')
    }
    const button = (text: string) => wrapper.findAll('button').find((item) => item.text() === text)!

    await drop()
    expect(wrapper.get('fieldset').text()).toContain('Секретное')
    expect(button('Применить').attributes('disabled')).toBeDefined()
    await wrapper.get('select').setValue('remove')
    expect(store.events.find((event) => event.id === 'b')?.excludedDates).toBeUndefined()
    await button('Отмена').trigger('click')
    expect(wrapper.find('fieldset').exists()).toBe(false)
    expect(store.events.find((event) => event.id === 'a')?.excludedDates).toBeUndefined()

    await drop()
    await wrapper.get('select').setValue('remove')
    await button('Применить').trigger('click')
    expect(store.events.find((event) => event.id === 'a')?.excludedDates).toEqual([ANCHOR])
    expect(store.events.find((event) => event.id === 'b')?.excludedDates).toEqual([ANCHOR])
    expect(store.events).toContainEqual(expect.objectContaining({ title: 'Вокал', date: ANCHOR, start: '11:00' }))
    expect(store.undo()).toBe(true)
    expect(store.events.filter((event) => event.title === 'Вокал')).toHaveLength(1)
    expect(store.events.find((event) => event.id === 'b')?.excludedDates).toBeUndefined()
    wrapper.unmount()
  })
})
