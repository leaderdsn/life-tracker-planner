<script setup lang="ts">
import { computed, ref, watch } from 'vue'

import { roomError, useRoomStore } from '@/entities/room'
import type { RoomAccount } from '@/entities/room'

const props = defineProps<{ participantId: string }>()
const rooms = useRoomStore()
const accounts = ref<Record<string, RoomAccount>>({})
const existing = computed(() => Object.entries(accounts.value).find(([, account]) => account.participantId === props.participantId))
const login = ref('')
const password = ref('')
const error = ref('')
const busy = ref(false)
const editing = ref(false)
const loaded = ref(false)

watch(() => rooms.session?.room, (room, _, cleanup) => {
  if (!room || rooms.session?.role !== 'admin') return
  cleanup(rooms.watchAccounts((value) => { accounts.value = value; loaded.value = true }, (reason) => { error.value = roomError(reason) }))
}, { immediate: true })

watch(() => props.participantId, () => { editing.value = false; password.value = ''; error.value = '' })

function begin() {
  login.value = existing.value?.[0] ?? ''
  password.value = ''
  error.value = ''
  editing.value = true
}

async function act(work: () => Promise<void>) {
  if (busy.value) return
  busy.value = true
  error.value = ''
  try { await work(); editing.value = false; password.value = '' }
  catch (reason) { error.value = roomError(reason) }
  finally { busy.value = false }
}
</script>

<template>
  <section class="participant-access" aria-label="Доступ в комнату">
    <h3>Доступ в комнату</h3>
    <p v-if="existing">
      Логин: <strong>{{ existing[0] }}</strong>. {{ existing[1].directory.email ? 'Пароль задан.' : 'Без пароля.' }}
    </p>
    <p v-else-if="loaded">Для профиля ещё не настроен вход.</p>
    <div v-if="loaded && !editing" class="access-actions">
      <Button :label="existing ? 'Изменить данные входа' : 'Настроить вход'" severity="secondary" @click="begin" />
      <Button
        v-if="existing"
        label="Отключить вход"
        severity="secondary"
        variant="text"
        :disabled="busy"
        @click="act(() => rooms.removeAccount(existing![0]))"
      />
    </div>
    <form v-if="editing" class="participant-access" @submit.prevent="act(() => rooms.saveAccount(participantId, login, password))">
      <label for="room-member-login">Логин</label>
      <InputText id="room-member-login" v-model="login" required autocomplete="off" />
      <label for="room-member-password">Новый пароль (необязательно)</label>
      <InputText id="room-member-password" v-model="password" type="password" autocomplete="new-password" />
      <small>Пустое поле включит вход без пароля. После сохранения устройства нужно подтвердить заново.</small>
      <div class="access-actions">
        <Button type="submit" label="Сохранить" :loading="busy" />
        <Button label="Отмена" severity="secondary" :disabled="busy" @click="editing = false; password = ''" />
      </div>
    </form>
    <p v-if="error" role="alert">{{ error }}</p>
  </section>
</template>

<style lang="sass" scoped>
.participant-access
  display: grid
  gap: .5rem
  :is(h3, p)
    margin: 0
.access-actions
  display: flex
  gap: .5rem
  flex-wrap: wrap
</style>
