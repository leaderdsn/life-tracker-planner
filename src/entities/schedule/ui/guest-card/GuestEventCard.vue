<script lang="ts">
import { createEffectDraw } from '@/shared/lib'

const drawGuestEffect = createEffectDraw()
</script>

<script setup lang="ts">
import { computed, onScopeDispose, ref, watch } from 'vue'

import EventCategoryIcon from '../EventCategoryIcon.vue'
import { chipBackground, initialOf } from '../participantView'
import { readableInk, readableInkForAll, type DismissEffect } from '@/shared/lib'
import type { EventCategory, EventStatus, Participant } from '../../model/types'

import { playDismissScene } from './dismissScene'
import { releaseBalloon } from './releaseBalloon'

const props = defineProps<{
  title: string
  category: EventCategory
  time: string
  place?: string
  description?: string
  participants: Participant[]
  participantColor?: string
  status: EventStatus
  effect?: Participant['dismissEffect']
  seen?: boolean
  ringing?: boolean
  showWho?: boolean
  labels?: Record<string, string>
}>()

const emit = defineEmits<{
  dismiss: [effect?: DismissEffect]
}>()

const ringingStyle = computed(() => {
  const color = props.participantColor ?? (props.participants.length === 1 ? props.participants[0]?.color : undefined)
  return color ? { '--ringing-color': color, '--hint-ink': readableInk(color) } : undefined
})

const whoStyle = computed(() => ({
  '--chip-bg': chipBackground(props.participants),
  '--chip-ink': readableInkForAll(props.participants.map((p) => p.color)) ?? undefined,
}))
const initials = computed(() =>
  props.participants.map((p) => props.labels?.[p.id] ?? initialOf(p.name)).join('·'),
)
const tag = computed(() => {
  if (props.status === 'current') return 'Сейчас'
  if (props.status === 'next') return 'Дальше'
  return ''
})

const drawn = ref<DismissEffect>()
const effect = computed(() => props.effect === 'random' ? drawn.value : props.effect)
const clicked = ref(false)
const flying = ref(false)
const impactPosition = ref<Record<string, string>>()
watch(() => props.ringing, (ringing) => {
  if (ringing) {
    clicked.value = false
    drawn.value = undefined
    impactPosition.value = undefined
  }
})
let cancelFlight: (() => void) | undefined
onScopeDispose(() => cancelFlight?.())
function onClick(event: MouseEvent) {
  if (!props.ringing || clicked.value) return
  if (props.effect === 'random') drawn.value = drawGuestEffect()
  const selected = effect.value
  if (selected === 'deflate' && event.currentTarget instanceof HTMLElement) {
    cancelFlight = releaseBalloon(event.currentTarget, props.title, () => { flying.value = false })
    flying.value = !!cancelFlight
  } else if (selected && selected !== 'shatter' && selected !== 'deflate' && event.currentTarget instanceof HTMLElement) {
    if (selected === 'shot') {
      const rect = event.currentTarget.getBoundingClientRect()
      if (rect.width && rect.height) {
        const x = event.detail ? (event.clientX - rect.left) / rect.width : .5
        const y = event.detail ? (event.clientY - rect.top) / rect.height : .5
        impactPosition.value = { '--impact-x': x * 100 + '%', '--impact-y': y * 100 + '%' }
      }
    }
    cancelFlight = playDismissScene(event.currentTarget, selected, event, () => { flying.value = false })
    flying.value = !!cancelFlight && ['plane', 'leaf', 'bubble', 'ticket'].includes(selected)
  }
  clicked.value = true
  emit('dismiss', selected)
}
</script>

<template>
  <component
    :is="ringing ? 'button' : 'div'"
    class="guest-card"
    :class="{
      'is-ringing': ringing,
      'is-reacting': clicked && effect,
      'is-flying': flying,
      'is-seen': seen && !ringing,
      'is-current': status === 'current',
      'is-next': status === 'next',
      'is-past': status === 'past',
    }"
    :data-effect="effect"
    :style="[ringing || effect === 'zipper' ? ringingStyle : undefined, effect === 'shot' ? impactPosition : undefined]"
    :type="ringing ? 'button' : undefined"
    :aria-live="ringing ? 'assertive' : undefined"
    @click="onClick"
  >
    <svg v-if="effect === 'shatter' && (seen || clicked)" class="guest-card__fracture" viewBox="0 0 240 80" preserveAspectRatio="none" aria-hidden="true">
      <g fill="currentColor" fill-opacity=".08" stroke="currentColor" stroke-opacity=".58" stroke-width=".8" stroke-linejoin="round">
        <path d="M170 32 141 24 126 12 62 0H182L177 14Z" />
        <path d="M170 32 177 14 182 0H240V11L203 17 194 24Z" />
        <path d="M170 32 194 24 203 17 240 11V65L210 49 201 46Z" />
        <path d="M170 32 201 46 210 49 240 65V80H188L183 55Z" />
        <path d="M170 32 183 55 188 80H100L125 62 130 54Z" />
        <path d="M170 32 130 54 125 62 100 80H0V65L68 55 81 47Z" />
      </g>
    </svg>
    <svg v-if="effect === 'deflate' && (seen || clicked)" class="guest-card__latex" viewBox="0 0 300 88" preserveAspectRatio="none" aria-hidden="true">
      <path class="guest-card__skin" d="M5 45C1 25 21 7 52 10Q83 14 112 8T189 9Q219 6 246 19T276 46L288 48L297 39L296 62L286 56L274 54Q257 62 242 64Q220 82 182 74Q162 70 132 77T73 74C43 66 13 83 5 45Z" />
      <path class="guest-card__fold" d="M12 48Q24 62 61 57T118 63M139 71Q178 57 202 63T251 56M202 17Q236 21 257 44L277 50M263 59L278 51L290 53" />
    </svg>
    <span v-if="ringing" class="guest-card__pulse" aria-hidden="true" />
    <span class="guest-card__row">
      <span class="guest-card__time">{{ time }} <i v-if="seen && !ringing && effect === 'bulb'" class="pi pi-lightbulb" aria-hidden="true" /></span>
      <span class="guest-card__body">
        <span class="guest-card__heading">
          <EventCategoryIcon :category="category" />
          <span class="guest-card__title">{{ title }}</span>
        </span>
        <span v-if="place" class="guest-card__place">{{ place }}</span>
        <span v-if="description" class="guest-card__description" :title="description">{{ description }}</span>
      </span>
      <span v-if="showWho && initials" class="guest-card__who" :style="whoStyle" :title="participants.map((p) => p.name).join(', ')" aria-hidden="true">{{ initials }}</span>
      <span v-if="seen && !ringing" class="guest-card__seen">
        <span v-if="effect === 'stamp'" class="guest-card__stamp" aria-hidden="true">Готово</span>
        <span v-else-if="effect === 'leaf'" class="guest-card__leaf" aria-hidden="true" />
        <span v-else-if="effect === 'shot'" class="guest-card__hole" aria-hidden="true" />
        <span v-else-if="effect === 'camera'" class="guest-card__photo" aria-hidden="true"><EventCategoryIcon :category="category" /></span>
        <svg v-else-if="effect === 'foam'" class="guest-card__foam" viewBox="0 0 32 24" fill="none" stroke="currentColor" aria-hidden="true">
          <circle v-for="(point, i) in [[3,12],[7,16],[11,20],[15,16],[19,12],[23,8],[27,4]]" :key="i" :cx="point[0]" :cy="point[1]" r="2" />
        </svg>
        <span v-else-if="effect === 'eraser'" class="guest-card__pencil-check" aria-hidden="true">✓</span>
        <span v-else-if="effect === 'darts'" class="guest-card__bullseye" aria-hidden="true">🎯</span>
        <i v-else class="pi pi-check-circle" aria-hidden="true" />
        <span class="guest-card__sr">Увидено</span>
      </span>
      <span v-else-if="tag && !ringing" class="guest-card__tag">{{ tag }}</span>
    </span>
    <span v-if="ringing" class="guest-card__hint">
      <i class="pi pi-bell guest-card__bell" aria-hidden="true" />
      <span>Нажмите, чтобы отключить</span>
    </span>
  </component>
</template>

<style lang="sass" scoped>
@use './GuestEventCard'
</style>
