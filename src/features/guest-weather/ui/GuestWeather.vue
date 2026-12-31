<script setup lang="ts">
import { ref, watch } from 'vue'

import { useWeatherPlace } from '../model/useWeatherPlace'
import { loadCurrentWeather, weatherAppearance } from '../model/weather'
import type { CurrentWeather, WeatherPlace } from '../model/weather'

const UPDATE_INTERVAL = 15 * 60_000

type Reading = { place: WeatherPlace; weather: CurrentWeather | null; failed: boolean }

const settings = useWeatherPlace()
const readings = ref<Reading[]>([])
const temperature = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 0, signDisplay: 'exceptZero' })
const precipitation = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 })
const condition = (weather: CurrentWeather) => weatherAppearance(weather.code, weather.isDay)

watch(() => settings.places, (places, _, cleanUp) => {
  const known = new Map(readings.value.map((reading) => [reading.place.id, reading]))
  readings.value = places.map((place) => {
    const reading = known.get(place.id)
    return reading ? { ...reading, failed: false } : { place, weather: null, failed: false }
  })
  if (!places.length) return
  let active = true
  let controller: AbortController | undefined
  let lastAttempt = -Infinity

  async function refresh() {
    if (controller || document.hidden || Date.now() - lastAttempt < UPDATE_INTERVAL) return
    const request = new AbortController()
    controller = request
    lastAttempt = Date.now()
    const timeout = setTimeout(() => request.abort(), 10_000)
    try {
      const results = await Promise.allSettled(places.map((place) => loadCurrentWeather(place, request.signal)))
      if (!active) return
      readings.value = places.map((place, index) => {
        const result = results[index]
        const previous = readings.value.find((reading) => reading.place.id === place.id)
        return result?.status === 'fulfilled'
          ? { place, weather: result.value, failed: false }
          : { place, weather: previous?.weather ?? null, failed: true }
      })
    } finally {
      clearTimeout(timeout)
      controller = undefined
    }
  }

  const refreshIfDue = () => { void refresh() }
  refreshIfDue()
  const timer = setInterval(refreshIfDue, UPDATE_INTERVAL)
  document.addEventListener('visibilitychange', refreshIfDue)
  cleanUp(() => {
    active = false
    controller?.abort()
    clearInterval(timer)
    document.removeEventListener('visibilitychange', refreshIfDue)
  })
}, { immediate: true })
</script>

<template>
  <section v-if="readings.length" class="guest-weather" aria-label="Текущая погода">
    <div v-for="reading in readings" :key="reading.place.id" class="guest-weather__place">
      <div v-if="reading.weather" class="guest-weather__reading">
        <a
          class="guest-weather__source"
          href="https://open-meteo.com/"
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Источник данных о погоде: Open‑Meteo"
        >
          <i class="pi" :class="condition(reading.weather).icon" aria-hidden="true" />
          <span class="guest-weather__source-label" aria-hidden="true">Источник: Open‑Meteo</span>
        </a>
        <strong>{{ temperature.format(reading.weather.temperature) }} °C</strong>
        <span>{{ condition(reading.weather).label }}</span>
      </div>
      <div class="guest-weather__details">
        <span class="guest-weather__location"><i class="pi pi-map-marker" aria-hidden="true" /> {{ reading.place.name }}</span>
        <span v-if="reading.weather && reading.weather.precipitation > 0">Осадки: {{ precipitation.format(reading.weather.precipitation) }} мм</span>
        <span v-if="reading.failed">{{ reading.weather ? 'Последние доступные данные' : 'Погода недоступна' }}</span>
        <span v-else-if="!reading.weather">Загружаем погоду…</span>
      </div>
    </div>
  </section>
</template>

<style lang="sass" scoped>
.guest-weather
  align-self: center
  display: flex
  flex-wrap: wrap
  gap: .45em
  max-width: 100%
  min-width: 0
  color: var(--app-ink)
  font-size: .76em
  overflow-wrap: anywhere

  &__place
    display: grid
    gap: .15em
    min-width: 0
    padding: .45em .7em
    border-radius: .8em
    +ds.theme-surface
    color: inherit

  &__reading, &__details
    display: flex
    flex-wrap: wrap
    align-items: baseline
    gap: .15em .55em

  &__reading strong
    font-size: 1.65em
    font-variant-numeric: tabular-nums

  &__details
    color: var(--app-ink-muted)

  &__source
    position: relative
    color: inherit
    text-decoration: none

    &:hover .guest-weather__source-label,
    &:focus-visible .guest-weather__source-label
      visibility: visible

  &__source-label
    position: absolute
    z-index: 1
    inset-block-start: calc(100% + .35rem)
    inset-inline-start: 0
    padding: .2rem .45rem
    border-radius: .35rem
    background: var(--app-surface-raised)
    color: var(--app-ink)
    font-size: .75rem
    white-space: nowrap
    visibility: hidden
    pointer-events: none

  &__location
    font-weight: 650

  .transparent-panels &
    color: var(--app-on-board)

    &__place
      border-color: rgb(255 255 255 / 28%)
      background: var(--board-panel-item)

    &__details
      color: rgb(255 255 255 / 86%)
</style>
