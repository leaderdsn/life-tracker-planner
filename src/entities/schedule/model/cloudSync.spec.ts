import { createPinia, disposePinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'

import { createEmptySnapshot, PUSH_DELAY_MS, STORAGE_KEY } from '../config'

import { useDeviceStore } from './deviceStore'
import { useScheduleStore } from './scheduleStore'
import { useSyncStore } from './syncStore'

import type { ParticipantProfile, SharedSchedule, SyncedCompletion } from './types'

const wire = vi.hoisted(() => ({
  schedule: vi.fn<(value: SharedSchedule | null) => void>(),
  marks: vi.fn<(value: Record<string, SyncedCompletion>) => void>(),
  push: vi.fn(),
  mark: vi.fn(),
  profileWrite: vi.fn(),
  profiles: vi.fn<(value: Record<string, ParticipantProfile>) => void>(),
}))

vi.mock('@/shared/config', async (original) => {
  const config = await original<{ env: Record<string, unknown> }>()
  return { ...config, env: { ...config.env, firebase: {} } }
})

vi.mock('../lib', async (original) => ({
  ...(await original<Record<string, unknown>>()),
  createTransport: () => ({
    connect: async () => {},
    disconnect: () => {},
    onSchedule: (callback: (value: SharedSchedule | null) => void) => { wire.schedule.mockImplementation(callback); return () => {} },
    onCompletions: (callback: (value: Record<string, SyncedCompletion>) => void) => { wire.marks.mockImplementation(callback); return () => {} },
    onStatus: () => () => {},
    onRinging: () => () => {},
    onAcks: () => () => {},
    onProfiles: (callback: (value: Record<string, ParticipantProfile>) => void) => { wire.profiles.mockImplementation(callback); return () => {} },
    pushProfile: wire.profileWrite,
    pushSchedule: wire.push,
    setCompletion: wire.mark,
  }),
}))

const snapshot = () => ({
  ...createEmptySnapshot(),
  participants: [{ id: 'one', name: 'Участник', color: '#ffffff', order: 0 }],
})

let pinia: ReturnType<typeof createPinia>

beforeEach(() => {
  localStorage.clear()
  vi.useFakeTimers()
  wire.push.mockReset().mockResolvedValue(undefined)
  wire.mark.mockReset().mockResolvedValue(undefined)
  pinia = createPinia()
  setActivePinia(pinia)
})

afterEach(() => {
  useSyncStore().stop()
  disposePinia(pinia)
  vi.useRealTimers()
})

describe('cloud room data', () => {
  it('updates just the effect and retains it across schedule refreshes', async () => {
    useDeviceStore().useRoomSession({ role: 'participant', room: 'room-one', participantId: 'one' })
    const store = useScheduleStore()
    wire.schedule(snapshot())
    wire.profiles({ one: { alarmSound: 'bell' } })
    await nextTick()
    wire.profileWrite.mockImplementationOnce(() => {
      wire.profiles({ one: { alarmSound: 'bell', dismissEffect: 'shatter' } })
    })
    expect(await store.updateOwnProfile('one', { dismissEffect: 'shatter' })).toBe(true)
    expect(wire.profileWrite).toHaveBeenLastCalledWith('one', { dismissEffect: 'shatter', alarmSound: 'bell' }, { dismissEffect: 'shatter' })
    wire.schedule(snapshot())
    await nextTick()
    expect(store.ownParticipant?.dismissEffect).toBe('shatter')
    wire.profileWrite.mockRejectedValueOnce(Object.assign(new Error('Permission denied'), { code: 'PERMISSION_DENIED' }))
    expect(await store.updateOwnProfile('one', { dismissEffect: 'deflate' })).toContain('PERMISSION_DENIED')
    expect(store.ownParticipant?.dismissEffect).toBe('shatter')
  })

  it('does not seed a new room with old browser data or echo another admin’s updates', async () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot()))
    useDeviceStore().useRoomSession({ role: 'admin', room: 'room-one' })
    const store = useScheduleStore()
    const sync = useSyncStore()
    expect(store.participants).toEqual([])
    wire.schedule(null)
    await vi.advanceTimersByTimeAsync(PUSH_DELAY_MS + 1)
    expect(wire.push).not.toHaveBeenCalled()

    wire.schedule(snapshot())
    await nextTick()
    expect(store.participantById('one')?.name).toBe('Участник')
    wire.schedule({ ...snapshot(), participants: [{ id: 'one', name: 'Новое имя', color: '#ffffff', order: 0 }] })
    await vi.advanceTimersByTimeAsync(PUSH_DELAY_MS + 1)
    expect(store.participantById('one')?.name).toBe('Новое имя')
    expect(wire.push).not.toHaveBeenCalled()

    store.updateParticipant('one', { name: 'Правка администратора' })
    await vi.advanceTimersByTimeAsync(PUSH_DELAY_MS + 1)
    expect(wire.push).toHaveBeenCalledTimes(1)
    expect(wire.push.mock.calls[0]?.[0].participants[0].name).toBe('Правка администратора')
    sync.stop()
    await nextTick()
    expect(store.participants).toEqual([])
  })

  it('mirrors participant marks between devices, including clearing a mark', async () => {
    useDeviceStore().useRoomSession({ role: 'participant', room: 'room-one', participantId: 'one' })
    const store = useScheduleStore()
    const mark = { by: 'participant', at: 1, status: 'done' } as const
    wire.marks({ 'task|2026-03-07': mark })
    await nextTick()
    expect(store.completionFor('task', '2026-03-07')?.status).toBe('done')
    wire.marks({})
    await nextTick()
    expect(store.completions).toEqual([])
    expect(wire.mark).not.toHaveBeenCalled()
  })
})
