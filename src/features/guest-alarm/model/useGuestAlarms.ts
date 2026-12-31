import { computed, getCurrentScope, onScopeDispose, ref, watch } from 'vue'

import {
  activeAlarms,
  alarmKey,
  MAX_REMINDER_LEAD_MS,
  occurrences,
  useDeviceStore,
  useScheduleStore,
  useSyncStore,
} from '@/entities/schedule'
import type { AlarmAck, AlarmKey, Occurrence } from '@/entities/schedule'

import { alarmSoundFor } from './alarmSound'

const TICK_MS = 1000

/** Guest screen only: occurrences ringing right now; mirrors them to the admin and consumes acknowledgements. */
export function useGuestAlarms(roomScreen = false) {
  const device = useDeviceStore()
  const schedule = useScheduleStore()
  const sync = useSyncStore()

  const now = ref(Date.now())
  const timer = setInterval(() => (now.value = Date.now()), TICK_MS)
  if (getCurrentScope()) onScopeDispose(() => clearInterval(timer))

  const ringing = computed(() => {
    if (!roomScreen && device.role !== 'guest') return []
    const today = new Date(now.value)
    const until = new Date(now.value + MAX_REMINDER_LEAD_MS)
    const events = schedule.isParticipant ? schedule.ownEvents : schedule.events
    return activeAlarms(occurrences(events, today, until), sync.acks, schedule.settings, now.value)
  })

  // Publish start/stop of each alarm so the admin can see and silence it.
  const published = new Set<AlarmKey>()
  watch(
    ringing,
    (list) => {
      const keys = new Set<AlarmKey>()
      for (const o of list) {
        const key = alarmKey(o.event.id, o.date)
        keys.add(key)
        if (published.has(key)) continue
        published.add(key)
        void sync.setRinging(key, {
          title: o.event.title,
          participantNames: o.event.participantIds.map((id) => schedule.participantById(id)?.name ?? id),
          startedAt: Date.now(),
        })
      }
      for (const key of published) {
        if (keys.has(key)) continue
        published.delete(key)
        void sync.setRinging(key, null)
      }
    },
    { immediate: true },
  )

  if (getCurrentScope()) onScopeDispose(() => {
    if (!roomScreen) return
    for (const key of published) void sync.setRinging(key, null)
  })

  /** Resolve the sound on the local day of playback, including reminders for tomorrow. */
  const soundOf = (occ: Occurrence, participantId?: string) => {
    const event = participantId === undefined ? occ.event : { participantIds: [participantId] }
    return alarmSoundFor(event, schedule.participants, schedule.settings.alarmSound, new Date(now.value))
  }

  function ack(key: AlarmKey, credit?: AlarmAck['credit'], effect?: AlarmAck['effect']) {
    if (ringing.value.some((occ) => alarmKey(occ.event.id, occ.date) === key)) void sync.ack(key, 'guest', credit, effect)
  }

  return { ringing, soundOf, ack, now }
}
