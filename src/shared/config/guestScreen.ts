const LOCK_KEY = 'life-tracker:guest-screen-locked'
let lockedInMemory = false

export function isGuestScreenLocked(): boolean {
  try { return sessionStorage.getItem(LOCK_KEY) === '1' } catch { return lockedInMemory }
}

export function setGuestScreenLocked(locked: boolean) {
  lockedInMemory = locked
  try {
    if (locked) sessionStorage.setItem(LOCK_KEY, '1')
    else sessionStorage.removeItem(LOCK_KEY)
  } catch { /* Still keep the lock for in-app navigation. */ }
}
