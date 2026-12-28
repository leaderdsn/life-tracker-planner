import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { useWeatherPlace } from '../model/useWeatherPlace'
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
      await settings.get('.weather-settings__results li button').trigger('click')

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

  it('allows adding up to two places and shows both on the guest display', async () => {
    vi.spyOn(document, 'hidden', 'get').mockReturnValue(false)
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({ ok: true, json: () => ({ results: [
        { id: 1, name: 'Казань', admin1: 'Татарстан', country: 'Россия', latitude: 55.8, longitude: 49.1 },
      ] }) })
      .mockResolvedValueOnce({ ok: true, json: () => ({ results: [
        { id: 2, name: 'Москва', admin1: 'Москва', country: 'Россия', latitude: 55.75, longitude: 37.62 },
      ] }) })
      .mockResolvedValueOnce({ ok: true, json: () => ({ current: { temperature_2m: -4, precipitation: 0.6, weather_code: 73, is_day: 1 } }) })
      .mockResolvedValueOnce({ ok: true, json: () => ({ current: { temperature_2m: -7, precipitation: 0, weather_code: 0, is_day: 1 } }) })
    vi.stubGlobal('fetch', fetchMock)
    const settings = mount(WeatherSettings, { global: { plugins: [createPinia()] } })
    try {
      await settings.get('input').setValue('Казань')
      await settings.get('form').trigger('submit')
      await flushPromises()
      await settings.get('.weather-settings__results li button').trigger('click')

      await settings.get('input').setValue('Москва')
      await settings.get('form').trigger('submit')
      await flushPromises()
      await settings.get('.weather-settings__results li button').trigger('click')

      expect(settings.findAll('.weather-settings__places li')).toHaveLength(2)
      expect(settings.find('form').exists()).toBe(false)
      expect(settings.text()).toContain('Москва')

      const board = mount(GuestWeather, { global: { plugins: [createPinia()] } })
      try {
        await flushPromises()
        expect(board.findAll('.guest-weather__place')).toHaveLength(2)
        expect(board.findAll('.guest-weather__location').map((node) => node.text())).toEqual(['Казань', 'Москва'])
        expect(board.text()).toContain('-4 °C')
        expect(board.text()).toContain('-7 °C')
        expect(fetchMock.mock.calls[2]?.[0].searchParams.get('latitude')).toBe('55.8')
        expect(fetchMock.mock.calls[3]?.[0].searchParams.get('latitude')).toBe('55.75')
      } finally {
        board.unmount()
      }

      await settings.get('.weather-settings__places li button').trigger('click')
      expect(settings.findAll('.weather-settings__places li')).toHaveLength(1)
      expect(settings.findAll('.weather-settings__places li')[0]?.text()).toContain('Москва')
      expect(settings.find('form').exists()).toBe(true)
    } finally {
      settings.unmount()
    }
  })

  it('migrates a single saved place and keeps at most two', () => {
    localStorage.setItem('life-tracker:guest-weather', JSON.stringify({
      id: 1, name: 'Казань', region: 'Татарстан', country: 'Россия', latitude: 55.8, longitude: 49.1,
    }))
    setActivePinia(createPinia())
    const store = useWeatherPlace()

    expect(store.places.map((place) => place.name)).toEqual(['Казань'])
    expect(store.addPlace({ id: 2, name: 'Москва', region: '', country: 'Россия', latitude: 55.75, longitude: 37.62 })).toBe(true)
    expect(store.addPlace({ id: 3, name: 'Сочи', region: '', country: 'Россия', latitude: 43.6, longitude: 39.7 })).toBe(false)
    expect(store.addPlace({ id: 2, name: 'Москва', region: '', country: 'Россия', latitude: 55.75, longitude: 37.62 })).toBe(false)
    expect(store.places.map((place) => place.name)).toEqual(['Казань', 'Москва'])
    expect(JSON.parse(localStorage.getItem('life-tracker:guest-weather') ?? '[]')).toHaveLength(2)
  })
})
