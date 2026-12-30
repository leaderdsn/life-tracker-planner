<script setup lang="ts">
import { ref } from 'vue'

import { roomError, useRoomStore } from '@/entities/room'
import { AppDialog } from '@/shared/ui'

const rooms = useRoomStore()
type Entry = Awaited<ReturnType<typeof rooms.expiredArchives>>[number]
const entries = ref<Entry[] | null>(null)
const selected = ref<Entry | null>(null)
const confirmOpen = ref(false)
const busy = ref(false)
const error = ref('')
const format = new Intl.DateTimeFormat('ru-RU', { dateStyle: 'medium', timeStyle: 'short' })

async function load() {
  if (busy.value) return
  busy.value = true
  error.value = ''
  try { entries.value = await rooms.expiredArchives() }
  catch (reason) { error.value = roomError(reason) }
  finally { busy.value = false }
}

function confirm(entry: Entry) {
  selected.value = entry
  confirmOpen.value = true
}

async function purge() {
  if (!selected.value || busy.value) return
  const { id, ownerId } = selected.value
  busy.value = true
  error.value = ''
  try {
    await rooms.deleteExpiredArchive(id, ownerId)
    entries.value = entries.value?.filter((entry) => entry.id !== id) ?? []
    confirmOpen.value = false
  } catch (reason) {
    error.value = roomError(reason)
    confirmOpen.value = false
  } finally { busy.value = false }
}
</script>

<template>
  <section v-if="rooms.canManageArchives()" class="expired-archives" aria-label="Панель разработчика">
    <h3>Панель разработчика</h3>
    <Button label="Обновить список просроченных архивов" icon="pi pi-refresh" severity="secondary" :loading="busy" @click="load" />
    <p v-if="error" role="alert">{{ error }}</p>
    <p v-else-if="entries?.length === 0">Нет архивов, доступных для удаления.</p>
    <ul v-if="entries?.length">
      <li v-for="entry in entries" :key="entry.id">
        <div><strong>{{ entry.id }}</strong><br>В архиве с {{ format.format(entry.archivedAt) }}</div>
        <Button label="Удалить навсегда" severity="danger" outlined :disabled="busy" @click="confirm(entry)" />
      </li>
    </ul>
    <AppDialog v-model:visible="confirmOpen" header="Удалить комнату навсегда?" :busy="busy">
      <p>Данные комнаты {{ selected?.id }} будут удалены без возможности восстановления.</p>
      <template #footer>
        <Button label="Отмена" severity="secondary" :disabled="busy" @click="confirmOpen = false" />
        <Button label="Удалить навсегда" severity="danger" :loading="busy" @click="purge" />
      </template>
    </AppDialog>
  </section>
</template>

<style lang="sass" scoped>
.expired-archives
  margin-block-start: 1rem
  overflow-wrap: anywhere

  ul
    padding: 0
    list-style: none

  li
    display: flex
    flex-wrap: wrap
    align-items: center
    justify-content: space-between
    gap: .75rem
    margin-block: .75rem
</style>
