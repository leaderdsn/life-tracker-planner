import { defineStore } from 'pinia'
import { computed, ref, watch } from 'vue'

import { env } from '@/shared/config'

import { DEVICE_STORAGE_KEY } from '../config'
import { verifyAdminPin, verifyParticipantPin } from '../lib'

import { useScheduleStore } from './scheduleStore'
import { useSyncStore } from './syncStore'

import type { DeviceConfig, DeviceRole } from './types'

const ROLES: DeviceRole[] = ['admin', 'guest', 'participant']

export function parseDevice(raw: unknown): DeviceConfig {
  const r = (typeof raw === 'object' && raw !== null ? raw : {}) as Partial<Record<keyof DeviceConfig, unknown>>
  const role = ROLES.find((x) => x === r.role) ?? 'admin'
  return {
    role,
    householdId: typeof r.householdId === 'string' && r.householdId ? r.householdId : null,
    participantId: role === 'participant' && typeof r.participantId === 'string' && r.participantId ? r.participantId : null,
    muted: r.muted === true,
  }
}

function loadDevice(): DeviceConfig {
  try {
    return parseDevice(JSON.parse(localStorage.getItem(DEVICE_STORAGE_KEY) ?? 'null'))
  } catch {
    return parseDevice(null)
  }
}

/** Per-device settings; never synced. */
export const useDeviceStore = defineStore('device', () => {
  const initial = loadDevice()
  const role = ref<DeviceRole>(env.firebase ? 'participant' : initial.role)
  const householdId = ref<string | null>(env.firebase ? null : initial.householdId)
  const participantId = ref<string | null>(env.firebase ? null : initial.participantId)
  const canEditAssigned = ref(false)
  const eventManagement = ref<'own' | 'own-and-leave' | null>(null)
  const muted = ref(initial.muted)

  /** participant role without a participant: the login screen is due */
  const needsLogin = computed(() => role.value === 'participant' && participantId.value === null)

  watch([role, householdId, participantId, muted], () => {
    try {
      localStorage.setItem(
        DEVICE_STORAGE_KEY,
        JSON.stringify({
          role: env.firebase ? initial.role : role.value,
          householdId: env.firebase ? initial.householdId : householdId.value,
          participantId: env.firebase ? initial.participantId : participantId.value,
          muted: muted.value,
        } satisfies DeviceConfig),
      )
    } catch {
      // Storage may be unavailable; the choice then lasts until reload.
    }
  })

  /** Mute applies to the admin and guest screens, not participant devices. */
  const soundOff = computed(() => (role.value === 'admin' || role.value === 'guest') && muted.value)

  function toggleMuted() {
    muted.value = !muted.value
  }

  function setRole(next: DeviceRole) {
    role.value = next
    if (next !== 'participant') participantId.value = null
  }

  function setHousehold(id: string | null) {
    householdId.value = id
  }

  function useRoomSession(session: { role: 'admin'; room: string } | { role: 'participant'; room: string; participantId: string } | null) {
    setRole(session?.role ?? 'participant')
    participantId.value = session?.role === 'participant' ? session.participantId : null
    setHousehold(session?.room ?? null)
  }

  /** Resolves false for an unknown participant or a wrong PIN. */
  async function loginParticipant(pid: string, pin: string): Promise<boolean> {
    const sync = useSyncStore()
    const known = householdId.value ? sync.remoteParticipants : useScheduleStore().participants
    const person = known.find((p) => p.id === pid)
    if (!person || !(await verifyParticipantPin(pin, pid, householdId.value, person.pinHash))) return false
    role.value = 'participant'
    participantId.value = pid
    return true
  }

  async function loginAdmin(pin: string): Promise<boolean> {
    const sync = useSyncStore()
    const hash = householdId.value
      ? (sync.remoteSchedule?.settings.adminPinHash ?? null)
      : useScheduleStore().settings.adminPinHash
    if (hash === null && householdId.value) return false
    if (!(await verifyAdminPin(pin, hash))) return false
    role.value = 'admin'
    participantId.value = null
    return true
  }

  function logout() {
    role.value = 'participant'
    participantId.value = null
  }

  return { role, householdId, participantId, canEditAssigned, eventManagement, muted, soundOff, needsLogin, toggleMuted, setRole, setHousehold, useRoomSession, loginParticipant, loginAdmin, logout }
})
