<script setup lang="ts">
import { computed, onScopeDispose, ref } from 'vue'

import { MAX_WEATHER_PLACES, useWeatherPlace } from '../model/useWeatherPlace'
import { placeLabel, searchWeatherPlaces } from '../model/weather'
import type { WeatherPlace } from '../model/weather'

const settings = useWeatherPlace()
const query = ref('')
const results = ref<WeatherPlace[]>([])
const busy = ref(false)
const message = ref('')
const error = ref('')
const canAdd = computed(() => settings.places.length < MAX_WEATHER_PLACES)
let pending: AbortController | undefined
onScopeDispose(() => pending?.abort())

async function search() {
  const name = query.value.trim()
  if (name.length < 2 || busy.value) return
  const controller = new AbortController()
  pending = controller
  const timeout = setTimeout(() => controller.abort(), 10_000)
  busy.value = true
  results.value = []
  message.value = ''
  error.value = ''
  try {
    results.value = await searchWeatherPlaces(name, controller.signal)
    if (!results.value.length) message.value = 'Населённые пункты не найдены.'
  } catch {
    error.value = 'Не удалось найти город. Попробуйте ещё раз.'
  } finally {
    clearTimeout(timeout)
    pending = undefined
    busy.value = false
  }
}

function choose(place: WeatherPlace) {
  if (settings.places.some((item) => item.id === place.id)) {
    results.value = []
    query.value = ''
    message.value = 'Этот населённый пункт уже добавлен.'
    return
  }
  if (!settings.addPlace(place)) {
    message.value = 'Можно добавить не больше двух адресов.'
    return
  }
  results.value = []
  query.value = ''
  message.value = settings.places.length === MAX_WEATHER_PLACES
    ? 'Добавлено два адреса для погоды.'
    : 'Место для погоды сохранено.'
}

function remove(place: WeatherPlace) {
  settings.removePlace(place.id)
  message.value = 'Адрес для погоды удалён.'
}

function clear() {
  settings.clearPlaces()
  results.value = []
  message.value = ''
}
</script>

<template>
  <fieldset class="weather-settings">
    <legend>Погода на гостевом экране</legend>
    <template v-if="settings.places.length">
      <p class="weather-settings__hint">Адреса для погоды: {{ settings.places.length }} из {{ MAX_WEATHER_PLACES }}.</p>
      <ul class="weather-settings__places" aria-label="Выбранные адреса для погоды">
        <li v-for="place in settings.places" :key="place.id">
          <span>{{ placeLabel(place) }}</span>
          <Button
            type="button"
            label="Удалить"
            icon="pi pi-trash"
            severity="secondary"
            variant="text"
            size="small"
            :aria-label="`Удалить ${placeLabel(place)}`"
            @click="remove(place)"
          />
        </li>
      </ul>
    </template>
    <p v-else class="weather-settings__hint">Выберите город или населённый пункт, чтобы показать погоду рядом с часами. Можно добавить до двух адресов.</p>
    <form v-if="canAdd" class="weather-settings__search" @submit.prevent="search">
      <label for="guest-weather-city">{{ settings.places.length ? 'Добавить ещё один адрес' : 'Город или населённый пункт' }}</label>
      <InputText id="guest-weather-city" v-model="query" maxlength="100" placeholder="Например, Казань" autocomplete="off" fluid />
      <Button type="submit" label="Найти" icon="pi pi-search" size="small" :loading="busy" :disabled="query.trim().length < 2" />
    </form>
    <p v-else class="weather-settings__hint">Добавлено максимальное количество адресов. Удалите один, чтобы добавить другой.</p>
    <ul v-if="results.length" class="weather-settings__results" aria-label="Результаты поиска">
      <li v-for="place in results" :key="place.id">
        <button type="button" @click="choose(place)">{{ placeLabel(place) }}</button>
      </li>
    </ul>
    <p v-if="message" role="status">{{ message }}</p>
    <p v-if="error" class="weather-settings__error" role="alert">{{ error }}</p>
    <Button v-if="settings.places.length" type="button" label="Скрыть погоду" severity="secondary" variant="text" size="small" @click="clear" />
    <p class="weather-settings__hint">Справочник населённых пунктов: <a href="https://www.geonames.org/" target="_blank" rel="noopener noreferrer">GeoNames</a>.</p>
  </fieldset>
</template>

<style lang="sass" scoped>
.weather-settings
  display: grid
  min-width: 0
  gap: .6rem
  margin: 1rem 0 0
  padding: .65rem .85rem .85rem
  border: 1px solid var(--app-border)
  border-radius: .75rem
  overflow-wrap: anywhere

  legend
    padding-inline: .25rem
    font-weight: 650

  p
    margin: 0

  > .p-button, &__search > .p-button
    justify-self: start

  &__hint
    color: var(--app-ink-muted)
    font-size: .875rem

    a
      color: inherit

  &__places
    display: grid
    gap: .35rem
    margin: 0
    padding: 0
    list-style: none

    li
      display: flex
      flex-wrap: wrap
      align-items: center
      justify-content: space-between
      gap: .35rem .6rem
      padding: .35rem .55rem
      border: 1px solid var(--app-border)
      border-radius: .5rem

    span
      min-width: 0

  &__search
    display: grid
    gap: .4rem

  &__results
    margin: 0
    padding: 0
    list-style: none

    button
      width: 100%
      padding: .4rem .55rem
      border: 0
      border-radius: .4rem
      background: transparent
      color: var(--app-ink)
      font: inherit
      text-align: left
      cursor: pointer

      &:hover, &:focus-visible
        background: var(--app-accent-soft)

  &__error
    color: var(--app-conflict)
</style>
