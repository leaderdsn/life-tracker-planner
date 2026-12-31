<script setup lang="ts">
import { computed, onScopeDispose, ref, useTemplateRef, watch } from 'vue'
import { useRouter } from 'vue-router'

import { useDeviceStore, useScheduleStore, verifyPin } from '@/entities/schedule'
import { GuestExit, PinKeypad } from '@/features/guest-exit'
import { GuestPlayback, useGuestProgram } from '@/features/guest-playback'
import { env, registerGuestScreen, ROUTE_NAMES } from '@/shared/config'
import { yandexMusicPlayerUrl } from '@/shared/lib'
import { AppDialog } from '@/shared/ui'
import { GuestBoard } from '@/widgets/guest-board'

import { useGuestSession } from '../model/useGuestSession'

const { started, audioReady, fullscreen, start, enableAudio, toggleFullscreen } = useGuestSession()
onScopeDispose(registerGuestScreen())
const { program, roomId } = useGuestProgram()
const device = useDeviceStore()
const router = useRouter()
const store = useScheduleStore()
const musicUrl = computed(() => started.value && store.settings.guestMusicEnabled && !device.muted
  ? yandexMusicPlayerUrl(store.settings.guestMusicUrl) : '')
const musicOpen = ref(false)
const musicLoaded = ref(false)
function closeMusic() {
  musicOpen.value = false
  musicLoaded.value = false
}
function toggleMusic() {
  if (musicLoaded.value) {
    musicOpen.value = !musicOpen.value
  } else if (musicUrl.value) {
    pinError.value = ''
    pinAction.value = 'music'
  }
}
const isAdmin = computed(() => device.role === 'admin')
const muteLabel = computed(() => (device.muted ? 'Включить звук' : 'Выключить звук'))
type PinAction = 'mute' | 'fullscreen' | 'music'
const pinKeypad = useTemplateRef<{ clear: () => void }>('pinKeypad')
const pinAction = ref<PinAction | null>(null)
const pinError = ref('')
const pinBusy = ref(false)
const pinHash = computed(() => store.settings.guestPinHash ?? (env.firebase ? null : store.settings.adminPinHash))
const pinDialogOpen = computed({
  get: () => pinAction.value !== null,
  set: (open) => {
    if (!open && !pinBusy.value) pinAction.value = null
  },
})
watch([roomId, musicUrl], () => {
  closeMusic()
  if (pinAction.value === 'music') pinAction.value = null
})
const pinPrompts = {
  fullscreen: { header: 'Выход из полноэкранного режима', goal: 'выйти из полноэкранного режима' },
  mute: { header: 'Отключение звука', goal: 'отключить звук' },
  music: { header: 'Включение музыки', goal: 'включить музыку' },
}
const pinDialogHeader = computed(() => pinAction.value ? pinPrompts[pinAction.value].header : '')
const pinDialogHint = computed(() => {
  if (!pinAction.value) return ''
  const { goal } = pinPrompts[pinAction.value]
  if (!pinHash.value) return `Чтобы ${goal}, сначала задайте PIN в разделе «Настройки → Гостевой экран».`
  return store.settings.guestPinHash
    ? `Введите PIN гостевого экрана, чтобы ${goal}.`
    : `Введите PIN администратора, чтобы ${goal}.`
})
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
  pinError.value = ''
  pinAction.value = 'mute'
}

function requestFullscreenToggle() {
  if (!document.fullscreenElement) {
    void toggleFullscreen()
    return
  }
  pinError.value = ''
  pinAction.value = 'fullscreen'
}

async function submitPin(pin: string) {
  const action = pinAction.value
  const hash = pinHash.value
  if (!action || !hash || pinBusy.value || (action === 'mute' && !isAdmin.value)) return
  const household = device.householdId
  pinBusy.value = true
  pinError.value = ''
  try {
    const verified = await verifyPin(pin, hash)
    if (pinAction.value !== action || device.householdId !== household || pinHash.value !== hash) return
    if (verified) {
      pinAction.value = null
      if (action === 'mute') {
        if (!device.muted) device.toggleMuted()
      } else if (action === 'music') {
        if (musicUrl.value) {
          musicLoaded.value = true
          musicOpen.value = true
        }
      } else if (document.fullscreenElement) {
        await toggleFullscreen()
      }
      return
    }
    pinError.value = 'Неверный PIN'
    pinKeypad.value?.clear()
  } catch {
    pinError.value = 'Не удалось проверить PIN. Попробуйте ещё раз.'
    pinKeypad.value?.clear()
  } finally {
    pinBusy.value = false
  }
}

function closePinDialog() {
  if (!pinBusy.value) pinAction.value = null
}

async function leaveParticipantBoard() {
  if (!device.participantId) return
  if (document.fullscreenElement) await document.exitFullscreen?.().catch(() => undefined)
  await router.replace({ name: ROUTE_NAMES.participant, params: { id: device.participantId } })
}

watch(pinAction, (action) => {
  if (action) return
  pinError.value = ''
  pinKeypad.value?.clear()
})
</script>

<template>
  <div class="guest-page">
    <GuestBoard :audio-enabled="audioReady" :class="{ 'guest-board--alarm-motion': alarmMotion }">
      <template #actions>
        <Button
          v-if="store.isParticipant"
          class="guest-page__tool"
          label="К расписанию"
          icon="pi pi-arrow-left"
          size="small"
          @click="leaveParticipantBoard"
        />
        <GuestExit v-else />
        <Button
          v-if="musicUrl" type="button" class="guest-page__tool" label="Музыка" icon="pi pi-headphones"
          severity="secondary" size="small" aria-label="Яндекс Музыка" title="Яндекс Музыка"
          :aria-expanded="musicOpen" @click="toggleMusic"
        />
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
          :class="{ 'is-active': device.muted }"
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
          @click="requestFullscreenToggle"
        >
          <i :class="fullscreen ? 'pi pi-window-minimize' : 'pi pi-window-maximize'" aria-hidden="true" />
        </button>
      </template>
    </GuestBoard>
    <section v-if="musicUrl && musicLoaded" v-show="musicOpen" class="guest-page__music" aria-label="Яндекс Музыка">
      <header>
        <strong>Яндекс Музыка</strong>
        <Button
          type="button" icon="pi pi-minus" aria-label="Свернуть плеер" title="Свернуть плеер"
          severity="secondary" size="small" @click="musicOpen = false"
        />
        <Button
          type="button" icon="pi pi-times" aria-label="Закрыть и остановить музыку" title="Закрыть и остановить музыку"
          severity="secondary" size="small" @click="closeMusic"
        />
      </header>
      <iframe :src="musicUrl" title="Плеер Яндекс Музыки" referrerpolicy="strict-origin-when-cross-origin" />
    </section>
    <GuestPlayback v-if="started" :key="roomId()" :program="program" :sound="audioReady && !device.muted" :volume="store.settings.alarmVolume" />

    <button v-if="!started" type="button" class="guest-page__start" @click="start">
      <i class="pi pi-play-circle guest-page__start-icon" aria-hidden="true" />
      <span class="guest-page__start-title">Нажмите, чтобы начать</span>
      <span class="guest-page__start-hint">Включим звук и полноэкранный режим</span>
    </button>

    <AppDialog v-model:visible="pinDialogOpen" :header="pinDialogHeader" :busy="pinBusy">
      <div class="guest-page__pin-dialog">
        <p class="guest-page__pin-hint">{{ pinDialogHint }}</p>
        <PinKeypad
          v-if="pinHash"
          ref="pinKeypad"
          :keyboard="false"
          :error="pinError"
          :busy="pinBusy"
          @submit="submitPin"
          @cancel="closePinDialog"
        />
      </div>
    </AppDialog>
  </div>
</template>

<style lang="sass" scoped>
@use './GuestPage'
</style>
