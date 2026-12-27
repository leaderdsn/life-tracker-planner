<script setup lang="ts">
import { computed, ref, watch } from 'vue'

import { roomError, useRoomStore } from '@/entities/room'
import type { DeviceRequest, RoomAccount } from '@/entities/room'
import { useScheduleStore } from '@/entities/schedule'
import { useClipboard } from '@/shared/lib'

const rooms = useRoomStore()
const schedule = useScheduleStore()
const accounts = ref<Record<string, RoomAccount>>({})
const requests = ref<Record<string, DeviceRequest>>({})
const error = ref('')
const busy = ref('')
const code = computed(() => rooms.session?.room ?? '')
const { copy, copied } = useClipboard()

const devices = computed(() => Object.entries(requests.value).map(([id, request]) => {
  const account = Object.prototype.hasOwnProperty.call(accounts.value, request.login) ? accounts.value[request.login] : undefined
  const participant = account && account.directory.id === request.accountId ? schedule.participantById(account.participantId) : undefined
  return { id, request, account, participant }
}).sort((a, b) => Number(a.request.status === 'approved') - Number(b.request.status === 'approved') || b.request.at - a.request.at))

watch(code, (room, _, cleanup) => {
  if (!room || rooms.session?.role !== 'admin') return
  const onError = (reason: Error) => { error.value = roomError(reason) }
  const stopRequests = rooms.watchRequests((value) => { requests.value = value }, onError)
  const stopAccounts = rooms.watchAccounts((value) => { accounts.value = value }, onError)
  cleanup(() => { stopRequests(); stopAccounts() })
}, { immediate: true })

async function act(id: string, work: () => Promise<void>) {
  if (busy.value) return
  busy.value = id
  error.value = ''
  try { await work() } catch (reason) { error.value = roomError(reason) } finally { busy.value = '' }
}
</script>

<template>
  <section class="room-devices">
    <h3>Комната и устройства</h3>
    <p>Передайте участнику код комнаты, его логин и пароль, если он задан. Сверьте код устройства перед подтверждением.</p>
    <div class="room-actions">
      <InputText :model-value="code" aria-label="Код комнаты" readonly />
      <Button :label="copied ? 'Скопировано' : 'Копировать код'" severity="secondary" @click="copy(code)" />
    </div>
    <p v-if="!devices.length">Запросов и подтверждённых устройств пока нет.</p>
    <ul v-else>
      <li v-for="{ id, request, participant, account } in devices" :key="id">
        <strong>{{ participant?.name ?? request.login }} · {{ id.slice(-8) }}</strong>
        <span>{{ !participant ? 'Доступ недействителен' : request.status === 'pending' ? 'Ожидает подтверждения' : 'Подтверждено' }}</span>
        <div class="room-actions">
          <Button
            v-if="request.status === 'pending' && account && participant"
            label="Подтвердить"
            size="small"
            :disabled="!!busy"
            @click="act(id, () => rooms.approveDevice(id, request, account))"
          />
          <Button
            :label="request.status === 'pending' ? 'Отклонить' : 'Отозвать доступ'"
            severity="secondary"
            size="small"
            :disabled="!!busy"
            @click="act(id, () => rooms.removeDevice(id))"
          />
        </div>
      </li>
    </ul>
    <p v-if="error" role="alert">{{ error }}</p>
  </section>
</template>

<style lang="sass" scoped>
.room-devices, li
  display: grid
  gap: .5rem
.room-devices :is(h3, p, ul)
  margin: 0
.room-devices ul
  display: grid
  gap: .75rem
  list-style: none
  padding: 0
.room-actions
  display: flex
  gap: .5rem
  flex-wrap: wrap
</style>
