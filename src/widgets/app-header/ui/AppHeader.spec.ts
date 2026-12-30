import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { useRoomStore } from '@/entities/room'
import { DEVICE_STORAGE_KEY, useDeviceStore, useScheduleStore } from '@/entities/schedule'
import { databaseKey } from '@/shared/lib'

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

describe('AppHeader administrator avatar', () => {
  beforeEach(() => localStorage.clear())

  it('keeps the role label without a badge for an unlinked administrator', () => {
    const wrapper = mountHeader('admin')
    expect(wrapper.find('.app-header__identity svg').exists()).toBe(false)
    expect(wrapper.find('.app-header__avatar-badge').exists()).toBe(false)
    expect(wrapper.get('.app-header__identity-role').text()).toBe('Администратор')
  })

  it('shows the owner crown and the assigned shield together, and removes the shield when revoked', async () => {
    let updateBadges: (badges: Map<string, 'admin' | 'coadmin'>) => void = () => {}
    let ownerKey = ''
    const unsubscribe = vi.fn()
    const wrapper = mountHeader('admin', (store) => {
      const owner = store.addParticipant({ name: 'Я', color: '#bde0fe' })
      const coadmin = store.addParticipant({ name: 'Анжелика', color: '#ffd69b' })
      store.addParticipant({ name: 'Другой участник', color: '#f6ace2' })
      ownerKey = databaseKey(owner.id)
      const rooms = useRoomStore()
      vi.spyOn(rooms, 'watchRestrictedThemes').mockReturnValue(() => {})
      vi.spyOn(rooms, 'watchAdministratorBadges').mockImplementation((callback) => {
        updateBadges = callback
        callback(new Map([[ownerKey, 'admin'], [databaseKey(coadmin.id), 'coadmin']]))
        return unsubscribe
      })
      rooms.session = { role: 'admin', room: 'test-room', owner: true, email: 'owner@example.test', emailVerified: true }
    })
    const badge = wrapper.get('.app-header__tab-avatar .app-header__avatar-badge--admin')
    expect(badge.element.closest('.app-header__tab')?.querySelector('.app-header__tab-name')?.textContent).toBe('Я')
    const shield = wrapper.get('.app-header__tab-avatar .app-header__avatar-badge--coadmin')
    expect(shield.element.closest('.app-header__tab')?.querySelector('.app-header__tab-name')?.textContent).toBe('Анжелика')
    expect(wrapper.findAll('.app-header__avatar-badge')).toHaveLength(2)
    expect(wrapper.find('.app-header__identity svg').exists()).toBe(false)
    updateBadges(new Map([[ownerKey, 'admin']]))
    await wrapper.vm.$nextTick()
    expect(wrapper.find('.app-header__avatar-badge--coadmin').exists()).toBe(false)
    expect(wrapper.find('.app-header__avatar-badge--admin').exists()).toBe(true)
    wrapper.unmount()
    expect(unsubscribe).toHaveBeenCalledOnce()
  })

  it('shows the co-administrator shield on the participant avatar', () => {
    const wrapper = mountHeader('admin', (store) => {
      const participant = store.addParticipant({ name: 'Саша', color: '#f6ace2' })
      const rooms = useRoomStore()
      vi.spyOn(rooms, 'watchRestrictedThemes').mockReturnValue(() => {})
      rooms.session = { role: 'admin', room: 'test-room', owner: false, email: 'co@example.test', emailVerified: true,
        participantKey: databaseKey(participant.id) }
    })
    expect(wrapper.find('.app-header__tab-avatar .app-header__avatar-badge--coadmin').exists()).toBe(true)
    expect(wrapper.find('.app-header__identity svg').exists()).toBe(false)
    expect(wrapper.get('.app-header__identity-role').text()).toBe('Соадминистратор')
  })

  it('does not add an administrator avatar for participants', () => {
    const wrapper = mountHeader('participant')
    expect(wrapper.find('.app-header__avatar-badge').exists()).toBe(false)
    expect(wrapper.get('.app-header__identity-role').text()).toBe('Участник')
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

describe('AppHeader participant permissions', () => {
  beforeEach(() => localStorage.clear())

  it('updates granted permissions on the matching tab and removes revoked icons', async () => {
    let updateEditors: (keys: ReadonlySet<string>) => void = () => {}
    let updateManagement: (entries: ReadonlyMap<string, 'own' | 'own-and-leave'>) => void = () => {}
    let key = ''
    const unsubscribe = vi.fn()
    const wrapper = mountHeader('admin', (store) => {
      key = databaseKey(store.addParticipant({ name: 'Миша', color: '#bde0fe' }).id)
      store.addParticipant({ name: 'Аня', color: '#f6ace2' })
      const rooms = useRoomStore()
      vi.spyOn(rooms, 'watchRestrictedThemes').mockReturnValue(() => {})
      vi.spyOn(rooms, 'watchAdministratorBadges').mockReturnValue(() => {})
      vi.spyOn(rooms, 'watchParticipantAccess').mockImplementation((editors, management) => {
        updateEditors = editors
        updateManagement = management
        return unsubscribe
      })
      rooms.session = { role: 'admin', room: 'test-room', owner: true, email: 'owner@example.test', emailVerified: true }
    })
    updateEditors(new Set([key]))
    updateManagement(new Map([[key, 'own-and-leave']]))
    await wrapper.vm.$nextTick()
    const badges = wrapper.findAll('.app-header__permissions [role="img"]')
    expect(badges.map((badge) => badge.attributes('aria-label'))).toEqual([
      'Может редактировать назначенные занятия',
      'Может создавать и удалять свои занятия',
      'Может исключать себя из общих занятий',
    ])
    expect(badges.every((badge) => badge.element.closest('.app-header__tab')?.querySelector('.app-header__tab-name')?.textContent === 'Миша')).toBe(true)
    updateEditors(new Set())
    updateManagement(new Map([[key, 'own']]))
    await wrapper.vm.$nextTick()
    expect(wrapper.findAll('.app-header__permissions [role="img"]').map((badge) => badge.attributes('aria-label')))
      .toEqual(['Может создавать и удалять свои занятия'])
    wrapper.unmount()
    expect(unsubscribe).toHaveBeenCalledOnce()
  })
})
