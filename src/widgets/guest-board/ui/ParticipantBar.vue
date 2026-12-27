<script setup lang="ts">
import type { Participant } from '@/entities/schedule'
import { richColor } from '@/shared/lib'
import { Avatar } from '@/shared/ui'

defineProps<{
  participants: Participant[]
  /** participant id or 'all' */
  selected: string
  labels: Record<string, string>
}>()

const emit = defineEmits<{
  select: [id: string]
}>()
</script>

<template>
  <nav class="participant-bar" :class="{ 'is-compact': participants.length > 6 }" aria-label="Участники">
    <button
      type="button"
      class="participant-bar__pill"
      :class="{ 'is-active': selected === 'all' }"
      :aria-pressed="selected === 'all'"
      @click="emit('select', 'all')"
    >
      Все
    </button>
    <button
      v-for="p in participants"
      :key="p.id"
      type="button"
      class="participant-bar__pill"
      :class="{ 'is-active': selected === p.id }"
      :aria-pressed="selected === p.id"
      :aria-label="p.name"
      :title="p.name"
      @click="emit('select', p.id)"
    >
      <Avatar :name="p.name" :color="richColor(p.color)" :src="p.avatar" :label="labels[p.id]" size="md" />
      <span class="participant-bar__name">{{ p.name }}</span>
    </button>
  </nav>
</template>

<style lang="sass" scoped>
@use './ParticipantBar'
</style>
