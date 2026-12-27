<script setup lang="ts">
import { computed, ref, watch } from 'vue'

import { normalizeHex, readableInk } from '@/shared/lib'

import { COLOR_NAMES, PASTEL_COLORS, VIVID_COLOR_NAMES, VIVID_COLORS } from '../config'

const model = defineModel<string>({ required: true })

const palettes = [
  { title: 'Насыщенные', colors: VIVID_COLORS, names: VIVID_COLOR_NAMES },
  { title: 'Пастельные', colors: PASTEL_COLORS, names: COLOR_NAMES },
]

const selectedHex = computed(() => normalizeHex(model.value))
const isPreset = computed(() => palettes.some(({ colors }) => colors.some((color) => color.toLowerCase() === selectedHex.value)))
const customHex = computed(() => selectedHex.value ?? '#ffffff')
const hexText = ref(isPreset.value ? '' : model.value)
const hexError = ref(false)

watch(model, (value) => {
  if (normalizeHex(hexText.value) !== normalizeHex(value)) hexText.value = isPreset.value ? '' : value
  hexError.value = false
})

function pick(value: string): void {
  const hex = normalizeHex(value)
  if (hex) model.value = hex
}

function commitText(): void {
  if (hexText.value.trim() === '') {
    hexError.value = false
    return
  }
  const hex = normalizeHex(hexText.value)
  hexError.value = hex === null
  if (hex) {
    model.value = hex
    hexText.value = hex
  }
}
</script>

<template>
  <div class="color-swatches-field">
    <div class="color-swatches-field" role="radiogroup" aria-label="Цвет участника">
      <div v-for="palette in palettes" :key="palette.title" class="color-swatches__palette" role="group" :aria-label="palette.title">
        <span class="color-swatches__title" aria-hidden="true">{{ palette.title }}</span>
        <div class="color-swatches">
          <button
            v-for="color in palette.colors"
            :key="color"
            type="button"
            role="radio"
            class="color-swatches__item"
            :class="{ 'is-selected': selectedHex === color.toLowerCase() }"
            :style="{ '--aero-color': color, '--swatch-ink': readableInk(color) }"
            :aria-checked="selectedHex === color.toLowerCase()"
            :title="palette.names[color]"
            :aria-label="`Цвет: ${palette.names[color] ?? color}`"
            @click="model = color"
          >
            <i v-if="selectedHex === color.toLowerCase()" class="pi pi-check" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
    <label class="color-swatches__picker">
      <span
        class="color-swatches__item color-swatches__custom"
        :class="{ 'is-selected': !isPreset }"
        :style="{ '--aero-color': customHex, '--swatch-ink': readableInk(customHex) }"
      >
        <input
          class="color-swatches__native"
          type="color"
          :value="customHex"
          @input="pick(($event.target as HTMLInputElement).value)"
        >
        <i class="pi pi-palette" aria-hidden="true" />
      </span>
      <span>Выбрать свой цвет</span>
    </label>
    <label class="color-swatches__hex">
      <span>Свой цвет, HEX</span>
      <input
        v-model="hexText"
        type="text"
        inputmode="text"
        autocomplete="off"
        spellcheck="false"
        maxlength="7"
        placeholder="#A1B2C3"
        :aria-invalid="hexError"
        aria-describedby="color-hex-error"
        @change="commitText"
        @keydown.enter.prevent="commitText"
      >
    </label>
    <p v-if="hexError" id="color-hex-error" class="color-swatches__error" role="alert">Цвет в формате #A1B2C3</p>
  </div>
</template>

<style lang="sass" scoped>
@use './ColorSwatches'
</style>
