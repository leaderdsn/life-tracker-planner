import { mount } from '@vue/test-utils'
import { afterEach, expect, it, vi } from 'vitest'

import GuestPlayback from './GuestPlayback.vue'
import type { Program } from './program'


afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

it.each([3, 5, 10] as const)('speaks each of %i seconds and starts playback once at midnight', async (seconds) => {
  vi.useFakeTimers()
  const at = new Date(2027, 0, 1).getTime()
  vi.setSystemTime(at - 11000)
  const play = vi.fn().mockResolvedValue(undefined)
  const narration = vi.fn().mockResolvedValue(undefined)
  const players: MockAudio[] = []
  class MockAudio {
    currentTime = 0
    onplaying?: () => void
    onended?: () => void
    constructor(readonly src: string) { players.push(this) }
    play() {
      this.onplaying?.()
      return this.src === 'test.mp3' ? play() : narration(this.currentTime)
    }
    pause() {}
    load() {}
    removeAttribute() {}
  }
  vi.stubGlobal('Audio', MockAudio)
  const speak = vi.fn()
  const natural = { name: 'Русский (Natural)', lang: 'ru-RU' }
  const getVoices = vi.fn().mockReturnValueOnce([]).mockReturnValue([
    { name: 'English (Natural)', lang: 'en-US' },
    { name: 'Русский', lang: 'ru-RU', default: true },
    natural,
  ])
  vi.stubGlobal('speechSynthesis', { speak, cancel: vi.fn(), getVoices })
  vi.stubGlobal('SpeechSynthesisUtterance', class {})
  const program: Program = { at, seconds, name: 'test.mp3', audio: 'test.mp3', fireworks: seconds !== 5 }
  const wrapper = mount(GuestPlayback, { props: { program, preview: seconds === 3, previewNewYear: true, sound: true, volume: 0.8 }, global: { stubs: { Button: true } } })
  expect(wrapper.text()).toBe('')
  await vi.advanceTimersByTimeAsync((11 - seconds) * 1000)
  for (let n = seconds; n > 0; n--) {
    expect(wrapper.text()).toBe(String(n))
    expect(play).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1000)
  }
  expect(narration).toHaveBeenCalledExactlyOnceWith(10 - seconds)
  expect(speak).not.toHaveBeenCalled()
  expect(wrapper.find('.guest-fireworks').exists()).toBe(seconds !== 5)
  expect(play).toHaveBeenCalledOnce()
  expect(wrapper.text()).toContain('С Новым годом!')
  await vi.advanceTimersByTimeAsync(5000)
  expect(wrapper.text()).not.toContain(program.name)
  players.find((player) => player.src === 'test.mp3')?.onended?.()
  await vi.advanceTimersByTimeAsync(10000)
  expect(play).toHaveBeenCalledOnce()
  expect(wrapper.find('.guest-fireworks').exists()).toBe(false)
  wrapper.unmount()
})
