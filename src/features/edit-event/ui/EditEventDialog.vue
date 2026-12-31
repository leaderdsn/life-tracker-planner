<script setup lang="ts">
import { computed, ref, watch } from 'vue'

import { EventForm, useScheduleStore, WEEKDAYS } from '@/entities/schedule'
import type { NewEvent } from '@/entities/schedule'
import { parseIsoDate, toIsoDate } from '@/shared/lib'
import { AppDialog, useUndoToast } from '@/shared/ui'

const props = defineProps<{
  /** null while creating a new event */
  eventId: string | null
  occurrenceDate?: string | null
  /** owners of a newly created event */
  participantIds: string[]
}>()

const visible = defineModel<boolean>('visible', { required: true })

const store = useScheduleStore()
const undoToast = useUndoToast()

const event = computed(() => (props.eventId ? store.events.find((e) => e.id === props.eventId) : undefined))
const creating = computed(() => !props.eventId)
const owners = computed(() => event.value?.participantIds ?? props.participantIds)
const busy = ref(false)
const error = ref('')
const choosingRemoval = ref(false)
const choosingDates = ref(false)
const selectedDates = ref<Date[] | null>(null)
const choosingLeave = ref(false)
const editable = computed(() => creating.value ? (store.isAdmin || store.canManageOwnEvents) : store.canEditEvent(event.value))
const deletable = computed(() => !!event.value && (store.isAdmin || store.canDeleteOwnEvent(event.value)))
const canLeave = computed(() => store.canLeaveSharedEvent(event.value))
const recurring = computed(() => Boolean(event.value?.day && !event.value.date))
const seriesDays = computed(() => {
  if (!store.isAdmin || !event.value?.day) return undefined
  const days = new Set(store.weeklySeries(event.value).map((member) => member.day))
  return WEEKDAYS.filter((day) => days.has(day))
})
const dateFormat = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' })
const dateLabel = computed(() => props.occurrenceDate ? dateFormat.format(parseIsoDate(props.occurrenceDate)) : '')
const disabledDays = computed(() => {
  const allowed = event.value?.day ? (WEEKDAYS.indexOf(event.value.day) + 1) % 7 : -1
  return [0, 1, 2, 3, 4, 5, 6].filter((day) => day !== allowed)
})
const disabledDates = computed(() => (event.value?.excludedDates ?? []).map(parseIsoDate))
watch([visible, () => props.eventId], () => {
  error.value = ''
  choosingRemoval.value = false
  choosingDates.value = false
  selectedDates.value = null
  choosingLeave.value = false
})

async function save(events: NewEvent[]) {
  if (!editable.value || busy.value) return
  error.value = ''
  busy.value = true
  try {
    if (event.value) {
      const [first] = events
      if (!first) return
      const patch = {
        day: undefined,
        date: undefined,
        end: undefined,
        place: undefined,
        note: undefined,
        remindBefore: undefined,
        ...first,
      }
      if (seriesDays.value) store.replaceWeeklySeries(event.value.id, events)
      else if (store.isAdmin) store.updateEvent(event.value.id, patch)
      else await store.editAssignedEvent(event.value.id, patch)
    } else if (store.isAdmin) store.addEvents(events)
    else await store.addOwnEvents(events)
    visible.value = false
  } catch (reason) {
    error.value = reason instanceof Error ? reason.message : 'Не удалось сохранить занятие'
  } finally {
    busy.value = false
  }
}

async function remove(dates?: string[]) {
  const item = event.value
  if (!item || !deletable.value || busy.value) return
  if (dates && !dates.length) return
  busy.value = true
  error.value = ''
  try {
    if (store.isAdmin) {
      if (dates && !store.removeEventOccurrences(item.id, dates)) throw new Error('На одну из выбранных дат занятия уже нет.')
      if (!dates) store.removeEvent(item.id, 'series')
      const when = dates?.length === 1 && dates[0] ? ` на ${dateFormat.format(parseIsoDate(dates[0]))}` : ''
      undoToast.show(`«${item.title}» удалено${when}${dates && dates.length > 1 ? ` · дат: ${dates.length}` : ''}`)
    } else await store.deleteOwnEvent(item.id, dates)
    visible.value = false
  } catch (reason) {
    error.value = reason instanceof Error ? reason.message : 'Не удалось удалить занятие'
  } finally { busy.value = false }
}

async function leave() {
  if (!event.value || !canLeave.value || busy.value) return
  busy.value = true
  error.value = ''
  try {
    await store.leaveSharedEvent(event.value.id)
    visible.value = false
  } catch (reason) {
    error.value = reason instanceof Error ? reason.message : 'Не удалось выйти из занятия'
  } finally { busy.value = false }
}

function requestRemoval() {
  if (recurring.value) choosingRemoval.value = true
  else void remove()
}

function chooseDates() {
  selectedDates.value = props.occurrenceDate ? [parseIsoDate(props.occurrenceDate)] : []
  choosingDates.value = true
  error.value = ''
}

function confirmEvent() {
  if (!event.value) return
  store.confirmEvent(event.value.id)
  visible.value = false
}
</script>

<template>
  <AppDialog
    v-model:visible="visible"
    :header="choosingLeave ? 'Выйти из общего занятия?' : choosingRemoval ? 'Удалить повторяющееся занятие?' : creating ? 'Новое занятие' : 'Занятие'"
    :busy="busy"
    wide
  >
    <div v-if="editable || deletable || canLeave" v-show="!choosingRemoval && !choosingLeave" class="edit-event">
      <p v-if="!editable && event" class="edit-event__note">{{ event.title }}</p>
      <p v-if="!editable && event?.note" class="edit-event__description">{{ event.note }}</p>
      <div v-if="event?.needsReview" class="edit-event__review" role="note">
        <i class="pi pi-question-circle" aria-hidden="true" />
        <p>{{ event.needsReview }}</p>
        <Button v-if="store.isAdmin" label="Подтвердить" icon="pi pi-check" size="small" severity="secondary" @click="confirmEvent" />
      </div>

      <EventForm
        v-if="visible && editable"
        :participant-ids="owners"
        :choose-participants="store.isAdmin"
        :initial="event"
        :series-days="seriesDays"
        :lock-visibility="!store.isAdmin"
        :submit-label="creating ? 'Добавить' : 'Сохранить'"
        @submit="save"
      />

      <p v-if="event && event.participantIds.length > 1" class="edit-event__note">
        Это общее занятие: изменения увидят все участники.
      </p>

      <Button
        v-if="deletable"
        label="Удалить занятие"
        icon="pi pi-trash"
        severity="danger"
        variant="text"
        fluid
        @click="requestRemoval"
      />
      <Button v-if="canLeave" label="Исключить себя из занятия" severity="danger" variant="text" fluid @click="choosingLeave = true" />
    </div>
    <p v-else role="status">Это занятие больше недоступно для редактирования.</p>
    <div v-if="choosingRemoval && recurring && deletable" class="edit-event">
      <template v-if="choosingDates">
        <p id="delete-date-hint" class="edit-event__note">Отметьте даты, на которые хотите удалить занятие.</p>
        <DatePicker
          v-model="selectedDates"
          selection-mode="multiple"
          :disabled-days="disabledDays"
          :disabled-dates="disabledDates"
          aria-describedby="delete-date-hint"
          :disabled="busy"
          inline
          fluid
        />
        <Button
          :label="`Удалить выбранные даты (${selectedDates?.length ?? 0})`"
          severity="danger"
          :disabled="!selectedDates?.length"
          :loading="busy"
          @click="remove(selectedDates?.map(toIsoDate) ?? [])"
        />
        <Button label="Назад" severity="secondary" variant="text" :disabled="busy" @click="choosingDates = false; error = ''" />
      </template>
      <template v-else>
        <p class="edit-event__note">Выберите даты или удалите все повторы серии, включая прошедшие.</p>
        <Button v-if="dateLabel && occurrenceDate" :label="`Только ${dateLabel}`" severity="danger" outlined :disabled="busy" @click="remove([occurrenceDate])" />
        <Button label="Выбрать даты…" severity="secondary" :disabled="busy" @click="chooseDates" />
        <Button label="Всю серию" severity="danger" :disabled="busy" @click="remove()" />
        <Button label="Отмена" severity="secondary" variant="text" :disabled="busy" @click="choosingRemoval = false; error = ''" />
      </template>
    </div>
    <div v-if="choosingLeave && canLeave" class="edit-event">
      <p class="edit-event__note">Занятие останется у остальных участников. Для повторяющегося занятия вы выйдете из всей серии.</p>
      <Button label="Исключить себя" severity="danger" :loading="busy" @click="leave" />
      <Button label="Отмена" severity="secondary" variant="text" @click="choosingLeave = false; error = ''" />
    </div>
    <p v-if="error" role="alert">{{ error }}</p>
  </AppDialog>
</template>

<style lang="sass" scoped>
@use './EditEventDialog'
</style>
