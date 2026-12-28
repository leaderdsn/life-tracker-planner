import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { DEVICE_STORAGE_KEY, hashPin, useDeviceStore, useScheduleStore } from '@/entities/schedule'
import type * as GuestExitModule from '@/features/guest-exit'

import GuestPage from './GuestPage.vue'

vi.mock('@/widgets/guest-board', () => ({
  GuestBoard: { template: '<div><slot name="actions" /></div>' },
}))
vi.mock('@/features/guest-exit', async (importOriginal) => {
  const actual = await importOriginal<typeof GuestExitModule>()
  return { ...actual, GuestExit: { template: '<span />' } }
})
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

const AppDialogStub = {
  props: { visible: Boolean },
  emits: ['update:visible'],
  template: '<div v-if="visible" class="app-dialog-stub"><slot /></div>',
}

function mountGuest() {
  return mount(GuestPage, {
    global: { stubs: { AppDialog: AppDialogStub } },
  })
}

async function enterPin(wrapper: ReturnType<typeof mountGuest>, digits: string) {
  for (const digit of digits) await wrapper.get(`.pin-keypad [data-key="${digit}"]`).trigger('click')
  await wrapper.get('.pin-keypad [data-key="submit"]').trigger('click')
}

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
    const wrapper = mountGuest()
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
    const wrapper = mountGuest()
    expect(wrapper.find(`[aria-label="${OFF}"]`).exists()).toBe(false)
    expect(wrapper.find(`[aria-label="${ON}"]`).exists()).toBe(false)
  })

  it('requires the on-screen PIN to mute when a mute PIN is set', async () => {
    useScheduleStore().updateSettings({ guestPinHash: await hashPin('1234') })
    const wrapper = mountGuest()

    await wrapper.get(`[aria-label="${OFF}"]`).trigger('click')
    expect(useDeviceStore().muted).toBe(false)
    expect(wrapper.find('.app-dialog-stub').exists()).toBe(true)

    await enterPin(wrapper, '1234')
    await flushPromises()
    await vi.waitFor(() => expect(useDeviceStore().muted).toBe(true))
    expect(wrapper.find('.app-dialog-stub').exists()).toBe(false)
  })

  it('rejects a wrong PIN and clears the keypad', async () => {
    useScheduleStore().updateSettings({ guestPinHash: await hashPin('1234') })
    const wrapper = mountGuest()
    await wrapper.get(`[aria-label="${OFF}"]`).trigger('click')

    await enterPin(wrapper, '0000')
    await vi.waitFor(() => expect(wrapper.get('[role="alert"]').text()).toBe('Неверный PIN'))
    expect(useDeviceStore().muted).toBe(false)
    expect(wrapper.find('.app-dialog-stub').exists()).toBe(true)
    await vi.waitFor(() => expect(wrapper.findAll('.pin-keypad__dot.is-filled')).toHaveLength(0))
  })

  it('unmutes without asking for the PIN', async () => {
    useScheduleStore().updateSettings({ guestPinHash: await hashPin('1234') })
    const device = useDeviceStore()
    device.toggleMuted()
    const wrapper = mountGuest()

    await wrapper.get(`[aria-label="${ON}"]`).trigger('click')
    expect(device.muted).toBe(false)
    expect(wrapper.find('.app-dialog-stub').exists()).toBe(false)
  })

  it('ignores physical keyboard input in the mute PIN dialog', async () => {
    useScheduleStore().updateSettings({ guestPinHash: await hashPin('1234') })
    const wrapper = mountGuest()
    await wrapper.get(`[aria-label="${OFF}"]`).trigger('click')

    for (const key of ['1', '2', '3', '4', 'Enter']) {
      await wrapper.get('.pin-keypad').trigger('keydown', { key })
    }
    await flushPromises()
    expect(useDeviceStore().muted).toBe(false)
    expect(wrapper.findAll('.pin-keypad__dot.is-filled')).toHaveLength(0)
  })
})
