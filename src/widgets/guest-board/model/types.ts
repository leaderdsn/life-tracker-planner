import type { EventStatus, Occurrence, Participant } from '@/entities/schedule'

import type { DismissEffect } from '@/shared/lib'

export type BoardItem = {
  effect?: DismissEffect
  key: string
  occ: Occurrence
  status: EventStatus
  ringing: boolean
  seen: boolean
  participants: Participant[]
}
