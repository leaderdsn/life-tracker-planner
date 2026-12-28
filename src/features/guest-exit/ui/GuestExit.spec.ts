import { mount } from '@vue/test-utils'
import type { VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'

import { useRoomStore } from '@/entities/room'
import { hashPin, useDeviceStore, useScheduleStore, verifyPin } from '@/entities/schedule'
import { isGuestScreenLocked, ROUTE_NAMES, setGuestScreenLocked } from '@/shared/config'

import GuestExit from './GuestExit.vue'

vi.mock('@/shared/config', async (original) => {
  const config = await original<{ env: Record<string, unknown> }>()
  return { ...config, env: { ...config.env, firebase: {} } }
})

const AppDialogStub = {
  props: { visible: Boolean },
  emits: ['update:visible'],
  template: '<div v-if="visible" class="app-dialog-stub"><slot /></div>',
}

async function setup(prepare?: (store: ReturnType<typeof useScheduleStore>) => Promise<void> | void) {
  localStorage.clear()
  const pinia = createPinia()
  setActivePinia(pinia)
  useDeviceStore().setRole('admin')
  const store = useScheduleStore()
  await prepare?.(store)
  const stub = { template: '<div />' }
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/all', name: ROUTE_NAMES.all, component: stub },
      { path: '/guest', name: ROUTE_NAMES.guest, component: stub },
    ],
  })
  await router.push({ name: ROUTE_NAMES.guest })
  await router.isReady()
  setGuestScreenLocked(true)
  const wrapper = mount(GuestExit, {
    global: {
      plugins: [pinia, router],
      stubs: { AppDialog: AppDialogStub },
    },
  })
  return { wrapper, router, store }
}

async function enterPin(wrapper: VueWrapper, digits: string) {
  for (const digit of digits) await wrapper.get(`.pin-keypad [data-key="${digit}"]`).trigger('click')
  await wrapper.get('.pin-keypad [data-key="submit"]').trigger('click')
}

beforeEach(() => {
  localStorage.clear()
  setGuestScreenLocked(false)
})

describe('GuestExit', () => {
  it('returns to the schedule through the on-screen guest PIN', async () => {
    const { wrapper, router } = await setup(async (store) => {
      store.updateSettings({ guestPinHash: await hashPin('1234') })
    })

    await wrapper.get('[aria-label="К расписанию"]').trigger('click')
    expect(wrapper.find('.pin-keypad').exists()).toBe(true)
    expect(wrapper.find('#guest-exit-credential').exists()).toBe(false)

    for (const key of ['1', '2', '3', '4', 'Enter']) {
      await wrapper.get('.pin-keypad').trigger('keydown', { key })
    }
    expect(wrapper.findAll('.pin-keypad__dot.is-filled')).toHaveLength(0)

    await enterPin(wrapper, '0000')
    await vi.waitFor(() => expect(wrapper.get('[role="alert"]').text()).toBe('Неверный PIN'))
    expect(router.currentRoute.value.name).toBe(ROUTE_NAMES.guest)
    await vi.waitFor(() => expect(wrapper.findAll('.pin-keypad__dot.is-filled')).toHaveLength(0))

    await enterPin(wrapper, '1234')
    await vi.waitFor(() => expect(router.currentRoute.value.name).toBe(ROUTE_NAMES.all))
    expect(isGuestScreenLocked()).toBe(false)
    expect(wrapper.find('.app-dialog-stub').exists()).toBe(false)
  })

  it('sets the first guest PIN after confirming the account password', async () => {
    const { wrapper, router, store } = await setup()
    const confirm = vi.spyOn(useRoomStore(), 'confirmAdminPassword').mockResolvedValue()

    await wrapper.get('[aria-label="К расписанию"]').trigger('click')
    expect(wrapper.find('.pin-keypad').exists()).toBe(false)
    await wrapper.get('#guest-exit-credential').setValue('secret')
    await wrapper.get('form').trigger('submit')

    await vi.waitFor(() => expect(confirm).toHaveBeenCalledWith('secret'))
    await vi.waitFor(() => expect(wrapper.find('.pin-keypad').exists()).toBe(true))
    expect(isGuestScreenLocked()).toBe(true)
    await enterPin(wrapper, '1357')
    await enterPin(wrapper, '2468')
    expect(store.settings.guestPinHash).toBeNull()
    await enterPin(wrapper, '1357')
    await enterPin(wrapper, '1357')
    await vi.waitFor(() => expect(router.currentRoute.value.name).toBe(ROUTE_NAMES.all))
    expect(await verifyPin('1357', store.settings.guestPinHash ?? '')).toBe(true)
    expect(isGuestScreenLocked()).toBe(false)
  })
})
