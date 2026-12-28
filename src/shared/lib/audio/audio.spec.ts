import { afterEach, describe, expect, it, vi } from 'vitest'

import { playLoop, SOUND_GENERATORS, soundDuration, stopLoop } from './audio'

afterEach(() => {
  stopLoop()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('playLoop', () => {
  it('plays simultaneous reminders in turn and waits for the full birthday melody', () => {
    vi.useFakeTimers()
    const start = vi.fn()
    const frequencies = { setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() }
    const gain = { setValueAtTime: vi.fn(), linearRampToValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() }
    vi.stubGlobal('AudioContext', class {
      state = 'running'
      currentTime = 0
      destination = {}
      createGain() { return { gain, connect: vi.fn(), disconnect: vi.fn() } }
      createOscillator() { return { frequency: frequencies, connect: vi.fn(), start, stop: vi.fn() } }
    })

    playLoop(['tap', 'birthday'], 0.5)
    const ordinaryNotes = SOUND_GENERATORS.tap().length
    expect(start).toHaveBeenCalledTimes(ordinaryNotes)
    vi.advanceTimersByTime(3000)
    const withBirthday = start.mock.calls.length
    expect(withBirthday).toBeGreaterThan(ordinaryNotes)
    vi.advanceTimersByTime(Math.floor(soundDuration('birthday') * 1000))
    expect(start).toHaveBeenCalledTimes(withBirthday)
    vi.advanceTimersByTime(501)
    expect(start).toHaveBeenCalledTimes(withBirthday + ordinaryNotes)
    stopLoop()
    vi.advanceTimersByTime(10_000)
    expect(start).toHaveBeenCalledTimes(withBirthday + ordinaryNotes)
  })
})
