<script setup lang="ts">
import { computed, ref } from 'vue'

import { useDeviceStore } from '@/entities/schedule'
import { GuestExit } from '@/features/guest-exit'
import { GuestBoard } from '@/widgets/guest-board'

import { useGuestSession } from '../model/useGuestSession'

const { started, audioReady, fullscreen, start, enableAudio, toggleFullscreen } = useGuestSession()
const device = useDeviceStore()
const isAdmin = computed(() => device.role === 'admin')
const muteLabel = computed(() => (device.muted ? 'Включить звук' : 'Выключить звук'))
const MOTION_KEY = 'life-tracker:guest-alarm-motion'
const alarmMotion = ref(false)
const motionLabel = computed(() => (alarmMotion.value ? 'Отключить анимацию' : 'Включить анимацию'))
try { alarmMotion.value = localStorage.getItem(MOTION_KEY) === 'on' } catch { /* Storage may be disabled. */ }

function toggleAlarmMotion() {
  alarmMotion.value = !alarmMotion.value
  try { localStorage.setItem(MOTION_KEY, alarmMotion.value ? 'on' : 'system') } catch { /* Apply for this session. */ }
}
</script>

<template>
  <div class="guest-page">
    <GuestBoard :audio-enabled="audioReady" :class="{ 'guest-board--alarm-motion': alarmMotion }">
      <template #actions>
        <GuestExit />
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
          @click="device.toggleMuted()"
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

    <button v-if="!started" type="button" class="guest-page__start" @click="start">
      <i class="pi pi-play-circle guest-page__start-icon" aria-hidden="true" />
      <span class="guest-page__start-title">Нажмите, чтобы начать</span>
      <span class="guest-page__start-hint">Включим звук и полноэкранный режим</span>
    </button>
  </div>
</template>

<style lang="sass" scoped>
@use './GuestPage'
</style>
