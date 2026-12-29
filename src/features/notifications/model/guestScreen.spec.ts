import { afterEach, expect, it, vi } from 'vitest'

import { registerGuestScreen } from '@/shared/config'

import { showNotification } from './notify'

afterEach(() => vi.unstubAllGlobals())

it('suppresses browser notifications until the last guest screen closes', async () => {
  const notification = vi.fn()
  vi.stubGlobal('Notification', Object.assign(notification, { permission: 'granted' }))
  let guestLock = ''
  let otherTabOpen = true
  const request = vi.fn(async (name: string, _options: LockOptions, hold: () => Promise<void>) => {
    guestLock = name
    await hold()
  })
  const query = vi.fn(() => Promise.resolve({ held: otherTabOpen ? [{ name: guestLock }] : [] }))
  vi.stubGlobal('navigator', { locks: { request, query } })

  const leave = registerGuestScreen()
  try {
    showNotification('local')
    expect(notification).not.toHaveBeenCalled()
  } finally { leave() }
  showNotification('other tab')
  await Promise.resolve()
  await Promise.resolve()
  expect(query).toHaveBeenCalled()
  expect(notification).not.toHaveBeenCalled()
  otherTabOpen = false
  showNotification('after exit')
  await vi.waitFor(() => expect(notification).toHaveBeenCalledOnce())
  expect(notification).toHaveBeenCalledWith('Расписание', expect.objectContaining({ body: 'after exit' }))
})
