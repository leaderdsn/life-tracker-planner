<script setup lang="ts">
import { ref, watch } from 'vue'

import countdownUrl from './countdown-ru.wav?url'
import { nextNewYear } from './program'
import type { Program } from './program'

const props = defineProps<{ sound: boolean; volume: number; program: Program | null; preview?: boolean; previewNewYear?: boolean }>()
const emit = defineEmits<{ finished: [] }>()
const count = ref<number | null>(null)
const greeting = ref(false)
const retry = ref(false)
const musicPlaying = ref(false)
let player: HTMLAudioElement | undefined
let narration: HTMLAudioElement | undefined
const words = ['ноль', 'один', 'два', 'три', 'четыре', 'пять', 'шесть', 'семь', 'восемь', 'девять', 'десять']

function russianVoice() {
  const voices = window.speechSynthesis?.getVoices?.().filter((voice) => /^ru(?:[-_]|$)/i.test(voice.lang)) ?? []
  return voices.find((voice) => /natural|neural|premium|естествен/i.test(voice.name))
    ?? voices.find((voice) => /enhanced|улучшен/i.test(voice.name))
    ?? voices.find((voice) => voice.default)
    ?? voices[0]
}

async function play() {
  const audio = player
  if (!audio || !props.sound) return
  try { await audio.play(); retry.value = false }
  catch { if (player === audio) retry.value = true }
}

watch(() => [props.sound, props.volume] as const, ([enabled, volume]) => {
  if (narration) { narration.muted = !enabled; narration.volume = volume }
  if (player) { player.muted = !enabled; player.volume = volume }
  if (!enabled && count.value !== null) window.speechSynthesis?.cancel()
})

watch(() => props.program, (item, _, cleanup) => {
  count.value = null
  retry.value = false
  greeting.value = false
  const now = Date.now()
  // Browsers may populate the voice list asynchronously after the first request.
  let voice = russianVoice()
  let customTime = item && item.at > now ? item.at : Infinity
  let target = props.preview ? customTime : Math.min(customTime, nextNewYear(now))
  const audio = Number.isFinite(customTime) && item?.audio ? new Audio(item.audio) : undefined
  player = audio
  if (audio) { audio.preload = 'auto'; audio.volume = props.volume; audio.muted = !props.sound }
  if (audio) {
    audio.onplaying = () => { musicPlaying.value = true }
    audio.onpause = audio.onwaiting = audio.onerror = () => { musicPlaying.value = false }
    audio.onended = () => {
      musicPlaying.value = false
      if (props.preview) emit('finished')
    }
  }
  const track = new Audio(countdownUrl)
  track.preload = 'auto'
  narration = track
  let startedVoice = false
  let active = true
  let fallback = false
  function speak(seconds: number) {
    if (!active || count.value !== seconds || !props.sound || !window.speechSynthesis || typeof SpeechSynthesisUtterance === 'undefined') return
    voice ??= russianVoice()
    const word = new SpeechSynthesisUtterance(words[seconds])
    word.lang = 'ru-RU'
    if (voice) word.voice = voice
    word.rate = 0.96
    word.volume = props.volume
    if (window.speechSynthesis.pending || window.speechSynthesis.speaking) window.speechSynthesis.cancel()
    window.speechSynthesis.speak(word)
  }
  let timer: ReturnType<typeof setTimeout>
  let hide: ReturnType<typeof setTimeout>
  function tick() {
    clearTimeout(timer)
    const remaining = target - Date.now()
    const seconds = Math.ceil(remaining / 1000)
    const scheduled = target === customTime
    const length = scheduled && item ? item.seconds : 10
    if (remaining <= 0) {
      if (startedVoice) track.pause()
      startedVoice = false
      if (remaining > -2000) {
        window.speechSynthesis?.cancel()
        greeting.value = props.preview ? !!props.previewNewYear : target === new Date(new Date(target).getFullYear(), 0, 1).getTime()
        if (scheduled) void play()
        hide = setTimeout(() => {
          greeting.value = false
          if (props.preview && !audio) emit('finished')
        }, 5000)
      }
      if (scheduled) customTime = Infinity
      target = Math.min(customTime, nextNewYear(Date.now()))
      count.value = null
      voice = undefined
    } else if (seconds <= length && count.value !== seconds) {
      count.value = seconds
      if (fallback) speak(seconds)
      else if (props.sound && !startedVoice) {
        startedVoice = true
        track.volume = props.volume
        track.currentTime = Math.max(0, 10 - remaining / 1000)
        void track.play().catch(() => {
          fallback = true
          if (count.value !== null) speak(count.value)
        })
      }
    }
    const before = target - Date.now()
    const delay = before > length * 1000 ? before - length * 1000 : before % 1000 || 1000
    timer = setTimeout(tick, Math.max(1, Math.min(60000, delay)))
  }
  tick()
  document.addEventListener('visibilitychange', tick)
  cleanup(() => {
    active = false
    narration = undefined
    track.pause()
    track.removeAttribute('src')
    track.load()
    clearTimeout(timer)
    clearTimeout(hide)
    document.removeEventListener('visibilitychange', tick)
    if (count.value !== null) window.speechSynthesis?.cancel()
    musicPlaying.value = false
    if (audio) { audio.onplaying = audio.onpause = audio.onwaiting = audio.onerror = audio.onended = null; audio.pause(); audio.removeAttribute('src'); audio.load() }
    player = undefined
  })
}, { immediate: true })
</script>

<template>
  <div v-if="musicPlaying && program?.fireworks !== false" class="guest-fireworks" aria-hidden="true">
    <div v-for="burst in 4" :key="burst" class="guest-fireworks__burst">
      <i v-for="ray in 32" :key="ray" :style="{ '--angle': ray * 11.25 + 'deg' }" />
    </div>
  </div>
  <div v-if="count !== null || greeting || preview || (retry && sound)" class="guest-countdown" role="status">
    <strong v-if="count !== null">{{ count }}</strong>
    <span v-if="greeting">С Новым годом!</span>
    <Button v-if="retry && sound" label="Включить музыку" @click="play" />
    <Button v-if="retry && sound && !preview" label="Закрыть" variant="text" @click="retry = false" />
  </div>
</template>

<style lang="sass" scoped>
.guest-fireworks
  position: fixed
  inset: 0
  z-index: 101
  pointer-events: none
  overflow: hidden
  --radius: clamp(3rem, 16vmin, 12rem)
  &__burst
    position: absolute
    left: 18%
    top: 28%
    --hue: 32deg
    --period: 4.1s
    --delay: -.35s
    &:nth-child(2)
      left: 79%
      top: 32%
      --hue: 318deg
      --period: 4.7s
      --delay: -2.1s
    &:nth-child(3)
      left: 60%
      top: 71%
      --hue: 187deg
      --period: 3.9s
      --delay: -1.2s
    &:nth-child(4)
      left: 30%
      top: 65%
      --hue: 265deg
      --period: 5.2s
      --delay: -2.8s
    i
      position: absolute
      width: clamp(2px, .4vmin, 4px)
      height: clamp(8px, 2vmin, 16px)
      border-radius: 100%
      color: hsl(var(--hue) 100% 70%)
      background: linear-gradient(white, currentColor 32%, transparent)
      filter: drop-shadow(0 0 3px currentColor)
      animation: guest-spark var(--period) ease-out var(--delay) infinite both
      &::after
        content: ''
        position: absolute
        inset: 130% 0 auto
        height: 3px
        border-radius: 50%
        background: currentColor
        box-shadow: 0 7px 1px currentColor
      &:nth-child(even)
        --radius: clamp(1.8rem, 9vmin, 7rem)
        color: hsl(calc(var(--hue) + 82deg) 100% 73%)
      &:nth-child(3n)
        color: #ffe295
@keyframes guest-spark
  0%, 62%, 100%
    opacity: 0
  0%
    transform: rotate(var(--angle)) translateY(-4px) scale(.3)
  12%
    opacity: .9
  62%, 100%
    transform: translateY(1.1rem) rotate(var(--angle)) translateY(calc(-1 * var(--radius))) scale(.55)
@media (prefers-reduced-motion: reduce)
  .guest-fireworks__burst i
    animation: none
    opacity: .65
    transform: rotate(var(--angle)) translateY(calc(-1 * var(--radius)))

.guest-countdown
  position: fixed
  inset: 0
  z-index: 100
  display: grid
  place-content: center
  justify-items: center
  background: #10152aee
  color: white
  text-align: center
  font-size: clamp(2rem, 9vw, 8rem)
  strong
    line-height: 1
    font-variant-numeric: tabular-nums
    font-size: min(45vw, 60vh)
</style>
