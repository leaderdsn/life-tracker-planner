<script setup lang="ts">
import { ref } from 'vue'
import { useRouter } from 'vue-router'

import { roomError, useRoomStore } from '@/entities/room'
import { useDeviceStore, useScheduleStore, verifyPin } from '@/entities/schedule'
import { env, ROUTE_NAMES, setGuestScreenLocked } from '@/shared/config'
import { AppDialog } from '@/shared/ui'

const router = useRouter()
const device = useDeviceStore()
const store = useScheduleStore()
const rooms = useRoomStore()
const cloud = Boolean(env.firebase)

const dialogOpen = ref(false)
const credential = ref('')
const error = ref('')
const resetMessage = ref('')
const busy = ref(false)

function open() {
  credential.value = ''
  error.value = ''
  resetMessage.value = ''
  dialogOpen.value = true
}

async function resetPassword() {
  const session = rooms.session
  if (!cloud || busy.value || session?.role !== 'admin') return
  busy.value = true
  error.value = ''
  resetMessage.value = ''
  try {
    await rooms.resetAdminPassword(session.email)
    resetMessage.value = 'Письмо отправлено. После смены пароля вернитесь сюда и введите новый пароль.'
  } catch (reason) {
    error.value = roomError(reason)
  } finally {
    busy.value = false
  }
}

async function submit() {
  if (busy.value || !credential.value) return
  busy.value = true
  error.value = ''
  try {
    if (cloud) {
      await rooms.confirmAdminPassword(credential.value)
    } else {
      const hash = store.settings.adminPinHash
      if (device.role !== 'admin' || !hash || !(await verifyPin(credential.value, hash))) {
        error.value = 'Неверный PIN администратора'
        return
      }
    }
    if (document.fullscreenElement) await document.exitFullscreen?.().catch(() => undefined)
    setGuestScreenLocked(false)
    try { await router.replace({ name: ROUTE_NAMES.all }) }
    finally {
      if (router.currentRoute.value.name === ROUTE_NAMES.guest) setGuestScreenLocked(true)
    }
    dialogOpen.value = false
  } catch (reason) {
    error.value = roomError(reason)
  } finally {
    credential.value = ''
    busy.value = false
  }
}
</script>

<template>
  <Button
    class="guest-exit-button"
    type="button"
    label="К расписанию"
    icon="pi pi-lock"
    severity="secondary"
    variant="text"
    aria-label="К расписанию"
    title="К расписанию"
    @click="open"
  />
  <AppDialog v-model:visible="dialogOpen" header="Выход с гостевого экрана" :busy="busy">
    <form class="guest-exit-form" @submit.prevent="submit">
      <p v-if="cloud" class="guest-exit-form__hint">Введите пароль, с которым вы вошли в аккаунт администратора. Отдельный PIN не нужен.</p>
      <label for="guest-exit-credential">{{ cloud ? 'Пароль администратора' : 'PIN администратора' }}</label>
      <InputText
        id="guest-exit-credential"
        v-model="credential"
        type="password"
        :inputmode="cloud ? undefined : 'numeric'"
        :autocomplete="cloud ? 'current-password' : 'off'"
        :maxlength="cloud ? undefined : '6'"
        :invalid="Boolean(error)"
        :aria-describedby="error ? 'guest-exit-error' : undefined"
        :disabled="busy"
        autofocus
        fluid
      />
      <p v-if="error" id="guest-exit-error" role="alert">{{ error }}</p>
      <p v-if="resetMessage" class="guest-exit-form__hint" role="status">{{ resetMessage }}</p>
      <div class="guest-exit-form__actions">
        <Button v-if="cloud" type="button" label="Забыли пароль?" severity="secondary" variant="text" :disabled="busy" @click="resetPassword" />
        <Button type="button" label="Отмена" severity="secondary" variant="text" :disabled="busy" @click="dialogOpen = false" />
        <Button type="submit" label="Выйти" :loading="busy" :disabled="!credential" />
      </div>
    </form>
  </AppDialog>
</template>

<style lang="sass" scoped>
.guest-exit-button
  flex-shrink: 0
  color: var(--app-on-board)
  white-space: nowrap

  :deep(.p-button-label)
    color: inherit

  &:hover
    background: rgb(255 255 255 / 16%)
    color: #fff

@container guest-top (max-width: 70em)
  .guest-exit-button
    justify-content: center
    width: 2.4rem
    height: 2.4rem
    padding: 0
    border: 1px solid var(--app-border)
    border-radius: ds.$radius-full
    background: var(--app-surface)
    color: var(--app-ink-muted)

    :deep(.p-button-label)
      display: none

    :deep(.p-button-icon)
      margin: 0

    &:hover
      background: var(--app-surface-muted)
      color: var(--app-ink)

.guest-exit-form
  display: grid
  gap: .75rem

  > p
    margin: 0

  [role="alert"]
    color: var(--app-conflict)

  &__hint
    color: var(--app-ink-muted)
    font-size: .875rem

  &__actions
    display: flex
    flex-wrap: wrap
    justify-content: flex-end
    gap: .5rem
</style>
