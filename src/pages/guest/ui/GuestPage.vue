<script setup lang="ts">
import { computed, onScopeDispose, ref, useTemplateRef, watch } from 'vue'
import { useRouter } from 'vue-router'

import { useDeviceStore, useScheduleStore, verifyPin } from '@/entities/schedule'
import { GuestExit, PinKeypad } from '@/features/guest-exit'
import { GuestPlayback, useGuestProgram } from '@/features/guest-playback'
import { env, registerGuestScreen, ROUTE_NAMES } from '@/shared/config'
import { AppDialog } from '@/shared/ui'
import { GuestBoard } from '@/widgets/guest-board'

import { useGuestSession } from '../model/useGuestSession'

const { started, audioReady, fullscreen, start, enableAudio, toggleFullscreen } = useGuestSession()
onScopeDispose(registerGuestScreen())
const { program, roomId } = useGuestProgram()
const device = useDeviceStore()
const router = useRouter()
const store = useScheduleStore()
const isAdmin = computed(() => device.role === 'admin')
const muteLabel = computed(() => (device.muted ? 'Включить звук' : 'Выключить звук'))
const muteKeypad = useTemplateRef<{ clear: () => void }>('muteKeypad')
const muteDialogOpen = ref(false)
const muteError = ref('')
const muteBusy = ref(false)
const mutePinHash = computed(() => store.settings.guestPinHash ?? (env.firebase ? null : store.settings.adminPinHash))
const mutePinHint = computed(() => store.settings.guestPinHash
  ? 'Введите PIN гостевого экрана, чтобы отключить звук.'
  : 'Введите PIN администратора, чтобы отключить звук.')
const MOTION_KEY = 'life-tracker:guest-alarm-motion'
const alarmMotion = ref(false)
const motionLabel = computed(() => (alarmMotion.value ? 'Отключить анимацию' : 'Включить анимацию'))
try { alarmMotion.value = localStorage.getItem(MOTION_KEY) === 'on' } catch { /* Storage may be disabled. */ }

function toggleAlarmMotion() {
  alarmMotion.value = !alarmMotion.value
  try { localStorage.setItem(MOTION_KEY, alarmMotion.value ? 'on' : 'system') } catch { /* Apply for this session. */ }
}

function requestMuteToggle() {
  if (!isAdmin.value) return
  if (device.muted) {
    device.toggleMuted()
    return
  }
  muteError.value = ''
  muteDialogOpen.value = true
}

async function submitMutePin(pin: string) {
  const hash = mutePinHash.value
  if (!hash || !isAdmin.value || muteBusy.value || !muteDialogOpen.value) return
  const household = device.householdId
  muteBusy.value = true
  muteError.value = ''
  try {
    const verified = await verifyPin(pin, hash)
    if (!isAdmin.value || device.householdId !== household || mutePinHash.value !== hash || !muteDialogOpen.value) return
    if (verified) {
      if (!device.muted) device.toggleMuted()
      muteDialogOpen.value = false
      return
    }
    muteError.value = 'Неверный PIN'
    muteKeypad.value?.clear()
  } catch {
    muteError.value = 'Не удалось проверить PIN. Попробуйте ещё раз.'
    muteKeypad.value?.clear()
  } finally {
    muteBusy.value = false
  }
}

function closeMuteDialog() {
  if (!muteBusy.value) muteDialogOpen.value = false
}

async function leaveParticipantBoard() {
  if (!device.participantId) return
  if (document.fullscreenElement) await document.exitFullscreen?.().catch(() => undefined)
  await router.replace({ name: ROUTE_NAMES.participant, params: { id: device.participantId } })
}

watch(muteDialogOpen, (open) => {
  if (open) return
  muteError.value = ''
  muteKeypad.value?.clear()
})
</script>

<template>
  <div class="guest-page">
    <GuestBoard :audio-enabled="audioReady" :class="{ 'guest-board--alarm-motion': alarmMotion }">
      <template #actions>
        <Button v-if="store.isParticipant" label="К расписанию" icon="pi pi-arrow-left" size="small" @click="leaveParticipantBoard" />
        <GuestExit v-else />
        <Button
          v-if="started && !audioReady"
          class="guest-page__tool"
          label="Включить звук"
          icon="pi pi-volume-up"
          severity="secondary"
          size="small"
          aria-label="Включить звук"
          title="Включить звук"
          @click="enableAudio"
        />
        <Button
          v-if="started && audioReady && isAdmin"
          class="guest-page__tool"
          :label="muteLabel"
          :icon="device.muted ? 'pi pi-volume-off' : 'pi pi-volume-up'"
          :severity="device.muted ? 'primary' : 'secondary'"
          size="small"
          :aria-label="muteLabel"
          :title="muteLabel"
          :aria-pressed="device.muted"
          @click="requestMuteToggle"
        />
        <span v-if="started" class="guest-page__alarm-motion">
          <Button
            class="guest-page__tool"
            type="button"
            :label="motionLabel"
            :icon="alarmMotion ? 'pi pi-pause' : 'pi pi-play'"
            severity="secondary"
            size="small"
            :aria-label="motionLabel"
            :title="motionLabel"
            @click="toggleAlarmMotion"
          />
        </span>
        <button
          type="button"
          class="guest-page__fullscreen"
          :aria-label="fullscreen ? 'Выйти из полноэкранного режима' : 'Во весь экран'"
          @click="toggleFullscreen"
        >
          <i :class="fullscreen ? 'pi pi-window-minimize' : 'pi pi-window-maximize'" aria-hidden="true" />
        </button>
      </template>
    </GuestBoard>
    <GuestPlayback v-if="started" :key="roomId()" :program="program" :sound="audioReady && !device.muted" :volume="store.settings.alarmVolume" />

    <button v-if="!started" type="button" class="guest-page__start" @click="start">
      <i class="pi pi-play-circle guest-page__start-icon" aria-hidden="true" />
      <span class="guest-page__start-title">Нажмите, чтобы начать</span>
      <span class="guest-page__start-hint">Включим звук и полноэкранный режим</span>
    </button>

    <AppDialog v-model:visible="muteDialogOpen" header="Отключение звука" :busy="muteBusy">
      <div class="guest-page__mute-dialog">
        <p v-if="mutePinHash" class="guest-page__mute-hint">{{ mutePinHint }}</p>
        <p v-else class="guest-page__mute-hint">Чтобы отключать звук, сначала задайте PIN в разделе «Настройки → Гостевой экран».</p>
        <PinKeypad
          v-if="mutePinHash"
          ref="muteKeypad"
          :keyboard="false"
          :error="muteError"
          :busy="muteBusy"
          @submit="submitMutePin"
          @cancel="closeMuteDialog"
        />
      </div>
    </AppDialog>
  </div>
</template>

<style lang="sass" scoped>
@use './GuestPage'
</style>
