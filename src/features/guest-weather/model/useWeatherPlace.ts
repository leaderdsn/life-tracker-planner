import { defineStore } from 'pinia'
import { ref } from 'vue'

import { isWeatherPlace } from './weather'
import type { WeatherPlace } from './weather'

const STORAGE_KEY = 'life-tracker:guest-weather'

export const MAX_WEATHER_PLACES = 2

function readPlaces(): WeatherPlace[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null')
    if (isWeatherPlace(parsed)) return [parsed]
    if (!Array.isArray(parsed)) return []
    const places: WeatherPlace[] = []
    for (const item of parsed) {
      if (!isWeatherPlace(item) || places.some((place) => place.id === item.id)) continue
      places.push(item)
      if (places.length === MAX_WEATHER_PLACES) break
    }
    return places
  } catch { return [] }
}

function savePlaces(places: WeatherPlace[]) {
  try {
    if (places.length) localStorage.setItem(STORAGE_KEY, JSON.stringify(places))
    else localStorage.removeItem(STORAGE_KEY)
  } catch { /* Keep the choice for this session. */ }
}

export const useWeatherPlace = defineStore('guest-weather', () => {
  const places = ref<WeatherPlace[]>(readPlaces())

  function addPlace(value: WeatherPlace) {
    if (places.value.length >= MAX_WEATHER_PLACES || places.value.some((place) => place.id === value.id)) return false
    places.value = [...places.value, value]
    savePlaces(places.value)
    return true
  }

  function removePlace(id: number) {
    places.value = places.value.filter((place) => place.id !== id)
    savePlaces(places.value)
  }

  function clearPlaces() {
    places.value = []
    savePlaces(places.value)
  }

  return { places, addPlace, removePlace, clearPlaces }
})
