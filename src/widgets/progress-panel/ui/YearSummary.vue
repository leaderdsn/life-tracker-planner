<script setup lang="ts">
import { computed } from 'vue'

import { initialLabels, useScheduleStore } from '@/entities/schedule'
import type { Participant } from '@/entities/schedule'
import { Avatar } from '@/shared/ui'

import { summarizeYear } from '../model/yearSummary'

const props = defineProps<{
  year: number
  today: string
  participants: Participant[]
}>()

const store = useScheduleStore()
const labels = computed(() => initialLabels(store.sortedParticipants))
const results = computed(() => summarizeYear(props.year, props.today, store.events, store.completions, props.participants.map((p) => p.id)))
const rows = computed(() => props.participants.map((participant) => ({
  participant,
  stats: results.value.get(participant.id),
})))
</script>

<template>
  <section class="year-summary" aria-labelledby="year-summary-title">
    <h2 id="year-summary-title" class="year-summary__title">
      <i class="pi pi-star" aria-hidden="true" /> Итоги {{ year }} года
    </h2>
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
  </section>
</template>

<style lang="sass" scoped>
@use './YearSummary'
</style>
