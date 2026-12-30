<script setup lang="ts">
import { useId } from 'vue'

import { useLegendSections } from '../model/useLegendSections'

defineProps<{ section: string; title: string }>()

const id = useId()
const { isOpen, toggle } = useLegendSections()
</script>

<template>
  <section class="legend__group" :aria-labelledby="`${id}-title`">
    <h3 class="legend-section__heading">
      <button
        :id="`${id}-title`"
        type="button"
        class="legend-section__toggle"
        :aria-expanded="isOpen(section)"
        :aria-controls="`${id}-body`"
        @click="toggle(section)"
      >
        {{ title }}
        <i :class="isOpen(section) ? 'pi pi-chevron-up' : 'pi pi-chevron-down'" aria-hidden="true" />
      </button>
    </h3>
    <div v-show="isOpen(section)" :id="`${id}-body`" class="legend-section__body">
      <slot />
    </div>
  </section>
</template>

<style lang="sass" scoped>
.legend-section
  &__heading
    margin: 0

  &__toggle
    +ds.section-label
    display: flex
    align-items: center
    justify-content: space-between
    gap: ds.$space-2
    width: 100%
    padding: .2rem 0
    border: 0
    border-radius: ds.$radius-sm
    background: transparent
    text-align: left
    cursor: pointer

    &:focus-visible
      +ds.focus-ring

    i
      font-size: .75rem

  &__body
    padding-top: ds.$space-2
</style>
