import { getDatabase, onValue, ref as databaseRef, set } from 'firebase/database'
import { ref, shallowRef, watch } from 'vue'

import { roomError, useRoomStore } from '@/entities/room'
import { useDeviceStore } from '@/entities/schedule'
import { firebaseApp } from '@/shared/config'

export type Program = { at: number; seconds: 3 | 5 | 10; name: string; audio: string; fireworks?: boolean }
export const maxBytes = 7 * 1024 * 1024
const changed = new EventTarget()
const localKey = 'guest-playback'
const remote = (room: string) => databaseRef(getDatabase(firebaseApp()), 'rooms/' + room + '/guestPlayback')

function localProgram(room: string, value?: Program | null): Promise<Program | null> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open('life-tracker-guest-playback', 1)
    open.onupgradeneeded = () => open.result.createObjectStore('programs')
    open.onerror = () => reject(open.error ?? new Error('Не удалось открыть хранилище'))
    open.onsuccess = () => {
      const db = open.result
      const tx = db.transaction('programs', value === undefined ? 'readonly' : 'readwrite')
      const store = tx.objectStore('programs')
      const request = value === undefined ? store.get(room) : value ? store.put(value, room) : store.delete(room)
      tx.oncomplete = () => { db.close(); resolve(value ?? (request.result as Program | undefined) ?? null) }
      tx.onabort = () => { db.close(); reject(tx.error ?? new Error('Не удалось сохранить настройки')) }
    }
  })
}

export function useGuestProgram() {
  const rooms = useRoomStore()
  const device = useDeviceStore()
  const program = shallowRef<Program | null>(null)
  const ready = ref(false)
  const error = ref('')
  const roomId = () => rooms.enabled ? rooms.session?.room : (device.householdId ?? 'local')
  watch(roomId, (room, _, cleanup) => {
    program.value = null
    ready.value = false
    error.value = ''
    if (!room) return
    let active = true
    const apply = (value: Program | null) => {
      if (active) { program.value = value; ready.value = true; error.value = '' }
    }
    const fail = (reason: unknown) => { if (active) error.value = roomError(reason) }
    cleanup(() => { active = false })
    if (rooms.enabled) {
      cleanup(onValue(remote(room), (snapshot) => apply(snapshot.val()), fail))
    } else {
      const load = () => { void localProgram(room).then(apply, fail) }
      const storage = (event: StorageEvent) => { if (event.key === localKey) load() }
      load()
      changed.addEventListener('change', load)
      window.addEventListener('storage', storage)
      cleanup(() => { changed.removeEventListener('change', load); window.removeEventListener('storage', storage) })
    }
  }, { immediate: true })
  async function save(room: string, value: Program | null) {
    if (room !== roomId()) throw new Error('Комната изменилась')
    if (rooms.enabled) {
      if (rooms.session?.role !== 'admin' || !rooms.session.owner) throw new Error('Доступно владельцу комнаты')
      await set(remote(room), value)
    } else {
      if (device.role !== 'admin') throw new Error('Доступно администратору')
      await localProgram(room, value)
      changed.dispatchEvent(new Event('change'))
      try { localStorage.setItem(localKey, String(Date.now())) } catch { /* Same-tab listeners already received the change. */ }
    }
  }
  return { roomId, program, ready, error, save }
}

export function nextNewYear(now: number) {
  return new Date(new Date(now).getFullYear() + 1, 0, 1).getTime()
}
