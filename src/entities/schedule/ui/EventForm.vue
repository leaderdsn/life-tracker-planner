<script setup lang="ts">
import { computed, ref, useId, useTemplateRef, watch } from 'vue'

import { parseIsoDate, toIsoDate } from '@/shared/lib'
import { useIsMobile } from '@/shared/ui'

import { CATEGORY_LABELS, MAX_EVENT_NOTE_LENGTH, REMIND_OPTIONS, WEEKDAYS, WEEKDAY_NAMES, WEEKDAY_SHORT } from '../config'
import { ValidationError } from '../lib'
import { useScheduleStore } from '../model/scheduleStore'
import { createDraft, draftToEvents, eventToDraft, toggleDay, WORKDAYS } from './eventDraft'
import ReminderLeadInput from './ReminderLeadInput.vue'
import TimeInput from './TimeInput.vue'

import type { EventDraft, NewEvent } from './eventDraft'
import type { EventCategory, ScheduleEvent, Weekday } from '../model/types'

const props = defineProps<{
  participantIds: string[]
  chooseParticipants?: boolean
  initial?: ScheduleEvent
  seriesDays?: Weekday[]
  lockVisibility?: boolean
  submitLabel: string
}>()

const emit = defineEmits<{
  submit: [events: NewEvent[]]
}>()

const uid = useId()
const store = useScheduleStore()
const isMobile = useIsMobile()

function initialDraft(): EventDraft {
  if (!props.initial) return createDraft()
  const draft = eventToDraft(props.initial)
  if (props.seriesDays) draft.days = [...props.seriesDays]
  return draft
}
const draft = ref(initialDraft())
const error = ref<{ field: string; message: string } | null>(null)
const suggestions = ref<string[]>([])
const reminder = useTemplateRef('reminder')

const editing = computed(() => Boolean(props.initial))
const selectedParticipants = ref([...props.participantIds])

const categoryOptions = Object.entries(CATEGORY_LABELS).map(([value, label]) => ({
  value: value as EventCategory,
  label,
}))

const dateModel = computed({
  get: () => (draft.value.date ? parseIsoDate(draft.value.date) : null),
  set: (value: Date | null) => {
    draft.value.date = value ? toIsoDate(value) : null
  },
})

const allWeekSelected = computed(() => draft.value.days.length === WEEKDAYS.length)
const workdaysSelected = computed(
  () => draft.value.days.length === WORKDAYS.length && WORKDAYS.every((d) => draft.value.days.includes(d)),
)

watch(
  () => props.initial,
  (event) => {
    draft.value = initialDraft()
    selectedParticipants.value = [...(event?.participantIds ?? props.participantIds)]
    error.value = null
  },
)

function search(query: string) {
  const needle = query.trim().toLowerCase()
  suggestions.value = store.titles.filter((t) => t.toLowerCase().includes(needle)).slice(0, 8)
}

function pickDay(day: Weekday) {
  draft.value.days = editing.value && !props.seriesDays ? [day] : toggleDay(draft.value.days, day)
}

function isBlank() {
  return !draft.value.title.trim() && !draft.value.start.trim()
}

function submit(): boolean {
  error.value = null
  if (reminder.value && !reminder.value.commit()) return false
  try {
    const participants = props.chooseParticipants
      ? selectedParticipants.value.filter((id) => store.participantById(id))
      : props.participantIds
    const events = draftToEvents(draft.value, participants, props.initial)
    error.value = null
    emit('submit', events)
    if (!editing.value) {
      draft.value = createDraft({
        days: draft.value.days,
        oneOff: draft.value.oneOff,
        date: draft.value.date,
        remindBefore: draft.value.remindBefore,
        category: draft.value.category,
        showInAll: draft.value.showInAll,
      })
    }
    return true
  } catch (e) {
    if (!(e instanceof ValidationError)) throw e
    error.value = { field: e.field, message: e.message }
    return false
  }
}

defineExpose({ submit, isBlank })
</script>

<template>
  <form class="event-form" novalidate @submit.prevent="submit">
    <div v-if="chooseParticipants" class="event-form__field">
      <label class="event-form__label" :for="`${uid}-participants`">Участники</label>
      <MultiSelect
        v-model="selectedParticipants"
        :input-id="`${uid}-participants`"
        :options="store.sortedParticipants"
        option-label="name"
        option-value="id"
        placeholder="Выберите участников"
        filter
        filter-placeholder="Поиск по имени"
        empty-filter-message="Участники не найдены"
        :max-selected-labels="2"
        selected-items-label="Участников выбрано: {0}"
        :invalid="error?.field === 'participants'"
        fluid
      />
    </div>
    <div class="event-form__field">
      <label class="event-form__label" :for="`${uid}-title`">Название</label>
      <AutoComplete
        v-model="draft.title"
        :input-id="`${uid}-title`"
        :suggestions="suggestions"
        :invalid="error?.field === 'title'"
        placeholder="Например, Вокал"
        fluid
        @complete="search($event.query)"
      />
    </div>

    <fieldset v-if="!draft.oneOff" class="event-form__field event-form__fieldset">
      <legend class="event-form__label">Дни недели</legend>
      <div class="event-form__days">
        <button
          v-for="day in WEEKDAYS"
          :key="day"
          type="button"
          class="event-form__day"
          :class="{ 'is-on': draft.days.includes(day) }"
          :aria-pressed="draft.days.includes(day)"
          :aria-label="WEEKDAY_NAMES[day]"
          @click="pickDay(day)"
        >
          {{ WEEKDAY_SHORT[day] }}
        </button>
      </div>
      <div v-if="!editing || seriesDays" class="event-form__quick">
        <button
          type="button"
          class="event-form__quick-btn"
          :aria-pressed="workdaysSelected"
          @click="draft.days = [...WORKDAYS]"
        >
          Будни
        </button>
        <button
          type="button"
          class="event-form__quick-btn"
          :aria-pressed="allWeekSelected"
          @click="draft.days = [...WEEKDAYS]"
        >
          Каждый день
        </button>
      </div>
    </fieldset>

    <div class="event-form__oneoff">
      <ToggleSwitch v-model="draft.oneOff" :input-id="`${uid}-oneoff`" />
      <label :for="`${uid}-oneoff`">Разовое, на конкретную дату</label>
    </div>

    <div v-if="draft.oneOff" class="event-form__field">
      <label class="event-form__label" :for="`${uid}-date`">Дата</label>
      <DatePicker
        v-model="dateModel"
        :input-id="`${uid}-date`"
        :invalid="error?.field === 'date'"
        :touch-ui="isMobile"
        :manual-input="false"
        placeholder="Выберите дату"
        show-icon
        icon-display="input"
        fluid
      />
    </div>

    <div class="event-form__times">
      <TimeInput :id="`${uid}-start`" v-model="draft.start" label="Начало" />
      <TimeInput :id="`${uid}-end`" v-model="draft.end" label="Окончание" optional />
    </div>

    <div class="event-form__field">
      <label class="event-form__label" :for="`${uid}-place`">Место</label>
      <InputText :id="`${uid}-place`" v-model="draft.place" placeholder="Необязательно" fluid />
    </div>

    <div class="event-form__times">
      <ReminderLeadInput
        :key="initial?.id ?? 'new'"
        ref="reminder"
        v-model="draft.remindBefore"
        :input-id="`${uid}-remind`"
        :presets="REMIND_OPTIONS"
        label="Напоминание"
        allow-default
        deferred
      />
      <div class="event-form__field">
        <label class="event-form__label" :for="`${uid}-category`">Категория</label>
        <Select
          v-model="draft.category"
          :input-id="`${uid}-category`"
          :options="categoryOptions"
          option-label="label"
          option-value="value"
          fluid
        />
      </div>
    </div>

    <div class="event-form__field">
      <label class="event-form__label" :for="`${uid}-note`">Описание</label>
      <Textarea :id="`${uid}-note`" v-model="draft.note" :maxlength="MAX_EVENT_NOTE_LENGTH" placeholder="Необязательно: детали занятия или что взять с собой" rows="3" fluid />
    </div>

    <div v-if="!lockVisibility" class="event-form__oneoff">
      <ToggleSwitch v-model="draft.showInAll" :input-id="`${uid}-show-all`" />
      <label :for="`${uid}-show-all`">Показывать во вкладке «Все»</label>
    </div>

    <p v-if="error" class="event-form__error" role="alert">
      <i class="pi pi-exclamation-circle" aria-hidden="true" />
      {{ error.message }}
    </p>

    <Button type="submit" :label="submitLabel" :icon="editing ? 'pi pi-check' : 'pi pi-plus'" fluid />
  </form>
</template>

<style lang="sass" scoped>
@use './EventForm'
</style>
