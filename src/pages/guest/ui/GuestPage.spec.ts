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
const sessionMocks = vi.hoisted(() => ({
  start: vi.fn(),
  enableAudio: vi.fn(),
  toggleFullscreen: vi.fn(),
}))

vi.mock('../model/useGuestSession', async () => {
  const { ref } = await import('vue')
  return {
    useGuestSession: () => ({
      started: ref(true),
      audioReady: ref(true),
      fullscreen: ref(false),
      start: sessionMocks.start,
      enableAudio: sessionMocks.enableAudio,
      toggleFullscreen: sessionMocks.toggleFullscreen,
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
  Reflect.deleteProperty(document, 'fullscreenElement')
})

function setFullscreen(active: boolean) {
  Object.defineProperty(document, 'fullscreenElement', {
    configurable: true,
    get: () => (active ? document.documentElement : null),
  })
}

describe('GuestPage mute toggle', () => {
  it('loads the music player on demand and stops it when the administrator disables music', async () => {
    const store = useScheduleStore()
    const wrapper = mountGuest()
    expect(wrapper.find('[aria-label="Яндекс Музыка"]').exists()).toBe(false)
    store.updateSettings({ guestMusicEnabled: true, guestMusicUrl: 'https://music.yandex.ru/album/1/track/2', guestPinHash: await hashPin('1234') })
    await flushPromises()
    expect(wrapper.find('iframe').exists()).toBe(false)
    await wrapper.get('button[aria-label="Яндекс Музыка"]').trigger('click')
    expect(wrapper.find('iframe').exists()).toBe(false)
    await enterPin(wrapper, '0000')
    await vi.waitFor(() => expect(wrapper.get('[role="alert"]').text()).toBe('Неверный PIN'))
    expect(wrapper.find('iframe').exists()).toBe(false)
    await enterPin(wrapper, '1234')
    await vi.waitFor(() => expect(wrapper.find('iframe').exists()).toBe(true))
    const frame = wrapper.get('iframe').element
    expect(frame.getAttribute('src')).toBe('https://music.yandex.ru/iframe/album/1/track/2')
    await wrapper.get('button[aria-label="Свернуть плеер"]').trigger('click')
    expect(wrapper.get('iframe').element).toBe(frame)
    await wrapper.get('button[aria-label="Яндекс Музыка"]').trigger('click')
    expect(wrapper.get('iframe').element).toBe(frame)
    expect(wrapper.find('.pin-keypad').exists()).toBe(false)
    await wrapper.get('button[aria-label="Закрыть и остановить музыку"]').trigger('click')
    expect(wrapper.find('iframe').exists()).toBe(false)
    await wrapper.get('button[aria-label="Яндекс Музыка"]').trigger('click')
    expect(wrapper.find('.pin-keypad').exists()).toBe(true)
    await enterPin(wrapper, '1234')
    await vi.waitFor(() => expect(wrapper.find('iframe').exists()).toBe(true))
    store.updateSettings({ guestMusicEnabled: false })
    await flushPromises()
    expect(wrapper.find('iframe').exists()).toBe(false)
    expect(wrapper.find('button[aria-label="Яндекс Музыка"]').exists()).toBe(false)
    wrapper.unmount()
  })

  it('does not mute when no PIN has been configured', async () => {
    const wrapper = mountGuest()
    await wrapper.get(`[aria-label="${OFF}"]`).trigger('click')
    expect(useDeviceStore().muted).toBe(false)
    expect(wrapper.get('.app-dialog-stub').text()).toContain('сначала задайте PIN')
    expect(wrapper.find('.pin-keypad').exists()).toBe(false)
  })

  it('uses the administrator PIN as a fallback in local mode', async () => {
    useScheduleStore().updateSettings({ adminPinHash: await hashPin('4321') })
    const wrapper = mountGuest()
    await wrapper.get(`[aria-label="${OFF}"]`).trigger('click')
    expect(wrapper.get('.app-dialog-stub').text()).toContain('Введите PIN администратора')
    expect(useDeviceStore().muted).toBe(false)
    await enterPin(wrapper, '4321')
    await vi.waitFor(() => expect(useDeviceStore().muted).toBe(true))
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
    expect(JSON.parse(localStorage.getItem(DEVICE_STORAGE_KEY) ?? '{}').muted).toBe(true)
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

describe('GuestPage fullscreen', () => {
  it('enters fullscreen without asking for a PIN', async () => {
    setFullscreen(false)
    const wrapper = mountGuest()
    await wrapper.get('.guest-page__fullscreen').trigger('click')
    expect(sessionMocks.toggleFullscreen).toHaveBeenCalledTimes(1)
    expect(wrapper.find('.app-dialog-stub').exists()).toBe(false)
  })

  it('requires the on-screen PIN to leave fullscreen', async () => {
    useScheduleStore().updateSettings({ guestPinHash: await hashPin('1234') })
    setFullscreen(true)
    const wrapper = mountGuest()

    await wrapper.get('.guest-page__fullscreen').trigger('click')
    expect(sessionMocks.toggleFullscreen).not.toHaveBeenCalled()
    expect(wrapper.get('.app-dialog-stub').text()).toContain('Введите PIN гостевого экрана')

    await enterPin(wrapper, '1234')
    await flushPromises()
    await vi.waitFor(() => expect(sessionMocks.toggleFullscreen).toHaveBeenCalledTimes(1))
    expect(wrapper.find('.app-dialog-stub').exists()).toBe(false)
  })

  it('asks to configure a PIN before leaving fullscreen without one', async () => {
    setFullscreen(true)
    const wrapper = mountGuest()
    await wrapper.get('.guest-page__fullscreen').trigger('click')
    expect(wrapper.get('.app-dialog-stub').text()).toContain('сначала задайте PIN')
    expect(wrapper.find('.pin-keypad').exists()).toBe(false)
  })
})
