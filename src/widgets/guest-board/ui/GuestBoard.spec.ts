import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { alarmKey, STORAGE_KEY, useDeviceStore, useScheduleStore, useSyncStore } from '@/entities/schedule'
import { databaseKey, playLoop, playOnce, stopLoop } from '@/shared/lib'

import GuestBoard from './GuestBoard.vue'

vi.mock('@/features/sync-settings', () => ({ SyncBadge: { template: '<span />' } }))
vi.mock('@/shared/lib', async (importOriginal) => ({
  ...await importOriginal<Record<string, unknown>>(),
  playLoop: vi.fn(),
  playOnce: vi.fn(),
  stopLoop: vi.fn(),
}))

afterEach(() => {
  vi.restoreAllMocks()
  vi.clearAllMocks()
  vi.useRealTimers()
  localStorage.clear()
})

describe('GuestBoard', () => {
  it.each(['shatter', 'random'] as const)('credits the selected participant and plays their %s effect', async (mode) => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2026, 11, 28, 10, 5))
    const pinia = createPinia()
    setActivePinia(pinia)
    const store = useScheduleStore()
    const anna = store.addParticipant({ name: 'Аня', color: '#00897B' })
    const ivan = store.addParticipant({ name: 'Иван', color: '#3748BF' })
    const sync = useSyncStore()
    await store.updateOwnProfile(ivan.id, { dismissEffect: mode })
    for (const p of [anna, ivan]) await sync.ack(alarmKey(p.id, '2026-12-27'), 'guest',
      { participantKey: databaseKey(p.id), date: '2026-12-27', eventKey: p.id })
    const shared = store.addEvent({ date: '2026-12-28', start: '10:00', title: 'Вокал', category: 'activity', participantIds: [anna.id, ivan.id] })
    const ordinary = store.addEvent({ date: '2026-12-28', start: '09:30', title: 'Рисование', category: 'activity', participantIds: [ivan.id] })
    store.toggleCompletion(ordinary.id, '2026-12-28')
    const wrapper = mount(GuestBoard, { global: { plugins: [pinia], stubs: { CalendarThemeBanner: true } } })
    try {
      expect(wrapper.get('.guest-board__weekly summary').text()).toContain('Аня и Иван. Поздравляем!')
      await wrapper.get('button[aria-label="Иван"]').trigger('click')
      expect(wrapper.find('.guest-column__mark').exists()).toBe(false)
      await wrapper.get('.guest-card.is-ringing').trigger('click')
      const expected = mode === 'random' ? sync.acks[alarmKey(shared.id, '2026-12-28')]?.effect : mode
      expect(expected).toBeTruthy()
      expect(wrapper.get('.guest-card.is-seen').attributes('data-effect')).toBe(expected)
      expect(playOnce).toHaveBeenCalledExactlyOnceWith(expected, store.settings.alarmVolume)
      expect(sync.acks[alarmKey(shared.id, '2026-12-28')]?.credit?.participantKey).toBe(databaseKey(ivan.id))
      expect(sync.acks[alarmKey(ordinary.id, '2026-12-28')]).toBeUndefined()
      await wrapper.get('button[aria-label="Аня"]').trigger('click')
      expect(wrapper.find('.guest-card.is-ringing').exists()).toBe(false)
      expect(store.completionFor(shared.id, '2026-12-28')).toBeUndefined()
    } finally { wrapper.unmount() }
  })

  it.each(['Выключить', 'Выключить все'])('starts the next reminder after the admin clicks %s', async (label) => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2026, 11, 28, 10, 0, 59))
    const pinia = createPinia()
    setActivePinia(pinia)
    const store = useScheduleStore()
    const person = store.addParticipant({ name: 'Аня', color: '#00897B' })
    const event = { participantIds: [person.id], date: '2026-12-28', category: 'activity' as const, remindBefore: 0 }
    store.addEvent({ ...event, start: '10:00', title: 'Первая' })
    if (label === 'Выключить все') store.addEvent({ ...event, start: '10:00', title: 'Вторая' })
    store.addEvent({ ...event, start: '10:01', title: 'Следующая' })
    useDeviceStore().setRole('admin')
    const room = 'guest-board-remote-silence'
    const guestSync = useSyncStore(pinia)
    useDeviceStore(pinia).setHousehold(room)
    guestSync.start()
    const adminPinia = createPinia()
    useDeviceStore(adminPinia).setHousehold(room)
    const adminSync = useSyncStore(adminPinia)
    adminSync.start()
    const wrapper = mount(GuestBoard, { global: { plugins: [pinia], stubs: { CalendarThemeBanner: true } } })
    try {
      await vi.waitFor(() => expect(Object.keys(adminSync.ringing)).toHaveLength(label === 'Выключить все' ? 2 : 1))
      if (label === 'Выключить все') adminSync.silenceAll()
      else await adminSync.silence(Object.keys(adminSync.ringing)[0]!)
      await vi.waitFor(() => expect(wrapper.find('.guest-card.is-ringing').exists()).toBe(false))
      expect(stopLoop).toHaveBeenCalled()
      vi.mocked(playLoop).mockClear()
      await vi.advanceTimersByTimeAsync(1000)
      expect(wrapper.get('.guest-card.is-ringing').text()).toContain('Следующая')
      await vi.waitFor(() => expect(Object.values(adminSync.ringing).map((info) => info.title)).toEqual(['Следующая']))
      expect(playLoop).toHaveBeenCalledTimes(1)
    } finally {
      wrapper.unmount()
      guestSync.stop()
      adminSync.stop()
    }
  })

  it('only shows and plays the signed-in participant’s reminders on the room screen', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2026, 11, 28, 10, 5))
    const pinia = createPinia()
    setActivePinia(pinia)
    const store = useScheduleStore()
    const anna = store.addParticipant({ name: 'Аня', color: '#00897B' })
    const ivan = store.addParticipant({ name: 'Иван', color: '#3748BF' })
    store.updateParticipant(anna.id, { alarmSound: 'chime' })
    store.updateParticipant(ivan.id, { alarmSound: 'beep' })
    const event = { start: '10:00', end: '11:00', date: '2026-12-28', category: 'activity' } as const
    store.addEvent({ ...event, title: 'Для Ани', participantIds: [anna.id] })
    store.addEvent({ ...event, title: 'Для Ивана', participantIds: [ivan.id] })
    store.addEvent({ ...event, title: 'Общее занятие', participantIds: [ivan.id, anna.id] })
    localStorage.setItem(STORAGE_KEY, store.exportJson())
    useDeviceStore().useRoomSession({ role: 'participant', room: 'room-test', participantId: anna.id })

    const wrapper = mount(GuestBoard, { global: { plugins: [pinia], stubs: { CalendarThemeBanner: true } } })
    try {
      await wrapper.vm.$nextTick()
      expect(wrapper.find('.participant-bar').exists()).toBe(false)
      expect(wrapper.findAll('.guest-column__name').map((name) => name.text())).toEqual(['Аня'])
      expect(wrapper.text()).toContain('Для Ани')
      expect(wrapper.text()).toContain('Общее занятие')
      expect(wrapper.text()).not.toContain('Для Ивана')
      expect(wrapper.find('.guest-board__alarms').exists()).toBe(false)
      expect(playLoop).toHaveBeenLastCalledWith(['chime'], expect.any(Number))
      const card = wrapper.findAll('.guest-card.is-ringing').find((item) => item.text().includes('Для Ани'))!
      await card.trigger('click')
      expect(wrapper.findAll('.guest-card.is-ringing').some((item) => item.text().includes('Для Ани'))).toBe(false)
    } finally {
      wrapper.unmount()
    }
  })

  it.each(['admin', 'guest'] as const)('shows and plays reminders for the selected tab (%s)', async (role) => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2026, 11, 28, 10, 5))
    const pinia = createPinia()
    setActivePinia(pinia)
    const store = useScheduleStore()
    const anna = store.addParticipant({ name: 'Аня', color: '#00897B' })
    const ivan = store.addParticipant({ name: 'Иван', color: '#3748BF' })
    store.addParticipant({ name: 'Оля', color: '#C92A55' })
    store.updateParticipant(anna.id, { alarmSound: 'chime', birthDate: '2000-12-28' })
    store.updateParticipant(ivan.id, { alarmSound: 'beep' })
    const event = { start: '10:00', end: '11:00', date: '2026-12-28', category: 'activity' } as const
    store.addEvent({ ...event, title: 'Для Ивана', participantIds: [ivan.id] })
    store.addEvent({ ...event, title: 'Для Ани', participantIds: [anna.id] })
    store.addEvent({ ...event, title: 'Общее', participantIds: [ivan.id, anna.id] })
    localStorage.setItem(STORAGE_KEY, store.exportJson())
    useDeviceStore().setRole(role)

    const wrapper = mount(GuestBoard, { global: { plugins: [pinia], stubs: { CalendarThemeBanner: true } } })
    try {
      expect(playLoop).toHaveBeenLastCalledWith(['beep', 'birthday'], expect.any(Number))
      await wrapper.get('button[aria-label="Аня"]').trigger('click')
      expect(playLoop).toHaveBeenLastCalledWith(['birthday'], expect.any(Number))
      expect(wrapper.text()).toContain('Для Ани')
      expect(wrapper.text()).toContain('Общее')
      expect(wrapper.text()).not.toContain('Для Ивана')
      expect(wrapper.find('.guest-board__alarms').exists()).toBe(false)
      await wrapper.get('button[aria-label="Иван"]').trigger('click')
      expect(playLoop).toHaveBeenLastCalledWith(['beep'], expect.any(Number))
      await wrapper.get('button[aria-label="Оля"]').trigger('click')
      expect(stopLoop).toHaveBeenCalledTimes(1)
      await wrapper.get('.participant-bar__pill:first-child').trigger('click')
      expect(playLoop).toHaveBeenLastCalledWith(['beep', 'birthday'], expect.any(Number))
      expect(wrapper.text()).toContain('Для Ани')
      expect(wrapper.text()).toContain('Для Ивана')
    } finally {
      wrapper.unmount()
    }
  })

  it('stops alarm playback while the device is muted and resumes when unmuted', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2026, 11, 28, 10, 5))
    const pinia = createPinia()
    setActivePinia(pinia)
    const store = useScheduleStore()
    const anna = store.addParticipant({ name: 'Аня', color: '#00897B' })
    store.updateParticipant(anna.id, { alarmSound: 'chime' })
    const event = { start: '10:00', end: '11:00', date: '2026-12-28', category: 'activity' } as const
    store.addEvent({ ...event, title: 'Для Ани', participantIds: [anna.id] })
    localStorage.setItem(STORAGE_KEY, store.exportJson())
    const device = useDeviceStore()
    device.setRole('guest')

    const wrapper = mount(GuestBoard, { global: { plugins: [pinia], stubs: { CalendarThemeBanner: true } } })
    try {
      expect(playLoop).toHaveBeenLastCalledWith(['chime'], expect.any(Number))
      device.toggleMuted()
      await wrapper.vm.$nextTick()
      expect(stopLoop).toHaveBeenCalledTimes(1)
      expect(wrapper.text()).toContain('Для Ани')
      expect(wrapper.findAll('.guest-card.is-ringing')).toHaveLength(1)
      expect(wrapper.text()).toContain('Нажмите, чтобы отключить')
      device.toggleMuted()
      await wrapper.vm.$nextTick()
      expect(playLoop).toHaveBeenLastCalledWith(['chime'], expect.any(Number))
    } finally {
      wrapper.unmount()
    }
  })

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
