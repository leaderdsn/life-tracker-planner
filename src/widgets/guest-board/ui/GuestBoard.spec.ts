import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { useScheduleStore } from '@/entities/schedule'

import GuestBoard from './GuestBoard.vue'

vi.mock('@/features/sync-settings', () => ({ SyncBadge: { template: '<span />' } }))

afterEach(() => {
  vi.restoreAllMocks()
  localStorage.clear()
})

describe('GuestBoard', () => {
  it('lets ten participants be browsed in readable groups and opened individually', async () => {
    localStorage.clear()
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(1440)
    const pinia = createPinia()
    setActivePinia(pinia)
    const store = useScheduleStore()
    for (let index = 1; index <= 10; index++) store.addParticipant({ name: `Участник ${index}`, color: '#00897B' })

    const wrapper = mount(GuestBoard, { global: { plugins: [pinia], stubs: { CalendarThemeBanner: true } } })
    try {
      await wrapper.vm.$nextTick()
      const names = () => wrapper.findAll('.guest-column__name').map((name) => name.text())
      expect(names()).toEqual(['Участник 1', 'Участник 2', 'Участник 3', 'Участник 4', 'Участник 5'])
      await wrapper.get('[aria-label="Следующая страница участников"]').trigger('click')
      expect(names()).toEqual(['Участник 6', 'Участник 7', 'Участник 8', 'Участник 9', 'Участник 10'])
      await wrapper.get('button[aria-label="Участник 8"]').trigger('click')
      expect(names()).toEqual(['Участник 8'])
    } finally {
      wrapper.unmount()
    }
  })
})
