import type { AlarmSound, Participant, ScheduleEvent } from '@/entities/schedule'
import { isBirthdayOn } from '@/shared/lib'
import type { PlaybackSound } from '@/shared/lib'

/** Use the birthday melody on the shared speaker only if it applies to everyone in the event. */
export function alarmSoundFor(
  event: Pick<ScheduleEvent, 'participantIds'>,
  participants: Pick<Participant, 'id' | 'alarmSound' | 'birthDate'>[],
  fallback: AlarmSound,
  today = new Date(),
): PlaybackSound {
  const people = event.participantIds.map((id) => participants.find((p) => p.id === id))
  if (people.length && people.every((p) => p?.birthDate && isBirthdayOn(p.birthDate, today))) return 'birthday'
  return people.find((p) => p?.alarmSound)?.alarmSound ?? fallback
}
