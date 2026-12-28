import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { DEVICE_STORAGE_KEY, useDeviceStore } from '@/entities/schedule'

import GuestPage from './GuestPage.vue'

vi.mock('@/widgets/guest-board', () => ({
  GuestBoard: { template: '<div><slot name="actions" /></div>' },
}))
vi.mock('@/features/guest-exit', () => ({ GuestExit: { template: '<span />' } }))
vi.mock('../model/useGuestSession', async () => {
  const { ref } = await import('vue')
  return {
    useGuestSession: () => ({
      started: ref(true),
      audioReady: ref(true),
      fullscreen: ref(false),
      start: vi.fn(),
      enableAudio: vi.fn(),
      toggleFullscreen: vi.fn(),
    }),
  }
})

const OFF = 'Выключить звук'
const ON = 'Включить звук'

beforeEach(() => {
  localStorage.clear()
  setActivePinia(createPinia())
})

afterEach(() => {
  vi.clearAllMocks()
  localStorage.clear()
})

describe('GuestPage mute toggle', () => {
  it('toggles and persists the guest-screen mute', async () => {
    const wrapper = mount(GuestPage)
    const button = wrapper.get(`[aria-label="${OFF}"]`)
    expect(button.attributes('aria-pressed')).toBe('false')
    await button.trigger('click')
    expect(wrapper.get(`[aria-label="${ON}"]`).attributes('aria-pressed')).toBe('true')
    expect(useDeviceStore().muted).toBe(true)
    expect(JSON.parse(localStorage.getItem(DEVICE_STORAGE_KEY) ?? '{}').muted).toBe(true)
    await wrapper.get(`[aria-label="${ON}"]`).trigger('click')
    expect(wrapper.get(`[aria-label="${OFF}"]`).attributes('aria-pressed')).toBe('false')
    expect(useDeviceStore().muted).toBe(false)
  })

  it.each(['guest', 'participant'] as const)('is hidden for a non-admin device (%s)', (role) => {
    useDeviceStore().setRole(role)
    const wrapper = mount(GuestPage)
    expect(wrapper.find(`[aria-label="${OFF}"]`).exists()).toBe(false)
    expect(wrapper.find(`[aria-label="${ON}"]`).exists()).toBe(false)
  })
})
