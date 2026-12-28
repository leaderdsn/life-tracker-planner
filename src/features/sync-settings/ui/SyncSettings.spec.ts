import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'

import { useScheduleStore, verifyPin } from '@/entities/schedule'
import { ROUTE_NAMES } from '@/shared/config'

import SyncSettings from './SyncSettings.vue'

async function mountSettings() {
  localStorage.clear()
  const pinia = createPinia()
  setActivePinia(pinia)
  const stub = { template: '<div />' }
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/', name: ROUTE_NAMES.all, component: stub }],
  })
  await router.push('/')
  const wrapper = mount(SyncSettings, {
    global: {
      plugins: [pinia, router],
      stubs: { SyncBadge: true, Select: true },
    },
  })
  return { wrapper, store: useScheduleStore() }
}

const guestPinBlock = (wrapper: Awaited<ReturnType<typeof mountSettings>>['wrapper']) =>
  wrapper.get('.sync-settings__pin--guest')

function findButton(
  wrapper: Awaited<ReturnType<typeof mountSettings>>['wrapper'],
  label: string,
) {
  const button = guestPinBlock(wrapper).findAll('button').find((item) => item.text() === label)
  if (!button) throw new Error(`Кнопка не найдена: ${label}`)
  return button
}

async function fillGuestPin(
  wrapper: Awaited<ReturnType<typeof mountSettings>>['wrapper'],
  pin: string,
  repeat: string,
) {
  await guestPinBlock(wrapper).get('input[aria-label="Новый PIN гостевого экрана"]').setValue(pin)
  await guestPinBlock(wrapper).get('input[aria-label="Повторите PIN гостевого экрана"]').setValue(repeat)
  await guestPinBlock(wrapper).get('form').trigger('submit')
}

beforeEach(() => {
  setActivePinia(createPinia())
})

describe('SyncSettings guest PIN', () => {
  it('sets, hashes and removes the guest PIN', async () => {
    const { wrapper, store } = await mountSettings()
    expect(guestPinBlock(wrapper).text()).toContain('отключается без подтверждения')

    await findButton(wrapper, 'Задать PIN').trigger('click')
    await fillGuestPin(wrapper, '1234', '1234')
    await vi.waitFor(() => expect(store.settings.guestPinHash).toBeTruthy())
    expect(await verifyPin('1234', store.settings.guestPinHash ?? '')).toBe(true)
    expect(store.settings.guestPinHash).not.toContain('1234')
    expect(guestPinBlock(wrapper).text()).toContain('PIN сохранён')
    expect(findButton(wrapper, 'Изменить PIN')).toBeTruthy()

    await findButton(wrapper, 'Убрать').trigger('click')
    expect(store.settings.guestPinHash).toBeNull()
    expect(findButton(wrapper, 'Задать PIN')).toBeTruthy()
  })

  it('validates the PIN format and confirmation', async () => {
    const { wrapper, store } = await mountSettings()
    await findButton(wrapper, 'Задать PIN').trigger('click')

    await fillGuestPin(wrapper, '12', '12')
    expect(guestPinBlock(wrapper).get('[role="alert"]').text()).toBe('PIN состоит из 4–6 цифр')
    expect(store.settings.guestPinHash).toBeNull()

    await fillGuestPin(wrapper, '1234', '1235')
    expect(guestPinBlock(wrapper).get('[role="alert"]').text()).toBe('PIN в двух полях не совпадает')
    expect(store.settings.guestPinHash).toBeNull()
  })
})
