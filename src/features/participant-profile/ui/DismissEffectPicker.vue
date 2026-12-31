<script setup lang="ts">
import { ref, useId, watch } from 'vue'

import { useScheduleStore } from '@/entities/schedule'
import { dismissEffectLabels } from '@/shared/lib'
import type { Participant } from '@/entities/schedule'

type Option = NonNullable<Participant['dismissEffect']> | 'standard'

const props = defineProps<{ participant: Participant }>()
const store = useScheduleStore()
const id = useId()
const options = [
  { label: 'Стандартный', value: 'standard' },
  ...Object.entries(dismissEffectLabels).map(([value, label]) => ({ value: value as keyof typeof dismissEffectLabels, label })),
] as const
const pending = ref<Option>()
const error = ref('')
watch(() => props.participant.id, () => { error.value = ''; pending.value = undefined })

async function select(value: Option) {
  const participantId = props.participant.id
  pending.value = value
  error.value = ''
  try {
    const saved = await store.updateOwnProfile(participantId, { dismissEffect: value === 'standard' ? undefined : value })
    if (saved !== true) throw new Error(`Не удалось сохранить эффект. ${saved || 'Участник больше недоступен.'}`)
  } catch (reason) {
    if (participantId === props.participant.id) error.value = reason instanceof Error ? reason.message : 'Не удалось сохранить эффект'
  } finally {
    if (participantId === props.participant.id) pending.value = undefined
  }
}
</script>

<template>
  <fieldset class="dismiss-picker" :disabled="pending !== undefined">
    <legend>Эффект отключения напоминания</legend>
    <label v-for="option in options" :key="option.value">
      <input
        type="radio" :name="id" :value="option.value"
        :checked="(pending ?? participant.dismissEffect ?? 'standard') === option.value"
        @change="select(option.value)"
      >
      {{ option.label }}
    </label>
    <span v-if="error" role="alert">{{ error }}</span>
  </fieldset>
</template>

<style lang="sass" scoped>
.dismiss-picker
  display: grid
  gap: .5rem
  min-width: 0
  padding: 0
  margin: 1rem 0 0
  border: 0
  legend
    margin-bottom: .5rem
  label
    display: flex
    align-items: center
    gap: .5rem
    cursor: pointer
  input
    accent-color: var(--app-accent)
</style>
