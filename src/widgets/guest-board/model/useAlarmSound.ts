import { onScopeDispose, watch } from 'vue'

import { playLoop, stopLoop } from '@/shared/lib'
import type { PlaybackSound } from '@/shared/lib'

type Options = {
  active: () => boolean
  sound: () => PlaybackSound
  volume: () => number
}

/** Loops the alarm sound while `active()` is true. */
export function useAlarmSound({ active, sound, volume }: Options) {
  watch([() => active() ? sound() : null, volume], ([current, level]) => {
    if (current) playLoop(current, level)
    else stopLoop()
  }, { immediate: true })
  onScopeDispose(stopLoop)
}
