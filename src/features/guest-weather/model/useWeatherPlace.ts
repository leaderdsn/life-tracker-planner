import { defineStore } from 'pinia'
import { ref } from 'vue'

import { isWeatherPlace } from './weather'
import type { WeatherPlace } from './weather'

const STORAGE_KEY = 'life-tracker:guest-weather'

function readPlace(): WeatherPlace | null {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null')
    return isWeatherPlace(parsed) ? parsed : null
  } catch { return null }
}

export const useWeatherPlace = defineStore('guest-weather', () => {
  const place = ref<WeatherPlace | null>(readPlace())

  function setPlace(value: WeatherPlace | null) {
    place.value = value
    try {
      if (value) localStorage.setItem(STORAGE_KEY, JSON.stringify(value))
      else localStorage.removeItem(STORAGE_KEY)
    } catch { /* Keep the choice for this session. */ }
  }

  return { place, setPlace }
})
