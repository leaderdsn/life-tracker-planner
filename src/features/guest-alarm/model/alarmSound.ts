import type { AlarmSound, Participant, ScheduleEvent } from '@/entities/schedule'
import { isBirthdayOn } from '@/shared/lib'
import type { PlaybackSound } from '@/shared/lib'

/** A birthday on the ringing day takes precedence over saved sounds for the event. */
export function alarmSoundFor(
  event: Pick<ScheduleEvent, 'participantIds'>,
  participants: Pick<Participant, 'id' | 'alarmSound' | 'birthDate'>[],
  fallback: AlarmSound,
  today = new Date(),
): PlaybackSound {
  const people = event.participantIds.map((id) => participants.find((p) => p.id === id))
  if (people.some((p) => p?.birthDate && isBirthdayOn(p.birthDate, today))) return 'birthday'
  return people.find((p) => p?.alarmSound)?.alarmSound ?? fallback
}
