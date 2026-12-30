<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'

import { roomError, useRoomStore } from '@/entities/room'

import OwnedRoomPicker from './OwnedRoomPicker.vue'
import ExpiredArchives from './ExpiredArchives.vue'

const rooms = useRoomStore()
const now = ref(Date.now())
const busy = ref(false)
const error = ref('')
const deadline = computed(() => rooms.archive?.expiresAt ?? 0)
const expired = computed(() => now.value >= deadline.value)
const deadlineText = computed(() => new Intl.DateTimeFormat('ru-RU', { dateStyle: 'long', timeStyle: 'short' }).format(deadline.value))
let timer: ReturnType<typeof setInterval> | undefined
onMounted(() => { timer = setInterval(() => { now.value = Date.now() }, 1000) })
onUnmounted(() => clearInterval(timer))

async function run(action: () => Promise<void>) {
  if (busy.value) return
  busy.value = true
  error.value = ''
  try { await action() }
  catch (reason) { error.value = roomError(reason) }
  finally { busy.value = false; now.value = Date.now() }
}
</script>

<template>
  <main class="archived-room">
    <h1>Комната в архиве</h1>
    <p v-if="expired">Срок восстановления истёк. Комната ожидает окончательного удаления.</p>
    <p v-else>Восстановить комнату можно до {{ deadlineText }}. После этого разработчик сможет удалить её вместе с расписанием и данными участников.</p>
    <p v-if="error" role="alert">{{ error }}</p>
    <div class="archived-room__actions">
      <Button v-if="!expired" label="Восстановить комнату" icon="pi pi-undo" :loading="busy" @click="run(() => rooms.restoreRoom())" />
      <Button label="Выйти" severity="secondary" :disabled="busy" @click="run(() => rooms.logout())" />
    </div>
    <details class="archived-room__rooms">
      <summary>Мои комнаты</summary>
      <OwnedRoomPicker />
    </details>
    <ExpiredArchives />
  </main>
</template>

<style lang="sass" scoped>
.archived-room
  width: min(100% - 2rem, 34rem)
  margin: clamp(2rem, 12vh, 8rem) auto
  padding: clamp(1.25rem, 4vw, 2rem)
  border: 1px solid var(--app-border)
  border-radius: 1rem
  background: var(--app-surface)
  color: var(--app-ink)

  h1
    margin-top: 0

  &__actions
    display: flex
    flex-wrap: wrap
    gap: .75rem

  &__rooms
    margin-top: 1rem

    summary
      margin-bottom: .75rem
      cursor: pointer
</style>
