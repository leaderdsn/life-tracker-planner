<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, toValue, watch } from 'vue'

import { useRoomStore } from '@/entities/room'
import { alarmKey, eventStatus, guestWeekResults, initialLabels, occurrences, useDeviceStore, useScheduleStore, useSyncStore } from '@/entities/schedule'
import type { Occurrence, Participant } from '@/entities/schedule'
import { GuestEventCard, useGuestAlarms } from '@/features/guest-alarm'
import { GuestWeather } from '@/features/guest-weather'
import { SyncBadge } from '@/features/sync-settings'
import { CalendarThemeBanner } from '@/features/toggle-theme'
import { databaseKey, dismissDuration, type DismissEffect, parseIsoDate, playOnce, toIsoDate } from '@/shared/lib'

import { useAlarmSound } from '../model/useAlarmSound'
import { useIdleReturn } from '../model/useIdleReturn'
import { useNow } from '../model/useNow'
import { useSwipe } from '../model/useSwipe'
import GuestColumn from './GuestColumn.vue'
import ParticipantBar from './ParticipantBar.vue'

import type { BoardItem } from '../model/types'

const props = withDefaults(defineProps<{ audioEnabled?: boolean }>(), { audioEnabled: true })

const clockFormat = new Intl.DateTimeFormat('ru-RU', { hour: '2-digit', minute: '2-digit' })
const dateFormat = new Intl.DateTimeFormat('ru-RU', { weekday: 'long', day: 'numeric', month: 'long' })
const alarmDateFormat = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'short' })

const store = useScheduleStore()
const device = useDeviceStore()
const sync = useSyncStore()
const rooms = useRoomStore()
const administratorKeys = ref<Set<string> | null>(null)
watch(() => rooms.session, (session, _, cleanup) => {
  administratorKeys.value = null
  if (session?.role === 'admin' && session.owner) {
    cleanup(rooms.watchAdministratorBadges((badges) => { administratorKeys.value = new Set(badges.keys()) }))
  }
}, { immediate: true })
const alarms = useGuestAlarms(true)
const now = useNow()

const selected = ref('all')
const viewedParticipantId = computed(() => store.isParticipant ? device.participantId : selected.value)
const people = computed(() => store.isParticipant ? (store.ownParticipant ? [store.ownParticipant] : []) : store.sortedParticipants)
const labels = computed(() => initialLabels(people.value))
const columnGrid = ref<HTMLElement | null>(null)
const page = ref(0)
const pageSize = ref(1)
const pageCount = computed(() => Math.max(1, Math.ceil(people.value.length / pageSize.value)))
const currentPage = computed(() => Math.min(page.value, pageCount.value - 1))
const pageStart = computed(() => currentPage.value * pageSize.value)
const visiblePeople = computed(() => viewedParticipantId.value === 'all'
  ? people.value.slice(pageStart.value, pageStart.value + pageSize.value)
  : people.value.filter((participant) => participant.id === viewedParticipantId.value))
const visibleIds = computed(() => new Set(visiblePeople.value.map((participant) => participant.id)))
let resizeObserver: ResizeObserver | undefined

onMounted(() => {
  const grid = columnGrid.value
  if (!grid) return
  const fit = () => {
    const rem = Number.parseFloat(getComputedStyle(document.documentElement).fontSize) || 16
    const previousStart = pageStart.value
    // Allow 17rem per column and a 1rem gap between columns.
    const capacity = Math.max(1, Math.floor((grid.clientWidth + rem) / (18 * rem)))
    if (capacity === pageSize.value) return
    pageSize.value = capacity
    page.value = Math.floor(previousStart / capacity)
  }
  fit()
  if (typeof ResizeObserver === 'undefined') return
  resizeObserver = new ResizeObserver(fit)
  resizeObserver.observe(grid)
})
onUnmounted(() => resizeObserver?.disconnect())
watch(pageCount, (count) => { page.value = Math.min(page.value, count - 1) })

const todayIso = computed(() => toIsoDate(new Date(now.value)))
const weekly = computed(() => guestWeekResults(parseIsoDate(todayIso.value),
  store.sortedParticipants.filter((participant) => !administratorKeys.value?.has(databaseKey(participant.id))), sync.acks))
const winnerNames = computed(() => {
  const names = weekly.value.winners.map(({ participant }) => participant.name)
  return names.length > 1 ? `${names.slice(0, -1).join(', ')} и ${names[names.length - 1]}` : names[0] ?? ''
})
const dayOccurrences = computed(() => {
  const day = parseIsoDate(todayIso.value)
  return occurrences(store.isParticipant ? store.ownEvents : store.events, day, day)
})

const ringingKeys = computed(
  () => new Set(toValue(alarms.ringing).map((occ: Occurrence) => alarmKey(occ.event.id, occ.date))),
)

const clock = computed(() => clockFormat.format(now.value))
const date = computed(() => {
  const text = dateFormat.format(now.value)
  return text.charAt(0).toUpperCase() + text.slice(1)
})

function toItem(occ: Occurrence, among: Occurrence[]): BoardItem {
  const key = alarmKey(occ.event.id, occ.date)
  const ringing = ringingKeys.value.has(key)
  return {
    key,
    occ,
    status: eventStatus(occ, among, now.value),
    ringing,
    effect: sync.acks[key]?.effect,
    seen: !ringing && key in sync.acks,
    participants: people.value.filter((participant) => occ.event.participantIds.includes(participant.id)),
  }
}

const columns = computed(() => {
  return visiblePeople.value.map((participant: Participant) => {
    const own = dayOccurrences.value.filter((occ) => occ.event.participantIds.includes(participant.id))
    return { participant, items: own.map((occ) => toItem(occ, own)) }
  })
})

const ringingInView = computed(() => {
  const participantId = viewedParticipantId.value
  if (participantId === 'all') return alarms.ringing.value
  if (!participantId) return []
  return alarms.ringing.value.filter((occ) => occ.event.participantIds.includes(participantId))
})

const hiddenRinging = computed(() =>
  ringingInView.value
    .filter((occ) => occ.date !== todayIso.value || !occ.event.participantIds.some((id) => visibleIds.value.has(id)))
    .map((occ) => toItem(occ, dayOccurrences.value))
)

// Off-screen alarms normally disappear immediately after acknowledgement.
const finishing = ref<BoardItem[]>([])
const finishTimers = new Set<ReturnType<typeof setTimeout>>()
onUnmounted(() => finishTimers.forEach(clearTimeout))
const trayItems = computed(() => [...hiddenRinging.value, ...finishing.value.filter((item) =>
  sync.acks[item.key] && !hiddenRinging.value.some((current) => current.key === item.key))])

function alarmTime(occ: Occurrence) {
  return occ.date === todayIso.value ? occ.event.start : `${alarmDateFormat.format(occ.startAt)}, ${occ.event.start}`
}

watch(
  () => store.sortedParticipants.map((p) => p.id),
  (ids) => {
    if (selected.value !== 'all' && !ids.includes(selected.value)) selected.value = 'all'
  },
)

const order = computed(() => ['all', ...store.sortedParticipants.map((p) => p.id)])

function step(delta: number) {
  if (store.isParticipant) return
  const index = order.value.indexOf(selected.value)
  selected.value = order.value[Math.min(order.value.length - 1, Math.max(0, index + delta))] ?? 'all'
}

const swipe = useSwipe({ left: () => step(1), right: () => step(-1) })

useIdleReturn({
  timeout: () => store.settings.guestIdleReturn * 1000,
  enabled: () => !store.isParticipant && selected.value !== 'all',
  onIdle: () => (selected.value = 'all'),
})

useAlarmSound({
  sounds: () => {
    if (!props.audioEnabled || device.muted) return []
    const participantId = viewedParticipantId.value
    if (!participantId) return []
    return ringingInView.value.map((occ) => alarms.soundOf(occ, participantId === 'all' ? undefined : participantId))
  },
  volume: () => store.settings.alarmVolume,
})

function dismiss(key: string, columnId?: string, effect?: DismissEffect) {
  const occ = alarms.ringing.value.find((item) => alarmKey(item.event.id, item.date) === key)
  if (!occ) return
  const selectedId = viewedParticipantId.value
  const participantId = columnId ?? (selectedId && selectedId !== 'all' ? selectedId :
    occ.event.participantIds.length === 1 ? occ.event.participantIds[0] : undefined)
  const random = participantId && store.participantById(participantId)?.dismissEffect === 'random'
  const trayItem = hiddenRinging.value.find((item) => item.key === key)
  if (effect && trayItem) {
    finishing.value.push({ ...trayItem, effect, ringing: false, seen: true })
    const timer = setTimeout(() => {
      finishing.value = finishing.value.filter((item) => item.key !== key)
      finishTimers.delete(timer)
    }, dismissDuration[effect] + 200)
    finishTimers.add(timer)
  }
  if (effect && props.audioEnabled && store.settings.sound && !device.muted) playOnce(effect, store.settings.alarmVolume)
  const participantKey = participantId && occ.event.participantIds.includes(participantId) ? databaseKey(participantId) : undefined
  const session = rooms.session
  const eligible = participantKey && (rooms.enabled
    ? (session?.role === 'participant' && session.participantId === participantId) ||
      (session?.role === 'admin' && session.owner && administratorKeys.value && !administratorKeys.value.has(participantKey))
    : !store.isParticipant || device.participantId === participantId)
  alarms.ack(key, eligible && participantKey ? { participantKey, eventKey: databaseKey(occ.event.id), date: occ.date } : undefined, random ? effect : undefined)
}
</script>

<template>
  <div
    class="guest-board"
    @pointerdown="swipe.onPointerdown"
    @pointerup="swipe.onPointerup"
    @pointercancel="swipe.onPointercancel"
    @click.capture="swipe.onClickCapture"
  >
    <header class="guest-board__top">
      <div class="guest-board__time">
        <time class="guest-board__clock" :datetime="clock">{{ clock }}</time>
        <span class="guest-board__date">{{ date }}</span>
      </div>
      <div class="guest-board__tools">
        <p v-if="sync.status === 'offline'" class="guest-board__offline" role="status">
          <i class="pi pi-wifi" aria-hidden="true" />
          Нет связи, показываю последнее сохранённое
        </p>
        <span class="guest-board__sync"><SyncBadge compact /></span>
        <slot name="actions" />
      </div>
    </header>

    <div class="guest-board__day-info">
      <CalendarThemeBanner />
      <GuestWeather />
    </div>

    <details v-if="weekly.winners.length" class="guest-board__weekly">
      <summary>
        <i class="pi pi-trophy" aria-hidden="true" />
        Итоги недели ({{ alarmDateFormat.format(weekly.start) }} — {{ alarmDateFormat.format(weekly.last) }}): {{ winnerNames }}. Поздравляем!
        <strong>Отключённых напоминаний у лидеров: {{ weekly.winners[0]?.count }}</strong>
      </summary>
      <ul>
        <li v-for="{ participant, count } in weekly.scores" :key="participant.id">{{ participant.name }} — {{ count }}</li>
      </ul>
    </details>

    <div v-if="!store.isParticipant" class="guest-board__navigation">
      <ParticipantBar
        :participants="people"
        :selected="selected"
        :labels="labels"
        @select="selected = $event"
      />
      <nav v-if="selected === 'all' && pageCount > 1" class="guest-board__pages" aria-label="Страницы участников">
        <Button icon="pi pi-chevron-left" aria-label="Предыдущая страница участников" text :disabled="currentPage === 0" @click="page = currentPage - 1" />
        <span aria-live="polite">{{ pageStart + 1 }}–{{ pageStart + visiblePeople.length }} из {{ people.length }}</span>
        <Button icon="pi pi-chevron-right" aria-label="Следующая страница участников" text :disabled="currentPage === pageCount - 1" @click="page = currentPage + 1" />
      </nav>
    </div>

    <ul v-if="trayItems.length" class="guest-board__alarms" aria-label="Сейчас звенит">
      <li v-for="item in trayItems" :key="item.key">
        <GuestEventCard
          :title="item.occ.event.title"
          :category="item.occ.event.category"
          :time="alarmTime(item.occ)"
          :effect="item.effect ?? (store.participantById(viewedParticipantId ?? '') ?? (item.participants.length === 1 ? item.participants[0] : undefined))?.dismissEffect"
          :place="item.occ.event.place"
          :description="item.occ.event.note"
          :participants="item.participants"
          :participant-color="item.participants.find(p => p.id === viewedParticipantId)?.color"
          :status="item.status"
          :ringing="item.ringing"
          :seen="item.seen"
          :show-who="!store.isParticipant"
          :labels="labels"
          @dismiss="dismiss(item.key, undefined, $event)"
        />
      </li>
    </ul>

    <main ref="columnGrid" class="guest-board__columns" :class="{ 'is-single': viewedParticipantId !== 'all' }" :style="{ '--guest-column-count': columns.length || 1 }">
      <p v-if="!columns.length" class="guest-board__empty">Участников пока нет</p>
      <GuestColumn
        v-for="col in columns"
        :key="col.participant.id"
        :participant="col.participant"
        :items="col.items"
        :wide="viewedParticipantId !== 'all'"
        :labels="labels"
        @dismiss="dismiss"
      />
    </main>
  </div>
</template>

<style lang="sass" scoped>
@use './GuestBoard'

.guest-board__weekly
  padding: .6rem .85rem
  border: 1px solid var(--app-border)
  border-radius: .75rem
  background: var(--app-surface)
  color: var(--app-ink)

  summary
    cursor: pointer

  strong
    margin-inline-start: .5rem

  ul
    margin-block: .5rem 0
</style>
