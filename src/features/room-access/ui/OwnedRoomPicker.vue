<script setup lang="ts">
import { ref, useId } from 'vue'

import { roomError, useRoomStore } from '@/entities/room'

const rooms = useRoomStore()
const fieldId = useId()
const name = ref('')
const busy = ref(false)
const error = ref('')

function select(id: string) {
  error.value = ''
  try { rooms.switchOwnedRoom(id) }
  catch (reason) { error.value = roomError(reason) }
}

async function create() {
  if (busy.value || !name.value.trim()) return
  busy.value = true
  error.value = ''
  try { await rooms.createRoom(name.value); name.value = '' }
  catch (reason) {
    const code = (reason as { code?: string } | null)?.code
    error.value = code?.toLowerCase() === 'permission_denied' || code?.toLowerCase() === 'permission-denied'
      ? 'Firebase запретил создание комнаты. Проверьте, что в Realtime Database опубликованы актуальные правила с блоком ownedRooms.'
      : roomError(reason)
  }
  finally { busy.value = false }
}
</script>

<template>
  <div class="room-picker">
    <label :for="`${fieldId}-select`">Текущая комната</label>
    <Select
      :input-id="`${fieldId}-select`"
      :model-value="rooms.session?.room"
      :options="rooms.ownedRooms"
      :disabled="busy"
      option-label="name"
      option-value="id"
      fluid
      @update:model-value="select"
    />
    <form class="room-picker" @submit.prevent="create">
      <label :for="`${fieldId}-name`">Название новой комнаты</label>
      <InputText :id="`${fieldId}-name`" v-model="name" maxlength="60" required :disabled="busy" />
      <Button type="submit" label="Создать комнату" icon="pi pi-plus" :disabled="!name.trim()" :loading="busy" />
    </form>
    <p v-if="error" role="alert">{{ error }}</p>
  </div>
</template>

<style lang="sass" scoped>
.room-picker
  display: grid
  gap: .5rem

  p
    margin: 0
</style>
