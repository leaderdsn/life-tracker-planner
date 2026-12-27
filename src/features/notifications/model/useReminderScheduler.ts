import { getCurrentScope, onScopeDispose } from 'vue'

import { MAX_REMINDER_LEAD_MS, occurrences, useDeviceStore, useScheduleStore } from '@/entities/schedule'
import { isBirthdayOn, playOnce } from '@/shared/lib'

import { loadFired, saveFired } from './firedStorage'
import { beep, showNotification } from './notify'
import { dueReminders, reminderText } from './reminders'

const TICK_MS = 30_000

type Options = { onToast: (message: string) => void }

export function useReminderScheduler({ onToast }: Options) {
  const store = useScheduleStore()
  const device = useDeviceStore()
  let timer: ReturnType<typeof setInterval> | undefined

  function tick() {
    const now = Date.now()
    const fired = loadFired(now)
    const today = new Date(now)
    const until = new Date(now + MAX_REMINDER_LEAD_MS)
    const occs = store.isParticipant ? store.ownOccurrences(today, until) : occurrences(store.events, today, until)
    const due = dueReminders(occs, store.settings, now, new Set(Object.keys(fired)))
    if (!due.length) return

    const nameOf = (id: string) => store.participantById(id)?.name ?? id
    for (const reminder of due) {
      fired[reminder.key] = now
      const text = reminderText(reminder, nameOf)
      if (!showNotification(text, { tag: reminder.key, silent: device.soundOff })) onToast(text)
    }
    saveFired(fired)
    if (!store.settings.sound || device.soundOff) return
    if (store.isParticipant) {
      const participant = store.ownParticipant
      const birthday = participant?.birthDate && isBirthdayOn(participant.birthDate, today)
      playOnce(birthday ? 'birthday' : (participant?.alarmSound ?? store.settings.alarmSound), store.settings.alarmVolume)
    } else beep()
  }

  function start() {
    if (timer) return
    tick()
    timer = setInterval(tick, TICK_MS)
    document.addEventListener('visibilitychange', onVisible)
  }

  function onVisible() {
    if (!document.hidden) tick()
  }

  function stop() {
    document.removeEventListener('visibilitychange', onVisible)
    clearInterval(timer)
    timer = undefined
  }

  start()
  if (getCurrentScope()) onScopeDispose(stop)

  return { stop, tick }
}
