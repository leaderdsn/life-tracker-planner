import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { DEVICE_STORAGE_KEY, useDeviceStore, useScheduleStore } from '@/entities/schedule'

import AppHeader from './AppHeader.vue'

vi.mock('vue-router', () => ({ useRoute: () => ({ query: {} }) }))
vi.mock('@/features/sync-settings', () => ({ SyncBadge: { template: '<i />' } }))

const OFF = 'Выключить звук на этом устройстве'
const ON = 'Включить звук на этом устройстве'

function mountHeader(role: string, prepare?: (store: ReturnType<typeof useScheduleStore>) => void) {
  localStorage.setItem(
    DEVICE_STORAGE_KEY,
    JSON.stringify({ role, householdId: null, participantId: role === 'participant' ? 'misha' : null }),
  )
  setActivePinia(createPinia())
  prepare?.(useScheduleStore())
  return mount(AppHeader, { global: { stubs: { RouterLink: { template: '<a><slot /></a>' } } } })
}

describe('AppHeader mute toggle', () => {
  beforeEach(() => localStorage.clear())

  it('toggles and persists the device mute for the admin', async () => {
    const wrapper = mountHeader('admin')
    const button = wrapper.get(`[aria-label="${OFF}"]`)
    expect(button.attributes('aria-pressed')).toBe('false')
    await button.trigger('click')
    expect(wrapper.get(`[aria-label="${ON}"]`).attributes('aria-pressed')).toBe('true')
    expect(useDeviceStore().muted).toBe(true)
    expect(JSON.parse(localStorage.getItem(DEVICE_STORAGE_KEY) ?? '{}').muted).toBe(true)
  })

  it('is hidden on a participant device', () => {
    const wrapper = mountHeader('participant')
    expect(wrapper.find(`[aria-label="${OFF}"]`).exists()).toBe(false)
  })
})

describe('AppHeader birthday greeting', () => {
  beforeEach(() => localStorage.clear())
  afterEach(() => vi.useRealTimers())

  it('highlights only the participant whose birthday is today and greets them', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2026, 5, 12, 12))
    const wrapper = mountHeader('admin', (store) => {
      const birthday = store.addParticipant({ name: 'Аня', color: '#d76a8a' })
      store.updateParticipant(birthday.id, { birthDate: '2015-06-12' })
      store.addParticipant({ name: 'Иван', color: '#4d7db8' })
    })
    const highlighted = wrapper.findAll('.app-header__tab.is-birthday')
    expect(highlighted).toHaveLength(1)
    expect(highlighted[0]?.text()).toContain('Аня')
    expect(highlighted[0]?.text()).toContain('С днём рождения!')
  })
})
