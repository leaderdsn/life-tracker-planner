<script setup lang="ts">
import { computed } from 'vue'

import { initialLabels, useChipState, useScheduleStore } from '@/entities/schedule'
import { parseIsoDate } from '@/shared/lib'
import { Avatar } from '@/shared/ui'

import { useYearSummaryCollapsed } from '../model/useSectionCollapsed'
import { summarizeYear, yearForSummary } from '../model/yearSummary'

const props = defineProps<{
  participantId: string
}>()

const store = useScheduleStore()
const { todayIso } = useChipState()
const { collapsed, toggle } = useYearSummaryCollapsed()
const collapseLabel = computed(() => (collapsed.value ? 'Развернуть итоги года' : 'Свернуть итоги года'))

const labels = computed(() => initialLabels(store.sortedParticipants))
const participants = computed(() => {
  if (store.isParticipant) return store.ownParticipant ? [store.ownParticipant] : []
  if (!store.isAdmin) return []
  return props.participantId === 'all'
    ? store.sortedParticipants
    : store.sortedParticipants.filter((p) => p.id === props.participantId)
})
const year = computed(() => yearForSummary(parseIsoDate(todayIso.value)))
const results = computed(() => year.value === null
  ? null
  : summarizeYear(year.value, todayIso.value, store.events, store.completions, participants.value.map((p) => p.id)))
const rows = computed(() => {
  const stats = results.value
  if (!stats) return []
  return participants.value.map((participant) => ({
    participant,
    stats: stats.get(participant.id),
  }))
})
const visible = computed(() => year.value !== null && participants.value.length > 0)
</script>

<template>
  <section v-if="visible" class="year-summary" :class="{ 'is-collapsed': collapsed }" aria-labelledby="year-summary-title">
    <header class="year-summary__head">
      <h2 id="year-summary-title" class="year-summary__title">
        <i class="pi pi-star" aria-hidden="true" /> Итоги {{ year }} года
      </h2>
      <button
        type="button"
        class="year-summary__toggle"
        :title="collapseLabel"
        :aria-label="collapseLabel"
        :aria-expanded="!collapsed"
        aria-controls="year-summary-body"
        @click="toggle"
      >
        <i class="pi" :class="collapsed ? 'pi-chevron-down' : 'pi-chevron-up'" aria-hidden="true" />
      </button>
    </header>
    <div v-show="!collapsed" id="year-summary-body" class="year-summary__body">
      <p class="year-summary__intro">По сохранённым отметкам о занятиях.</p>
      <ul class="year-summary__cards">
        <li v-for="{ participant, stats } in rows" :key="participant.id" class="year-summary__card">
          <h3 class="year-summary__name">
            <Avatar :name="participant.name" :color="participant.color" :src="participant.avatar" :label="labels[participant.id]" />
            {{ participant.name }}
          </h3>
          <dl v-if="stats && (stats.done || stats.skipped)" class="year-summary__stats">
            <div><dt>Выполнено</dt><dd>{{ stats.done }}</dd></div>
            <div><dt>Не выполнено</dt><dd>{{ stats.skipped }}</dd></div>
            <div><dt>Дней с выполненными занятиями</dt><dd>{{ stats.days }}</dd></div>
          </dl>
          <p v-else class="year-summary__empty">За этот год пока нет отметок.</p>
        </li>
      </ul>
    </div>
  </section>
</template>

<style lang="sass" scoped>
@use './YearSummary'
</style>
