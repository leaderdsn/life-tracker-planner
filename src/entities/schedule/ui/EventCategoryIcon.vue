<script setup lang="ts">
import { CATEGORY_LABELS } from '../config'
import type { EventCategory } from '../model/types'

defineProps<{ category: EventCategory }>()

const icons: Record<EventCategory, string> = {
  activity: 'pi-calendar',
  study: 'pi-book',
  routine: 'pi-clock',
  logistics: 'pi-car',
  work: 'pi-briefcase',
  leisure: 'pi-palette',
  sport: 'pi-bolt',
  health: 'pi-heart',
  household: 'pi-home',
}
</script>

<template>
  <span
    class="pi event-category-icon"
    :class="icons[category]"
    :title="`Категория: ${CATEGORY_LABELS[category]}`"
    role="img"
    :aria-label="`Категория: ${CATEGORY_LABELS[category]}`"
  />
</template>

<style lang="sass" scoped>
.event-category-icon
  flex: none
  color: var(--app-card-muted)
  font-size: .9em
</style>
