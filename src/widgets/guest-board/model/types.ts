import type { EventStatus, Occurrence, Participant } from '@/entities/schedule'

export type BoardItem = {
  key: string
  occ: Occurrence
  status: EventStatus
  ringing: boolean
  seen: boolean
  canMark?: boolean
  markedForParticipant?: boolean
  participants: Participant[]
}
