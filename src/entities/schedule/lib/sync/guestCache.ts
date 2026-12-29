import { parseShared } from './sharedSchedule'

import type { AlarmAck, ParticipantProfile, SyncedCompletion } from '../../model/types'

type Sections = {
  schedule: ReturnType<typeof parseShared>
  profiles: Record<string, ParticipantProfile>
  completions: Record<string, SyncedCompletion>
  acks: Record<string, AlarmAck>
}

export function guestCache(room: string, account: string) {
  const prefix = `life-tracker:offline:v1:${encodeURIComponent(room)}:${encodeURIComponent(account)}:`
  function read<K extends keyof Sections>(section: K): Sections[K] | null {
    try { return JSON.parse(localStorage.getItem(prefix + section) ?? 'null') }
    catch { return null }
  }
  function write<K extends keyof Sections>(section: K, value: Sections[K] | null) {
    try {
      if (value === null) localStorage.removeItem(prefix + section)
      else localStorage.setItem(prefix + section, JSON.stringify(value))
    } catch { /* The live schedule still works when storage is full or unavailable. */ }
  }
  return {
    load: () => ({
      schedule: parseShared(read('schedule')),
      profiles: read('profiles') ?? {},
      completions: read('completions') ?? {},
      acks: read('acks') ?? {},
    }),
    write,
    clear: () => {
      for (const section of ['schedule', 'profiles', 'completions', 'acks'] as const) write(section, null)
    },
  }
}
