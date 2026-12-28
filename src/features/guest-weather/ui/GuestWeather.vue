<script setup lang="ts">
import { computed, ref, watch } from 'vue'

import { useWeatherPlace } from '../model/useWeatherPlace'
import { loadCurrentWeather, weatherAppearance } from '../model/weather'
import type { CurrentWeather } from '../model/weather'

const UPDATE_INTERVAL = 15 * 60_000
const settings = useWeatherPlace()
const weather = ref<CurrentWeather | null>(null)
const failed = ref(false)
const temperature = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 0, signDisplay: 'exceptZero' })
const precipitation = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 })
const condition = computed(() => weather.value ? weatherAppearance(weather.value.code, weather.value.isDay) : null)

watch(() => settings.place, (place, _, cleanUp) => {
  weather.value = null
  failed.value = false
  if (!place) return
  let active = true
  let controller: AbortController | undefined
  let lastAttempt = -Infinity

  async function refresh() {
    if (!place || controller || document.hidden || Date.now() - lastAttempt < UPDATE_INTERVAL) return
    const request = new AbortController()
    controller = request
    lastAttempt = Date.now()
    const timeout = setTimeout(() => request.abort(), 10_000)
    try {
      const current = await loadCurrentWeather(place, request.signal)
      if (active) {
        weather.value = current
        failed.value = false
      }
    } catch {
      if (active) failed.value = true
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
  <section v-if="settings.place" class="guest-weather" aria-label="Текущая погода">
    <div v-if="weather && condition" class="guest-weather__reading">
      <a
        class="guest-weather__source"
        href="https://open-meteo.com/"
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Источник данных о погоде: Open‑Meteo"
      >
        <i class="pi" :class="condition.icon" aria-hidden="true" />
        <span class="guest-weather__source-label" aria-hidden="true">Источник: Open‑Meteo</span>
      </a>
      <strong>{{ temperature.format(weather.temperature) }} °C</strong>
      <span>{{ condition.label }}</span>
    </div>
    <div class="guest-weather__details">
      <span class="guest-weather__location"><i class="pi pi-map-marker" aria-hidden="true" /> {{ settings.place.name }}</span>
      <span v-if="weather && weather.precipitation > 0">Осадки: {{ precipitation.format(weather.precipitation) }} мм</span>
      <span v-if="failed">{{ weather ? 'Последние доступные данные' : 'Погода недоступна' }}</span>
      <span v-else-if="!weather">Загружаем погоду…</span>
    </div>
  </section>
</template>

<style lang="sass" scoped>
.guest-weather
  align-self: center
  max-width: 100%
  min-width: 0
  padding: .45em .7em
  border: 1px solid rgb(255 255 255 / 28%)
  border-radius: .8em
  background: rgb(0 0 0 / 22%)
  color: var(--app-on-board)
  font-size: .76em
  overflow-wrap: anywhere

  &__reading, &__details
    display: flex
    flex-wrap: wrap
    align-items: baseline
    gap: .15em .55em

  &__reading strong
    font-size: 1.65em
    font-variant-numeric: tabular-nums

  &__details
    color: rgb(255 255 255 / 86%)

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
</style>
