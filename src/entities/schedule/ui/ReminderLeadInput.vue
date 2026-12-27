<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'

import { isReminderLead, reminderLeadError } from '../lib/validation'

const props = defineProps<{
  inputId: string
  label: string
  presets: number[]
  allowDefault?: boolean
  deferred?: boolean
}>()

const model = defineModel<number | null>({ required: true })
type Choice = number | 'default' | 'custom'

const custom = ref(false)
const text = ref('')
const invalid = ref(false)
const choice = computed<Choice>(() => {
  const value = model.value
  if (custom.value || (value !== null && !props.presets.includes(value))) return 'custom'
  return value ?? 'default'
})
const options = computed<{ label: string; value: Choice }[]>(() => [
  ...(props.allowDefault ? [{ label: 'Как в настройках', value: 'default' as const }] : []),
  ...props.presets.map((value) => ({ label: value === 0 ? 'В момент начала' : `За ${value} мин`, value })),
  { label: 'Своё время', value: 'custom' },
])
const customId = computed(() => `${props.inputId}-custom`)

watch(model, (value) => {
  text.value = choice.value === 'custom' && value !== null ? String(value) : ''
  invalid.value = false
}, { immediate: true })

function select(value: Choice) {
  invalid.value = false
  custom.value = value === 'custom'
  if (value === 'custom') {
    text.value = model.value !== null && !props.presets.includes(model.value) ? String(model.value) : ''
    void nextTick(() => document.getElementById(customId.value)?.focus())
  } else {
    text.value = ''
    model.value = value === 'default' ? null : value
  }
}

function commit(): boolean {
  if (choice.value !== 'custom') return true
  const input = text.value.trim()
  const value = Number(input)
  invalid.value = !/^\d+$/.test(input) || !isReminderLead(value)
  if (invalid.value) return false
  text.value = String(value)
  model.value = value
  return true
}

function onEnter(event: KeyboardEvent) {
  if (props.deferred) return
  event.preventDefault()
  commit()
}

defineExpose({ commit })
</script>

<template>
  <div class="reminder-lead">
    <label :for="inputId">{{ label }}</label>
    <Select
      :input-id="inputId"
      :model-value="choice"
      :options="options"
      option-label="label"
      option-value="value"
      fluid
      @update:model-value="select"
    />
    <template v-if="choice === 'custom'">
      <label :for="customId">Минут до начала</label>
      <div class="reminder-lead__input">
        <InputText
          :id="customId"
          v-model="text"
          inputmode="numeric"
          placeholder="Например, 120"
          :invalid="invalid"
          :aria-describedby="invalid ? `${customId}-error` : undefined"
          fluid
          @update:model-value="invalid = false"
          @keydown.enter="onEnter"
        />
        <Button v-if="!deferred" type="button" label="Применить" severity="secondary" @click="commit" />
      </div>
      <small v-if="invalid" :id="`${customId}-error`" class="reminder-lead__error" role="alert">{{ reminderLeadError }}</small>
    </template>
  </div>
</template>

<style lang="sass" scoped>
.reminder-lead
  display: grid
  gap: .45rem
  min-width: 0
  label
    font-weight: 600
  &__input
    display: flex
    gap: .5rem
    input
      min-width: 0
  &__error
    color: var(--p-red-500)
</style>
