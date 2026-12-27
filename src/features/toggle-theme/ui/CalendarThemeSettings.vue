<script setup lang="ts">
import { computed, ref } from 'vue'

import { roomError, useRoomStore } from '@/entities/room'

import { CALENDAR_THEMES, isCalendarTheme, isThemeAvailable } from '../config/calendarThemes'
import { useCalendarThemeStore } from '../model/calendarThemeStore'

const themes = useCalendarThemeStore()
const rooms = useRoomStore()
const options = computed(() => [{ value: 'auto', label: 'Автоматически по дате' }, ...Object.entries(CALENDAR_THEMES)
  .filter(([value]) => isCalendarTheme(value) && isThemeAvailable(value, themes.eligible))
  .map(([value, label]) => ({ value, label }))])
const busy = ref(false)
const error = ref('')
const status = ref('')

async function perform(action: () => Promise<void>, message = '') {
  if (busy.value) return
  busy.value = true
  error.value = ''
  status.value = ''
  try { await action(); status.value = message }
  catch (reason) { error.value = roomError(reason) }
  finally { busy.value = false }
}
</script>

<template>
  <div v-if="themes.canCustomize" class="calendar-theme-settings">
    <div class="calendar-theme-settings__row">
      <label for="calendar-appearance">Сезонные и праздничные темы</label>
      <ToggleSwitch input-id="calendar-appearance" :model-value="themes.preferences.enabled" @update:model-value="themes.setEnabled" />
    </div>
    <p>Текущая тема: <strong>{{ CALENDAR_THEMES[themes.active] }}</strong>. Эта настройка действует для вашего входа на этом устройстве.</p>
    <template v-if="themes.canChooseAny">
      <label for="calendar-manual">Тема оформления</label>
      <Select
        input-id="calendar-manual"
        :model-value="themes.manual"
        :options="options"
        option-value="value"
        option-label="label"
        :disabled="!themes.preferences.enabled"
        @update:model-value="themes.setManual"
      />
    </template>
    <template v-else-if="rooms.isThemeOwner()">
      <p>Подтвердите почту владельца, чтобы открыть ручной выбор и дополнительные темы комнаты.</p>
      <div class="calendar-theme-settings__row">
        <Button label="Отправить письмо" severity="secondary" :disabled="busy" @click="perform(rooms.sendVerification, 'Письмо отправлено.')" />
        <Button label="Проверить подтверждение" severity="secondary" :disabled="busy" @click="perform(rooms.refreshVerification)" />
      </div>
    </template>
    <p v-if="status" role="status">{{ status }}</p>
    <p v-if="error" role="alert">{{ error }}</p>
  </div>
</template>

<style lang="sass" scoped>
.calendar-theme-settings
  display: grid
  gap: .6rem
  p
    margin: 0
  &__row
    display: flex
    flex-wrap: wrap
    align-items: center
    gap: .75rem
</style>
