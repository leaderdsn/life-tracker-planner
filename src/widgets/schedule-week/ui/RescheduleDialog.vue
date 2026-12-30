<script setup lang="ts">
import { computed, ref, watch } from 'vue'

import { occurrenceRefKey, useScheduleStore } from '@/entities/schedule'
import type { OccurrenceEdit, OccurrenceRef } from '@/entities/schedule'
import { parseIsoDate } from '@/shared/lib'
import { AppDialog, useUndoToast } from '@/shared/ui'

const props = defineProps<{ initial: OccurrenceEdit }>()
const emit = defineEmits<{ close: [] }>()
const store = useScheduleStore()
const undoToast = useUndoToast()
const primary = ref({ ...props.initial, target: { date: props.initial.date, start: '', ...props.initial.target } })
type Resolution = OccurrenceRef & { action: 'keep' | 'move' | 'remove'; target: { date: string; start: string } }
const resolutions = ref<Resolution[]>([])
const saveError = ref('')
const findEvent = (id: string) => store.events.find((event) => event.id === id)
const dateLabel = new Intl.DateTimeFormat('ru-RU', { weekday: 'short', day: 'numeric', month: 'long' })
const primaryKey = occurrenceRefKey(primary.value)

function describe(item: OccurrenceRef) {
  const event = findEvent(item.eventId)
  const when = dateLabel.format(parseIsoDate(item.date))
  const who = event?.participantIds.map((id) => store.participantById(id)?.name).filter(Boolean).join(', ')
  return `${when}, ${event?.start ?? '—'}${event?.end ? `–${event.end}` : ''}${who ? ` · ${who}` : ''}`
}

function canResolve(item: OccurrenceRef) {
  const event = findEvent(item.eventId)
  return !!event && store.canRescheduleOccurrence(event, item.date)
}

const edits = computed<OccurrenceEdit[]>(() => [primary.value, ...resolutions.value.flatMap((item) =>
  item.action === 'keep' ? [] : [{ eventId: item.eventId, date: item.date, target: item.action === 'move' ? item.target : null }],
)])
const preview = computed(() => {
  try {
    return { plan: store.previewReschedule(edits.value), error: '' }
  } catch (error) {
    return { plan: null, error: error instanceof Error ? error.message : 'Не удалось проверить перенос' }
  }
})
const conflicts = computed(() => new Set(preview.value.plan?.conflicts.map(occurrenceRefKey)))
const rows = computed(() => resolutions.value.filter((item) => item.action !== 'keep' || conflicts.value.has(occurrenceRefKey(item))))
const canApply = computed(() => Boolean(preview.value.plan?.changed.length) && conflicts.value.size === 0)

watch(preview, ({ plan }) => {
  saveError.value = ''
  for (const item of plan?.conflicts ?? []) {
    const key = occurrenceRefKey(item)
    if (key === primaryKey || resolutions.value.some((entry) => occurrenceRefKey(entry) === key)) continue
    resolutions.value.push({ ...item, action: 'keep', target: { date: item.date, start: findEvent(item.eventId)?.start ?? '' } })
  }
}, { immediate: true })

function apply() {
  if (!canApply.value) return
  try {
    if (store.applyReschedule(edits.value)) undoToast.show('Изменения расписания сохранены')
    emit('close')
  } catch (error) {
    saveError.value = error instanceof Error ? error.message : 'Не удалось сохранить перенос'
  }
}
</script>

<template>
  <AppDialog
    visible
    :header="rows.length || conflicts.size ? 'Пересечение занятий' : 'Перенести занятие'"
    wide
    @update:visible="!$event && emit('close')"
  >
    <div class="reschedule-dialog">
      <div>
        <strong>{{ findEvent(primary.eventId)?.title ?? 'Занятие' }}</strong>
        <div class="reschedule-dialog__meta">{{ describe(primary) }}</div>
      </div>
      <div class="reschedule-dialog__fields">
        <label>Новая дата <input v-model="primary.target.date" type="date"></label>
        <label>Новое время <input v-model="primary.target.start" type="time"></label>
      </div>
      <fieldset v-for="item in rows" :key="occurrenceRefKey(item)" class="reschedule-dialog__item">
        <legend>
          {{ findEvent(item.eventId)?.title ?? 'Занятие' }}
          <span v-if="conflicts.has(occurrenceRefKey(item))" class="reschedule-dialog__conflict">· Пересечение</span>
        </legend>
        <div class="reschedule-dialog__meta">{{ describe(item) }}</div>
        <label>
          Действие
          <select v-model="item.action">
            <option value="keep">Оставить как есть</option>
            <option value="move" :disabled="!canResolve(item)">Перенести</option>
            <option value="remove" :disabled="!canResolve(item)">Убрать с этой даты</option>
          </select>
        </label>
        <div v-if="item.action === 'move'" class="reschedule-dialog__fields">
          <label>Новая дата <input v-model="item.target.date" type="date"></label>
          <label>Новое время <input v-model="item.target.start" type="time"></label>
        </div>
      </fieldset>
      <p v-if="saveError || preview.error || conflicts.size" class="reschedule-dialog__message" role="status">
        {{ saveError || preview.error || 'В черновике ещё есть пересечения. Измените дату или время либо уберите мешающее занятие с этой даты.' }}
      </p>
    </div>
    <template #footer>
      <Button label="Отмена" severity="secondary" @click="emit('close')" />
      <Button label="Применить" :disabled="!canApply" @click="apply" />
    </template>
  </AppDialog>
</template>

<style lang="sass" scoped>
.reschedule-dialog
  display: grid
  gap: .75rem

  &__fields
    display: flex
    flex-wrap: wrap
    gap: .75rem

  &__item
    display: grid
    min-width: 0
    gap: .5rem
    margin: 0
    padding: .5rem .75rem .75rem
    border: 1px solid var(--app-border-strong)
    border-radius: .5rem

  &__meta,
  &__message
    color: var(--app-ink-muted)
    font-size: .875rem

  &__message
    margin: 0

  &__conflict
    color: var(--app-conflict)
    font-size: .875rem

  label
    display: grid
    gap: .25rem
    font-size: .875rem

  input,
  select
    min-height: 2.25rem
    max-width: 100%
    padding: .25rem .5rem
    border: 1px solid var(--app-border-strong)
    border-radius: .375rem
    background: var(--app-surface)
    color: var(--app-ink)
    font: inherit
</style>
