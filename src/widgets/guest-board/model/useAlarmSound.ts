import { computed, onScopeDispose, watch } from 'vue'

import { playLoop, stopLoop } from '@/shared/lib'
import type { PlaybackSound } from '@/shared/lib'

type Options = {
  sounds: () => readonly PlaybackSound[]
  volume: () => number
}

/** Cycles through distinct sounds without restarting on each refresh of the active alarms. */
export function useAlarmSound({ sounds, volume }: Options) {
  const queue = computed<PlaybackSound[]>((previous) => {
    const next = [...new Set(sounds())].sort((a, b) => Number(a === 'birthday') - Number(b === 'birthday'))
    return previous?.length === next.length && previous.every((sound, index) => sound === next[index]) ? previous : next
  })
  watch([queue, volume], ([current, level]) => {
    if (current.length) playLoop(current, level)
    else stopLoop()
  }, { immediate: true })
  onScopeDispose(stopLoop)
}
