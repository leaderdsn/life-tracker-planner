<script setup lang="ts">
import { computed, ref, watch } from 'vue'

import {
  buildGrid,
  EventChip,
  eventsForWeek,
  useChipState,
  useScheduleStore,
  visibleInAll,
  WEEKDAY_NAMES,
  WEEKDAY_SHORT,
  WEEKDAYS,
} from '@/entities/schedule'
import type { OccurrenceEdit, OccurrenceRef, Participant, ScheduleEvent, Weekday } from '@/entities/schedule'
import { useToggleDone } from '@/features/toggle-done'
import { addDays, minutes, parseIsoDate, startOfWeek, toIsoDate } from '@/shared/lib'
import { useUndoToast } from '@/shared/ui'

import RescheduleDialog from './RescheduleDialog.vue'

const props = defineProps<{
  participantId: string
  anchor: string
}>()

const emit = defineEmits<{
  'open-event': [eventId: string, date: string]
  'open-day': [date: string]
}>()

const store = useScheduleStore()
const { labels, now, stateFor, todayIso } = useChipState()
const { canToggle, toggle, readOnly } = useToggleDone()
const undoToast = useUndoToast()
const dragging = ref<OccurrenceRef | null>(null)
const dropTarget = ref<OccurrenceEdit['target']>(null)
const draft = ref<OccurrenceEdit | null>(null)

function clearDrag() {
  dragging.value = null
  dropTarget.value = null
}

watch(() => [props.anchor, props.participantId, store.isAdmin], () => {
  clearDrag()
  draft.value = null
})

function startDrag(e: DragEvent, event: ScheduleEvent, date: string) {
  if (!e.dataTransfer || !store.canRescheduleOccurrence(event, date)) {
    e.preventDefault()
    return
  }
  e.dataTransfer.effectAllowed = 'move'
  e.dataTransfer.setData('text/plain', event.title)
  const card = (e.currentTarget as HTMLElement).closest('.event-chip')
  if (card) e.dataTransfer.setDragImage(card, 14, 14)
  dragging.value = { eventId: event.id, date }
}

function overSlot(e: DragEvent, date: string, start: string) {
  if (!dragging.value) return
  e.preventDefault()
  if (e.dataTransfer) e.dataTransfer.dropEffect = 'move'
  if (!isDropTarget(date, start)) dropTarget.value = { date, start }
}

function isDropTarget(date: string, start: string) {
  return dropTarget.value?.date === date && dropTarget.value.start === start
}

function leaveSlot(e: DragEvent, date: string, start: string) {
  const next = e.relatedTarget
  if (next instanceof Node && (e.currentTarget as HTMLElement).contains(next)) return
  if (isDropTarget(date, start)) dropTarget.value = null
}

function dropOnSlot(e: DragEvent, date: string, start: string) {
  const source = dragging.value
  if (!source) return
  e.preventDefault()
  clearDrag()
  const edit = { ...source, target: { date, start } }
  try {
    if (store.previewReschedule([edit]).conflicts.length) draft.value = edit
    else if (store.applyReschedule([edit])) undoToast.show('Занятие перенесено')
  } catch {
    draft.value = edit
  }
}

const dayNumber = new Intl.DateTimeFormat('ru-RU', { day: 'numeric' })

const pidFor = (event: ScheduleEvent) => (props.participantId === 'all' ? event.participantIds[0] : props.participantId)

const weekStart = computed(() => startOfWeek(parseIsoDate(props.anchor)))

const grid = computed(() => {
  const source = store.eventsOf(props.participantId)
  const events = eventsForWeek(props.participantId === 'all' ? source.filter(visibleInAll) : source, weekStart.value)
  return buildGrid(events)
})

function onScroll(event: Event) {
  const viewport = event.currentTarget as HTMLElement
  viewport.style.setProperty('--week-scroll-top', `${Math.max(0, viewport.scrollTop)}px`)
}

const columns = computed(() =>
  grid.value.days.map((day) => {
    const date = toIsoDate(addDays(weekStart.value, WEEKDAYS.indexOf(day)))
    return { day, date, isToday: date === todayIso.value, number: dayNumber.format(parseIsoDate(date)) }
  }),
)

const NOW_TAIL_MINUTES = 60

/** Row that holds the current time and how far through it we are (0..1); null when this isn't the current week. */
const nowMark = computed(() => {
  const rows = grid.value.rows
  if (!rows.length || !columns.value.some((col) => col.isToday)) return null
  const current = new Date(now.value)
  const at = current.getHours() * 60 + current.getMinutes()
  let index = -1
  rows.forEach((row, i) => {
    if (minutes(row.time) <= at) index = i
  })
  const first = rows[index]
  if (!first) return { index: 0, progress: 0 }
  const next = rows[index + 1]
  const span = next ? minutes(next.time) - minutes(first.time) : NOW_TAIL_MINUTES
  const progress = Math.min((at - minutes(first.time)) / span, 1)
  return { index, progress }
})

const nowLabel = computed(() => {
  const current = new Date(now.value)
  return `${String(current.getHours()).padStart(2, '0')}:${String(current.getMinutes()).padStart(2, '0')}`
})

function nowOffset(rowIndex: number): string | null {
  const mark = nowMark.value
  if (!mark || mark.index !== rowIndex) return null
  // Snap to the nearest row boundary so the line never cuts through a card
  return mark.progress < 0.5 ? '0%' : '100%'
}

function participantsOf(event: ScheduleEvent): Participant[] {
  const ids = props.participantId === 'all' ? event.participantIds : [props.participantId]
  return ids.flatMap((id) => store.participantById(id) ?? [])
}

function eventsAt(rowIndex: number, day: Weekday): ScheduleEvent[] {
  return grid.value.rows[rowIndex]?.cells[day] ?? []
}
</script>

<template>
  <div v-if="grid.rows.length === 0" class="schedule-week__empty">
    <span class="schedule-week__empty-art" aria-hidden="true"><i class="pi pi-calendar" /></span>
    <p class="schedule-week__empty-title">На этой неделе занятий нет</p>
    <p class="schedule-week__empty-hint">
      {{ readOnly ? 'Можно отдохнуть.' : 'Добавьте их в расписание участника.' }}
    </p>
  </div>
  <div
    v-else
    class="schedule-week"
    tabindex="0"
    role="region"
    aria-label="Расписание на неделю"
    @scroll.passive="onScroll"
  >
    <table class="schedule-week__table" :style="{ '--cols': columns.length }">
      <thead>
        <tr>
          <th class="schedule-week__corner" scope="col"><span class="schedule-week__sr">Время</span></th>
          <th
            v-for="col in columns"
            :key="col.day"
            scope="col"
            class="schedule-week__head"
            :class="{ 'is-today': col.isToday }"
            :aria-current="col.isToday ? 'date' : undefined"
          >
            <button
              type="button"
              class="schedule-week__day"
              :aria-label="`${WEEKDAY_NAMES[col.day]}, ${col.number}: открыть день`"
              @click="emit('open-day', col.date)"
            >
              <span>{{ WEEKDAY_SHORT[col.day] }}</span>
              <span class="schedule-week__num">{{ col.number }}</span>
            </button>
          </th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="(row, rowIndex) in grid.rows" :key="row.time">
          <th scope="row" class="schedule-week__time">
            {{ row.time }}
            <span
              v-if="nowOffset(rowIndex)"
              class="schedule-week__now-label"
              :style="{ '--now-offset': nowOffset(rowIndex) ?? '0%' }"
              aria-hidden="true"
            >{{ nowLabel }}</span>
          </th>
          <td
            v-for="col in columns"
            :key="col.day"
            class="schedule-week__cell"
            :class="{ 'is-today': col.isToday, 'is-drop-target': isDropTarget(col.date, row.time) }"
            @dragover="overSlot($event, col.date, row.time)"
            @dragleave="leaveSlot($event, col.date, row.time)"
            @drop="dropOnSlot($event, col.date, row.time)"
          >
            <span v-if="isDropTarget(col.date, row.time)" class="schedule-week__drop-label">
              {{ WEEKDAY_SHORT[col.day] }}, {{ row.time }}
            </span>
            <span
              v-if="nowOffset(rowIndex)"
              class="schedule-week__now"
              :class="{ 'is-today': col.isToday }"
              :style="{ '--now-offset': nowOffset(rowIndex) ?? '0%' }"
              aria-hidden="true"
            />
            <ul class="schedule-week__chips">
              <li v-for="event in eventsAt(rowIndex, col.day)" :key="event.id">
                <EventChip
                  :event="event"
                  :participants="participantsOf(event)"
                  :labels="labels"
                  :status="stateFor(event, col.date, pidFor(event)).status"
                  :done="stateFor(event, col.date, pidFor(event)).done"
                  :completion="stateFor(event, col.date, pidFor(event)).completion"
                  :conflict="stateFor(event, col.date, pidFor(event)).conflict"
                  :can-toggle="canToggle(col.date, event)"
                  :readonly="readOnly && !store.canEditEvent(event) && !store.canDeleteOwnEvent(event) && !store.canLeaveSharedEvent(event)"
                  :mark-hidden="participantId !== 'all' && !readOnly"
                  @open="emit('open-event', event.id, col.date)"
                  @toggle="toggle(event.id, col.date, pidFor(event))"
                >
                  <template #handle>
                    <button
                      v-if="store.canRescheduleOccurrence(event, col.date, now)"
                      type="button"
                      class="schedule-week__move-handle"
                      draggable="true"
                      :aria-label="`Перенести: ${event.title}`"
                      title="Перетащить или нажать для выбора даты и времени"
                      @dragstart="startDrag($event, event, col.date)"
                      @dragend="clearDrag"
                      @click="draft = { eventId: event.id, date: col.date, target: { date: col.date, start: event.start } }"
                    >
                      <i class="pi pi-arrows-alt" aria-hidden="true" />
                    </button>
                  </template>
                </EventChip>
              </li>
            </ul>
          </td>
        </tr>
      </tbody>
    </table>
  </div>
  <RescheduleDialog v-if="draft" :initial="draft" @close="draft = null" />
</template>

<style lang="sass" scoped>
@use './ScheduleWeek'
</style>
