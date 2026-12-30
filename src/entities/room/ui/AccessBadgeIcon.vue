<script setup lang="ts">
import { ACCESS_BADGES } from '../model/accessBadges'
import type { AccessBadge } from '../model/accessBadges'

defineProps<{ badge: AccessBadge }>()
</script>

<template>
  <span
    class="access-badge"
    :class="{ 'access-badge--role': badge === 'admin' || badge === 'coadmin' }"
    :title="ACCESS_BADGES[badge].label"
    :aria-label="ACCESS_BADGES[badge].label"
    role="img"
  >
    <svg v-if="badge === 'admin'" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d="M3 8l4.5 3.5L12 5l4.5 6.5L21 8l-1.8 10H4.8L3 8Z" />
    </svg>
    <svg v-else-if="badge === 'coadmin'" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path fill-rule="evenodd" d="M12 3 5 6v5.5c0 4.2 2.8 7.8 7 9.5 4.2-1.7 7-5.3 7-9.5V6l-7-3ZM8 12l1.5-1.5 1.8 1.8 3.8-4 1.5 1.5-5.3 5.6L8 12Z" />
    </svg>
    <i v-else :class="ACCESS_BADGES[badge].icon" aria-hidden="true" />
  </span>
</template>

<style lang="sass" scoped>
.access-badge
  display: inline-grid
  flex: none
  place-items: center
  width: 1rem
  height: 1rem
  border: 1px solid rgb(255 255 255 / 45%)
  border-radius: 50%
  background: var(--access-badge-background, #dce8fa)
  color: var(--access-badge-ink, #23395a)

  &--role
    background: linear-gradient(145deg, #ffe08a, #d9961a)
    color: #3c2900
    box-shadow: 0 2px 6px rgb(0 0 0 / 22%), inset 0 1px 0 rgb(255 255 255 / 35%)

  svg
    width: .75rem
    height: .75rem
    fill: currentColor

  i
    font-size: .625rem
</style>
