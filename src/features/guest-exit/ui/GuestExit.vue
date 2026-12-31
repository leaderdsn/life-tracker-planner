<script setup lang="ts">
import { computed, ref, useTemplateRef, watch } from 'vue'
import { useRouter } from 'vue-router'

import { roomError, useRoomStore } from '@/entities/room'
import { hashPin, useDeviceStore, useScheduleStore, verifyPin } from '@/entities/schedule'
import { env, ROUTE_NAMES, setGuestScreenLocked } from '@/shared/config'
import { AppDialog } from '@/shared/ui'

import PinKeypad from './PinKeypad.vue'

const router = useRouter()
const device = useDeviceStore()
const store = useScheduleStore()
const rooms = useRoomStore()
const cloud = Boolean(env.firebase)
const exitKeypad = useTemplateRef<{ clear: () => void }>('exitKeypad')
const pinHash = computed(() => store.settings.guestPinHash ?? (cloud ? null : store.settings.adminPinHash))
const pinMode = computed(() => Boolean(pinHash.value))
const pinHint = computed(() => (store.settings.guestPinHash
  ? 'Введите PIN гостевого экрана, чтобы вернуться к расписанию.'
  : 'Введите PIN администратора, чтобы вернуться к расписанию.'))

const dialogOpen = ref(false)
const credential = ref('')
const error = ref('')
const resetMessage = ref('')
const busy = ref(false)
const creatingPin = ref(false)
const firstPin = ref('')

function open() {
  creatingPin.value = false
  firstPin.value = ''
  credential.value = ''
  error.value = ''
  resetMessage.value = ''
  dialogOpen.value = true
}

function closeDialog() {
  if (!busy.value) dialogOpen.value = false
}

watch(dialogOpen, (open) => {
  if (open) return
  credential.value = ''
  error.value = ''
  exitKeypad.value?.clear()
})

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

async function leaveGuest() {
  if (document.fullscreenElement) await document.exitFullscreen?.().catch(() => undefined)
  setGuestScreenLocked(false)
  try { await router.replace({ name: ROUTE_NAMES.all }) }
  finally {
    if (router.currentRoute.value.name === ROUTE_NAMES.guest) setGuestScreenLocked(true)
  }
  dialogOpen.value = false
}

async function submit() {
  if (busy.value || !credential.value) return
  busy.value = true
  error.value = ''
  try {
    if (cloud) {
      await rooms.confirmAdminPassword(credential.value)
      creatingPin.value = true
      return
    } else {
      const hash = store.settings.adminPinHash
      if (device.role !== 'admin' || !hash || !(await verifyPin(credential.value, hash))) {
        error.value = 'Неверный PIN администратора'
        return
      }
    }
    await leaveGuest()
  } catch (reason) {
    error.value = roomError(reason)
  } finally {
    credential.value = ''
    busy.value = false
  }
}

async function submitPin(pin: string) {
  if (busy.value) return
  busy.value = true
  error.value = ''
  try {
    const hash = pinHash.value
    if (creatingPin.value && !hash && device.role === 'admin') {
      if (!firstPin.value) {
        firstPin.value = pin
        exitKeypad.value?.clear()
        return
      }
      if (firstPin.value !== pin) {
        firstPin.value = ''
        error.value = 'Коды не совпали. Введите новый PIN ещё раз.'
        exitKeypad.value?.clear()
        return
      }
      store.updateSettings({ guestPinHash: await hashPin(pin) })
      firstPin.value = ''
      await leaveGuest()
      return
    }
    if (!hash || device.role !== 'admin' || !(await verifyPin(pin, hash))) {
      error.value = store.settings.guestPinHash ? 'Неверный PIN' : 'Неверный PIN администратора'
      exitKeypad.value?.clear()
      return
    }
    await leaveGuest()
  } catch (reason) {
    error.value = roomError(reason)
  } finally {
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
    <div v-if="pinMode || creatingPin" class="guest-exit-pin">
      <p v-if="creatingPin && !pinMode" class="guest-exit-form__hint">{{ firstPin ? 'Повторите PIN для подтверждения.' : 'Придумайте PIN гостевого экрана из 4–6 цифр.' }}</p>
      <p v-else class="guest-exit-form__hint">{{ pinHint }}</p>
      <PinKeypad
        ref="exitKeypad"
        :keyboard="false"
        :error="error"
        :busy="busy"
        @submit="submitPin"
        @cancel="closeDialog"
      />
    </div>
    <form v-else class="guest-exit-form" @submit.prevent="submit">
      <p v-if="cloud" class="guest-exit-form__hint">Чтобы задать PIN гостевого экрана, подтвердите пароль администратора. При следующих выходах потребуется только PIN.</p>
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
        <Button type="button" label="Отмена" severity="secondary" variant="text" :disabled="busy" @click="closeDialog" />
        <Button type="submit" :label="cloud ? 'Задать PIN' : 'Выйти'" :loading="busy" :disabled="!credential" />
      </div>
    </form>
  </AppDialog>
</template>

<style lang="sass" scoped>
.guest-exit-button
  flex-shrink: 0
  border-radius: ds.$radius-full
  color: var(--app-ink)
  white-space: nowrap
  +ds.theme-surface

  :deep(.p-button-label)
    color: inherit

  &:hover
    +ds.theme-surface-hover

.transparent-panels .guest-exit-button
  height: min(3.5rem, 2.4em)
  padding: 0 min(1.25rem, 1em)
  border: 1px solid var(--app-on-board-soft)
  border-radius: ds.$radius-full
  background: var(--app-on-board-soft)
  color: var(--app-on-board)
  box-shadow: none
  font-size: clamp(.875rem, .85em, 1.35rem)
  white-space: nowrap
  transition: background ds.$transition-fast, border-color ds.$transition-fast, color ds.$transition-fast

  :deep(.p-button-icon),
  :deep(.p-button-label)
    color: inherit

  :deep(.p-button-icon)
    font-size: 1.1em

  &:not(:disabled):hover
    border-color: var(--app-on-board-hover)
    background: var(--app-on-board-hover)
    color: var(--app-on-board)

  &:focus-visible
    +ds.focus-ring

@container guest-top (max-width: 70em)
  .guest-exit-button
    justify-content: center
    width: 2.4rem
    height: 2.4rem
    padding: 0
    +ds.theme-surface
    border-radius: ds.$radius-full
    color: var(--app-ink-muted)

    :deep(.p-button-label)
      display: none

    :deep(.p-button-icon)
      margin: 0

    &:hover
      +ds.theme-surface-hover

  .transparent-panels .guest-exit-button
    width: min(3.5rem, 2.4em)
    padding: 0

.guest-exit-pin
  display: grid
  gap: .75rem

  > p
    margin: 0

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
