<script setup lang="ts">
import { storeToRefs } from 'pinia'

import { unityMonument, victoryEmblems } from '@/shared/styles'

import { CALENDAR_THEMES } from '../config/calendarThemes'
import { useCalendarThemeStore } from '../model/calendarThemeStore'

import february23Emblem from './february-23-emblem.png'
import specialForcesEmblem from './special-forces-emblem.png'
import womensDayEight from './womens-day-eight.png'

const themes = useCalendarThemeStore()
const { bannerTheme: motif } = storeToRefs(themes)
</script>

<template>
  <div v-if="motif !== 'standard'" class="calendar-theme-banner" :data-motif="motif">
    <img v-if="motif === 'womens-day'" :src="womensDayEight" width="167" height="207" alt="">
    <img v-else-if="motif === 'february-23'" :src="february23Emblem" width="155" height="161" alt="">
    <img v-else-if="motif === 'special-forces-day'" :src="specialForcesEmblem" width="96" height="48" alt="">
    <img v-else-if="motif === 'unity-day'" :src="`${unityMonument}#badge`" width="96" height="48" alt="Памятник Минину и Пожарскому">
    <img v-else-if="motif === 'victory-day'" :src="victoryEmblems" width="48" height="48" alt="Георгиевская лента и надпись «9 Мая»">
    <svg v-else viewBox="0 0 96 48" width="96" height="48" aria-hidden="true" focusable="false">
      <g v-if="motif === 'winter'">
        <path
          v-for="angle in [0, 60, 120, 180, 240, 300]"
          :key="angle"
          d="M48 24V4m0 6-4-4m4 4 4-4m-4 11-7-6m7 6 7-6"
          :transform="`rotate(${angle} 48 24)`"
        />
        <path class="tint" d="m48 18 5.2 3v6L48 30l-5.2-3v-6Z" />
        <path class="detail" d="M20 6v14m-6-10 12 7m0-7-12 7m6-10-2-2m2 2 2-2M74 29v14m-6-10 12 7m0-7-12 7m6 1-2 2m2-2 2 2" />
      </g>
      <g v-else-if="motif === 'spring'">
        <path d="M46 44C39 39 31 29 23 14c7 8 17 19 25 30Z" />
        <path d="M50 44c7-8 16-18 24-30-3 11-12 22-24 30Z" />
        <path d="M48 44C46 32 42 20 36 8c6 8 12 20 14 36Z" />
        <path d="M47 44C45 34 39 25 31 20" />
        <path d="M50 44c2-9 7-17 14-22" />
        <path d="M48 44c0-10 0-21 1-31" />
        <g transform="translate(31 20) rotate(14)">
          <path class="tint" d="M0 0c-5 3-7 9-5 14 1 2 3 2 4 0l1-2 1 2c1 2 3 2 4 0 2-5 0-11-5-14Z" />
          <path class="detail" d="M0 4v9M-2 0h4" />
        </g>
        <g transform="translate(64 22) rotate(-14)">
          <path class="tint" d="M0 0c-5 3-7 9-5 14 1 2 3 2 4 0l1-2 1 2c1 2 3 2 4 0 2-5 0-11-5-14Z" />
          <path class="detail" d="M0 4v9M-2 0h4" />
        </g>
        <g transform="translate(49 13)">
          <path class="tint" d="M0 0c-5 3-7 9-5 14 1 2 3 2 4 0l1-2 1 2c1 2 3 2 4 0 2-5 0-11-5-14Z" />
          <path class="detail" d="M0 4v9M-2 0h4" />
        </g>
        <path class="detail" d="M19 9v6m-3-3h6M80 30v6m-3-3h6" />
      </g>
      <g v-else-if="motif === 'summer'">
        <circle class="tint" cx="48" cy="18" r="9" />
        <path d="M48 4v3m14 11h4m-32 0h-4m9-10-3-3m21 3 3-3M20 33q7-6 14 0t14 0 14 0 14 0M26 41q7-6 14 0t14 0 14 0" />
      </g>
      <g v-else-if="motif === 'autumn'">
        <path class="tint" d="M61 7c-18 2-31 13-27 21 5 12 23 9 27-21Z" />
        <path d="M29 41c3-10 10-17 23-25m-13 12 10 1m-6-5v-6" />
        <path class="detail" d="M21 13c4 0 6 3 5 6-4 0-6-3-5-6ZM70 28c6 0 8 3 7 6-4 1-7-2-7-6Z" />
      </g>
      <g v-else-if="motif === 'new-year'">
        <path class="tint" d="m42 8 3 6h7l-6 5 2 7-6-4-6 4 2-7-6-5h7Z" />
        <circle cx="58" cy="30" r="11" />
        <path d="M54 19v-5h8v5m-4-5V7m-9 24q9-8 18 0" />
        <path class="detail" d="M20 26v12m-6-6h12m50-22v10m-5-5h10" />
      </g>
      <g v-else-if="motif === 'christmas'">
        <path class="tint" d="m48 4 4 13 13 7-13 4-4 14-4-14-13-4 13-7Z" />
        <path class="detail" d="M26 10v10m-5-5h10m40 14v10m-5-5h10" />
      </g>
      <g v-else-if="motif === 'spring-labor'">
        <g transform="translate(25.7 -0.5) scale(.0773)" stroke-width="21.3">
          <path d="M181 341C190 331 198 320 202 309c3-6 8-9 15-8 19 2 37 13 51 29 9 11 18 20 31 27" />
          <path d="M182 345c8 2 14 5 20 9-4 11-4 25-2 40 4 33 18 66 42 92 21 23 48 35 80 41 19 3 40 4 58 0 9 28 15 53 19 73 1 3 4 3 6-1l4-11c3 10 7 10 10 1 5-1 10-1 14-5 22 1 50-12 72-33 18-17 28-37 28-57-23-12-52-20-81-25-35-6-69-12-97-24l-3-23" />
          <path d="M298 368c-22-28-40-63-50-103-10-51-4-115 22-167 12-24 30-50 48-64 10 22 21 46 31 68 11-12 21-20 26-18 0 13-8 29-20 47 12-10 25-18 33-16-4 16-15 36-28 56 11-8 24-14 34-12-6 16-19 38-33 62-12 20-24 54-39 100-3 11-15 32-24 47Z" />
          <path d="M337 402c-6-52 11-114 44-170 32-55 84-118 144-164 13 22 19 46 15 70 6 16 4 34-4 48-10-6-20-10-30-10 9 8 19 28 24 54-14-4-30-6-44-2 13 10 26 30 34 58-16-4-34-2-50 2 13 14 26 36 36 58-16-2-34 0-50 4 12 14 22 34 30 56-16-2-34 0-50 4 8 10 14 22 18 36-34-2-66-14-96-20-10-6-18-12-21-20Z" />
          <path d="M34 258c24-14 62-13 94 12-28 16-62 14-94-12Z" />
          <path d="M40 260c26-4 54-2 80 10" />
          <path d="M162 236c14 20 14 42-13 62-15-26-9-46 13-62Z" />
          <path d="M160 244c-3 16-7 34-10 48" />
          <path d="M78 288c18-12 44-8 67 17-21 13-47 7-67-17Z" />
          <path d="M84 289c18 0 36 6 54 15" />
          <path d="M99 327c15-17 39-17 58 3-17 18-43 18-58-3Z" />
          <path d="M105 327c15-3 31-1 45 4" />
          <path d="M134 288c12 18 22 38 34 49 6 5 11 8 16 9 2 18 9 44 18 68" />
          <circle cx="220" cy="333" r="6.5" fill="currentColor" stroke="none" />
        </g>
      </g>
      <g v-else-if="motif === 'russia-day'">
        <path d="M48 42 27 23C13 10 34-3 48 13 62-3 83 10 69 23Z" fill="#d33f54" stroke="#fff2e5" />
        <path d="M25 15C25 6 37 2 48 13 59 2 71 6 71 15c0 6-9 13-23 23C34 28 25 21 25 15Z" fill="#397dca" stroke="none" />
        <path d="M29 14C29 8 38 6 48 16 58 6 67 8 67 14c0 6-8 11-19 20-11-9-19-14-19-20Z" fill="#fff6ee" stroke="none" />
        <path d="M48 30c-9-7-15-12-15-16 0-3 5-5 15 5 10-10 15-8 15-5 0 4-6 9-15 16Z" fill="#536590" stroke="none" />
        <path class="detail" d="M21 19v8m-4-4h8m48 9h8m-4-4v8" />
      </g>
      <g v-else-if="motif === 'airborne-day'">
        <path class="tint" d="M26 25c1-9 9-16 22-16s21 7 22 16q-6-5-11 0-6-5-11 0-5-5-11 0-5-5-11 0Z" />
        <path d="M37 24c0-7 5-12 11-15 6 3 11 8 11 15m-30 0 19 17 19-17m-30 0 11 17 11-17" />
        <path class="detail" d="M16 14h6m-3-3v6m53 15h8" />
      </g>
      <g v-else-if="motif === 'intelligence-day'">
        <circle cx="48" cy="24" r="20" />
        <circle class="tint" cx="48" cy="24" r="14.5" stroke-width="1.2" />
        <path class="detail" stroke-width="1.05" d="M48 9.5c-10 7-10 22 0 29m0-29c10 7 10 22 0 29M34 28h28m-25 5q11-7 22 0" />
        <path fill="currentColor" stroke="none" d="M33.5 26c-1-6 1-11.2 6.5-15-.1 4.5 1.5 7 5 7.6l1-3.1 2 2 2-2 1 3.1c3.5-.6 5.1-3.1 5-7.6 5.5 3.8 7.5 9 6.5 15-2.6-3.2-6.3-3.1-8.6.1-2.2-1.6-4.1-.6-5.9 4.3-1.8-4.9-3.7-5.9-5.9-4.3-2.3-3.2-6-3.3-8.6-.1Z" />
      </g>
      <g v-else-if="motif === 'kupala'">
        <path class="tint" d="M47 38c-12 0-17-8-12-16 2 6 5 6 5 6-1-9 5-16 12-21-2 10 9 12 9 21 0 6-6 10-14 10Z" />
        <path d="m41 41 13-6m0 6-13-6m5 0c-2-4 2-6 4-9 3 4 4 7 1 10" />
        <path class="detail" d="M25 14v8m-4-4h8m42-1v8m-4-4h8" />
      </g>
      <g v-else-if="motif === 'easter'">
        <path class="tint" d="M35 21q-2-5 3-7c3-8 18-8 21 0q5 2 3 7l-2 18H37Z" />
        <path d="M35 21q2.25-2.5 4.5 0t4.5 0 4.5 0 4.5 0 4.5 0 4.5 0m-29 18h31" />
        <path class="detail" d="m42 15 2-1m4 2 2-2m4 1 2 1M42 27v7m6-8v9m6-8v7" />
        <path class="tint" d="M31 33c0 4-3 7-7 7s-7-3-7-7c0-5 4-12 7-12s7 7 7 12Zm48 0c0 4-3 7-7 7s-7-3-7-7c0-5 4-14 7-14s7 9 7 14Z" />
        <path d="m18 31 3 2 3-2 3 2 3-2m-11 5q5 3 10 0m38-8q5 3 10 0m-11 8q6 3 12 0m-8-4 2-1 2 1-2 1Z" />
      </g>
      <g v-else-if="motif === 'maslenitsa'">
        <ellipse class="tint" cx="48" cy="22" rx="17" ry="6" />
        <path d="M31 22v11c0 4 8 7 17 7s17-3 17-7V22M31 28c0 4 8 7 17 7s17-3 17-7" />
        <path class="detail" d="M44 13q-4-3 0-6m8 6q-4-3 0-6m19 9 5-3m-51 3-5-3" />
      </g>
      <g v-else-if="motif === 'birthday'">
        <path class="tint" d="M30 38V28a5 5 0 0 1 5-5h26a5 5 0 0 1 5 5v10Z" />
        <path d="M30 30q4.5-5 9 0t9 0 9 0 9 0M26 39h44M39 22v-6m9 6v-8m9 8v-6" />
        <path class="tint" d="M39 8c0 2-3 3-3 5a3 3 0 0 0 6 0c0-2-3-3-3-5Zm9-3c0 2-3 3-3 5a3 3 0 0 0 6 0c0-2-3-3-3-5Zm9 3c0 2-3 3-3 5a3 3 0 0 0 6 0c0-2-3-3-3-5Z" />
        <path class="detail" d="M19 11v10m-5-5h10m52 8v10m-5-5h10" />
      </g>
    </svg>
    <span>
      {{ CALENDAR_THEMES[motif] }}<template v-if="motif === 'birthday' && themes.birthdayNames.length">: {{ themes.birthdayNames.join(', ') }}</template>
    </span>
  </div>
</template>

<style lang="sass" scoped>
.calendar-theme-banner
  display: inline-flex
  align-self: flex-start
  align-items: center
  gap: .45rem
  max-width: 100%
  min-height: 3rem
  padding: .15rem 1rem .15rem .25rem
  border-radius: .9rem
  color: var(--app-ink)
  font-size: .9rem
  font-weight: 700
  +ds.theme-surface
  box-shadow: var(--app-shadow-1)

  .transparent-panels &
    border-color: rgb(255 255 255 / 28%)
    background: rgb(0 0 0 / 20%)
    box-shadow: inset 0 1px 0 rgb(255 255 255 / 12%)
    color: var(--app-on-board)

  > span
    min-width: 0
    overflow-wrap: anywhere

  svg
    flex-shrink: 0
    width: clamp(4rem, 11vw, 6rem)
    height: auto
    fill: none
    stroke: currentcolor
    stroke-linecap: round
    stroke-linejoin: round
    stroke-width: 1.65

  img
    flex-shrink: 0
    width: clamp(4rem, 11vw, 6rem)
    height: 3rem
    object-fit: contain

  &[data-motif="womens-day"] img,
  &[data-motif="february-23"] img,
  &[data-motif="victory-day"] img
    width: auto
    height: 2.9rem

  .tint
    fill: currentColor
    fill-opacity: .22

  .detail
    opacity: .7
</style>
