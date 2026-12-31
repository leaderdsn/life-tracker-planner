<script setup lang="ts">
import { nextTick, onScopeDispose, ref, useId, watch } from 'vue'

import { GuestEventCard, useDeviceStore, useScheduleStore } from '@/entities/schedule'
import { createEffectDraw, dismissEffectLabels, playOnce } from '@/shared/lib'
import type { Participant } from '@/entities/schedule'

type Option = NonNullable<Participant['dismissEffect']> | 'standard'

const props = defineProps<{ participant: Participant }>()
const store = useScheduleStore()
const device = useDeviceStore()
const id = useId()
const options = [
  { label: 'Стандартный', value: 'standard' },
  { label: 'Случайный', value: 'random' },
  ...Object.entries(dismissEffectLabels).map(([value, label]) => ({ value: value as keyof typeof dismissEffectLabels, label })),
] as const
const pending = ref<Option>()
const error = ref('')
const preview = ref<HTMLElement>()
const previewId = ref(0)
const drawPreviewEffect = createEffectDraw()
const previewChoice = ref<Exclude<Option, 'random'>>()
const seen = ref(false)
let stopSound: (() => void) | undefined

function resetPreview() {
  stopSound?.()
  stopSound = undefined
  previewId.value++
  previewChoice.value = undefined
  seen.value = false
}

onScopeDispose(resetPreview)
watch(() => props.participant.id, () => { error.value = ''; pending.value = undefined; resetPreview() })

async function demonstrate(choice: Option) {
  resetPreview()
  const effect = choice === 'random' ? drawPreviewEffect() : choice
  previewChoice.value = effect
  const run = previewId.value
  if (effect !== 'standard' && store.settings.sound && !device.muted) {
    stopSound = playOnce(effect, store.settings.alarmVolume)
  }
  await nextTick()
  if (run !== previewId.value || !preview.value) return
  preview.value.scrollIntoView?.({ block: 'nearest', behavior: 'instant' })
  preview.value.querySelector('button')?.click()
}

async function select(value: Option) {
  const participantId = props.participant.id
  pending.value = value
  error.value = ''
  void demonstrate(value)
  try {
    const saved = await store.updateOwnProfile(participantId, { dismissEffect: value === 'standard' ? undefined : value })
    if (saved !== true) throw new Error(`Не удалось сохранить эффект. ${saved || 'Участник больше недоступен.'}`)
  } catch (reason) {
    if (participantId === props.participant.id) {
      error.value = reason instanceof Error ? reason.message : 'Не удалось сохранить эффект'
      resetPreview()
    }
  } finally {
    if (participantId === props.participant.id) pending.value = undefined
  }
}
</script>

<template>
  <fieldset class="dismiss-picker">
    <legend>Эффект отключения напоминания</legend>
    <div class="dismiss-picker__choices">
      <label v-for="option in options" :key="option.value">
        <input
          type="radio" :name="id" :value="option.value"
          :disabled="pending !== undefined"
          :checked="(pending ?? participant.dismissEffect ?? 'standard') === option.value"
          @change="select(option.value)"
        >
        {{ option.label }}
      </label>
    </div>
    <button class="dismiss-picker__replay" type="button" @click="demonstrate(pending ?? participant.dismissEffect ?? 'standard')">
      <i class="pi pi-play" aria-hidden="true" />
      {{ previewChoice ? 'Повторить демонстрацию' : 'Посмотреть эффект' }}
    </button>
    <div v-if="previewChoice" ref="preview" class="dismiss-picker__preview">
      <GuestEventCard
        :key="previewId" title="Пример напоминания" time="09:00" category="activity" status="upcoming"
        :participants="[participant]" :effect="previewChoice === 'standard' ? undefined : previewChoice"
        :ringing="!seen" :seen="seen" @dismiss="seen = true"
      />
    </div>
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
  &__choices
    display: grid
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 12rem), 1fr))
    gap: .55rem .9rem
  &__replay
    justify-self: start
    display: inline-flex
    gap: .5rem
    align-items: center
    margin-top: .35rem
    padding: .5rem .85rem
    color: var(--app-ink)
    background: var(--app-surface)
    border: 1px solid var(--app-card-muted)
    border-radius: .65rem
    font: inherit
    cursor: pointer
  &__preview
    min-height: 5.5em
  label
    display: flex
    align-items: center
    gap: .5rem
    cursor: pointer
  input
    accent-color: var(--app-accent)
</style>
