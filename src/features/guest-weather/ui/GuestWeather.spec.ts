import { flushPromises, mount } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { afterEach, describe, expect, it, vi } from 'vitest'

import GuestWeather from './GuestWeather.vue'
import WeatherSettings from './WeatherSettings.vue'

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  localStorage.clear()
})

describe('guest weather', () => {
  it('shows only the chosen city name alongside its current conditions on the guest display', async () => {
    vi.spyOn(document, 'hidden', 'get').mockReturnValue(false)
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({ ok: true, json: () => ({ results: [
        { id: 1, name: 'Казань', admin1: 'Татарстан', country: 'Россия', latitude: 55.8, longitude: 49.1 },
      ] }) })
      .mockResolvedValueOnce({ ok: true, json: () => ({ current: { temperature_2m: -4, precipitation: 0.6, weather_code: 73, is_day: 1 } }) })
    vi.stubGlobal('fetch', fetchMock)
    const settings = mount(WeatherSettings, { global: { plugins: [createPinia()] } })
    try {
      await settings.get('input').setValue('Казань')
      await settings.get('form').trigger('submit')
      await flushPromises()
      await settings.get('li button').trigger('click')

      const board = mount(GuestWeather, { global: { plugins: [createPinia()] } })
      try {
        await flushPromises()
        expect(board.get('.guest-weather__location').text()).toBe('Казань')
        expect(board.text()).toContain('-4 °C')
        expect(board.text()).toContain('Снег')
        expect(board.text()).toContain('Осадки: 0,6 мм')
        expect(fetchMock.mock.calls[1]?.[0].searchParams.get('latitude')).toBe('55.8')
      } finally {
        board.unmount()
      }
    } finally {
      settings.unmount()
    }
  })
})
