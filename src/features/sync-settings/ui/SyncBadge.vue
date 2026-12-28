<script setup lang="ts">
import { computed } from 'vue'

import { useSyncStore } from '@/entities/schedule'

defineProps<{
  /** dot only, label stays available to screen readers */
  compact?: boolean
}>()

const LABELS = {
  off: 'Без синхронизации',
  connecting: 'Подключение',
  online: 'На связи',
  offline: 'Нет связи',
  denied: 'Нет доступа',
} as const

const sync = useSyncStore()
const label = computed(() => LABELS[sync.status])
</script>

<template>
  <span class="sync-badge" :class="`is-${sync.status}`">
    <span class="sync-badge__status" role="status" :title="label">
      <span class="sync-badge__dot" aria-hidden="true" />
      <span class="sync-badge__label" :class="{ 'is-hidden': compact }">{{ label }}</span>
    </span>
    <button
      v-if="sync.canRetry"
      type="button"
      class="sync-badge__retry"
      :disabled="sync.retrying"
      aria-label="Повторить синхронизацию"
      title="Повторить синхронизацию"
      @click="sync.retryConnection()"
    >
      <i :class="sync.retrying ? 'pi pi-spinner' : 'pi pi-sync'" aria-hidden="true" />
    </button>
  </span>
</template>

<style lang="sass" scoped>
@use './SyncBadge'
</style>
