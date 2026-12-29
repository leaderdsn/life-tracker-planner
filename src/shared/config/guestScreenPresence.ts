const LOCK_NAME = `life-tracker:${import.meta.env.BASE_URL}:guest-screen`
let guestScreenOpen = false

/** A shared lock stays visible to other tabs and is released when the tab closes. */
export function registerGuestScreen(): () => void {
  guestScreenOpen = true
  let release: () => void = () => {}
  const closed = new Promise<void>((resolve) => { release = resolve })
  void navigator.locks?.request(LOCK_NAME, { mode: 'shared' }, () => closed).catch(() => undefined)
  return () => {
    guestScreenOpen = false
    release()
  }
}

export function isLocalGuestScreenOpen(): boolean {
  return guestScreenOpen
}

export async function hasGuestScreenInBrowser(): Promise<boolean> {
  if (guestScreenOpen) return true
  try {
    const locks = await navigator.locks?.query()
    return guestScreenOpen || Boolean(locks?.held?.some((lock) => lock.name === LOCK_NAME))
  } catch {
    return guestScreenOpen
  }
}
