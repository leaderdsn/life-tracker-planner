<script setup lang="ts">
import { computed, ref } from 'vue'

import { roomError, useRoomStore } from '@/entities/room'
import { parseIsoDate, toIsoDate } from '@/shared/lib'

import { CALENDAR_THEMES, FEDERAL_HOLIDAYS, isCalendarTheme, isFederalHoliday, isThemeAvailable } from '../config/calendarThemes'
import { useCalendarThemeStore } from '../model/calendarThemeStore'

const themes = useCalendarThemeStore()
const rooms = useRoomStore()
const options = computed(() => [{ value: 'auto', label: 'Автоматически по дате' }, ...Object.entries(CALENDAR_THEMES)
  .filter(([value]) => isCalendarTheme(value) && isThemeAvailable(value, themes.eligible))
  .map(([value, label]) => ({ value, label }))])
const busy = ref(false)
const error = ref('')
const status = ref('')
const holidays = Object.keys(FEDERAL_HOLIDAYS).filter(isFederalHoliday)
const relativeName = ref('')
const relativeDate = ref<Date | null>(null)
const editingId = ref<string>()
const relativeError = ref('')
const dateLabel = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' })

function editRelative(entry: { id: string; name: string; date: string }) {
  editingId.value = entry.id
  relativeName.value = entry.name
  relativeDate.value = parseIsoDate(entry.date)
  relativeError.value = ''
}

function clearRelativeForm() {
  editingId.value = undefined
  relativeName.value = ''
  relativeDate.value = null
  relativeError.value = ''
}

function submitRelative() {
  const date = relativeDate.value ? toIsoDate(relativeDate.value) : ''
  if (themes.saveRelative(relativeName.value, date, editingId.value)) clearRelativeForm()
  else relativeError.value = 'Введите имя и действительную дату рождения.'
}

function deleteRelative(id: string) {
  themes.removeRelative(id)
  if (editingId.value === id) clearRelativeForm()
}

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
      <label for="transparent-panels">Эффект прозрачности</label>
      <ToggleSwitch input-id="transparent-panels" :model-value="themes.preferences.transparentPanels" @update:model-value="themes.setTransparentPanels" />
    </div>
    <div class="calendar-theme-settings__row">
      <label for="calendar-appearance">Сезонные и праздничные темы</label>
      <ToggleSwitch input-id="calendar-appearance" :model-value="themes.preferences.enabled" @update:model-value="themes.setEnabled" />
    </div>
    <p>
      Текущая тема: <strong>{{ CALENDAR_THEMES[themes.active] }}</strong>.
      {{ rooms.enabled ? 'Настройки оформления этой комнаты синхронизируются между устройствами вашего аккаунта.' : 'Настройки оформления сохраняются на этом устройстве.' }}
    </p>
    <p v-if="themes.syncError" role="alert">Не удалось синхронизировать оформление. {{ themes.syncError }}</p>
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
    <fieldset class="calendar-theme-settings__fieldset">
      <legend>Государственные праздники России</legend>
      <label v-for="holiday in holidays" :key="holiday" class="calendar-theme-settings__choice">
        <input
          type="checkbox"
          :checked="!themes.preferences.hiddenHolidays.includes(holiday)"
          @change="themes.setHolidayVisible(holiday, ($event.target as HTMLInputElement).checked)"
        >
        {{ FEDERAL_HOLIDAYS[holiday] }}
      </label>
    </fieldset>
    <fieldset class="calendar-theme-settings__fieldset">
      <legend>Дни рождения родственников</legend>
      <p class="calendar-theme-settings__hint">День рождения родственника появляется в баннере вместо праздника, но не меняет оформление.</p>
      <ul v-if="themes.preferences.relatives.length" class="calendar-theme-settings__relatives">
        <li v-for="entry in themes.preferences.relatives" :key="entry.id" class="calendar-theme-settings__row">
          <label class="calendar-theme-settings__choice">
            <input type="checkbox" :checked="entry.visible" @change="themes.setRelativeVisible(entry.id, ($event.target as HTMLInputElement).checked)">
            <span>Показывать: {{ entry.name }} · {{ dateLabel.format(parseIsoDate(entry.date)) }}</span>
          </label>
          <Button type="button" icon="pi pi-pencil" text size="small" :aria-label="`Изменить: ${entry.name}`" @click="editRelative(entry)" />
          <Button type="button" icon="pi pi-trash" text size="small" :aria-label="`Удалить: ${entry.name}`" @click="deleteRelative(entry.id)" />
        </li>
      </ul>
      <div class="calendar-theme-settings__fields">
        <label for="calendar-relative-name">Имя</label>
        <InputText id="calendar-relative-name" v-model="relativeName" maxlength="80" placeholder="Например, бабушка Оля" fluid />
        <label for="calendar-relative-date">Дата рождения</label>
        <DatePicker
          input-id="calendar-relative-date"
          :model-value="relativeDate"
          :max-date="new Date()"
          placeholder="ДД.ММ.ГГГГ"
          show-icon
          show-button-bar
          fluid
          @update:model-value="relativeDate = $event instanceof Date ? $event : null"
        />
      </div>
      <p v-if="relativeError" class="calendar-theme-settings__error" role="alert">{{ relativeError }}</p>
      <div class="calendar-theme-settings__row">
        <Button type="button" :label="editingId ? 'Сохранить' : 'Добавить день рождения'" size="small" @click="submitRelative" />
        <Button v-if="editingId" type="button" label="Отмена" text size="small" @click="clearRelativeForm" />
      </div>
    </fieldset>
    <template v-if="!themes.canChooseAny && rooms.isThemeOwner()">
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
  &__fieldset
    display: grid
    min-width: 0
    gap: .55rem
    margin: .45rem 0 0
    padding: .65rem .85rem .85rem
    border: 1px solid var(--app-border)
    border-radius: .75rem
    legend
      padding-inline: .25rem
      font-weight: 650
  &__choice
    display: flex
    align-items: baseline
    gap: .55rem
    overflow-wrap: anywhere
    input
      flex: none
      accent-color: var(--app-accent)
  &__relatives
    display: grid
    gap: .25rem
    margin: 0
    padding: 0
    list-style: none
  &__fields
    display: grid
    gap: .3rem
  &__hint, &__error
    font-size: .875rem
  &__hint
    color: var(--app-ink-muted)
  &__error
    color: var(--app-conflict)
</style>
