import { deleteApp, initializeApp } from 'firebase/app'
import {
  createUserWithEmailAndPassword, deleteUser, EmailAuthProvider, getAuth, initializeAuth, inMemoryPersistence,
  onAuthStateChanged, reauthenticateWithCredential, sendEmailVerification, sendPasswordResetEmail, signInAnonymously, signInWithEmailAndPassword, signOut,
} from 'firebase/auth'
import { endAt, equalTo, get, getDatabase, limitToFirst, onValue, orderByChild, query, ref as dbRef, remove, runTransaction, serverTimestamp, set, update } from 'firebase/database'
import { defineStore } from 'pinia'
import { ref, shallowRef } from 'vue'

import { env, firebaseApp } from '@/shared/config'
import { databaseKey } from '@/shared/lib'

import type { User } from 'firebase/auth'

const DEVICE_ROOM = 'life-tracker:device-room'
const DELEGATED_ROOM = 'life-tracker:delegated-room'
const OWNED_ROOM = 'life-tracker:owned-room:'
const MEMBER_DOMAIN = '@participant.life-tracker.invalid'
const roomPattern = /^[A-Za-z0-9_-]{20,128}$/
const loginPattern = /^[a-z0-9][a-z0-9_-]{2,31}$/

export type RoomAccount = {
  participantId: string
  directory: { id: string; email?: string }
  credential?: string
}

export type DeviceRequest = {
  accountId: string
  login: string
  status: 'pending' | 'approved'
  at: number
  participantId?: string
  participantKey?: string
}

type Session = { role: 'admin'; room: string; owner: boolean; email: string; emailVerified: boolean; participantKey?: string } | { role: 'participant'; room: string; participantId: string }
type RoomArchive = { archivedAt: number; expiresAt: number }
type OwnedRoom = { id: string; name: string }
export const ROOM_ARCHIVE_TTL = 14 * 24 * 60 * 60 * 1000
const THEME_OWNER_EMAIL = 'leaderdsn@yandex.ru'

const auth = () => getAuth(firebaseApp())
const path = (room: string, suffix: string) => dbRef(getDatabase(firebaseApp()), `rooms/${room}/${suffix}`)
const databaseRef = (key?: string) => {
  const database = getDatabase(firebaseApp())
  return key === undefined ? dbRef(database) : dbRef(database, key)
}

async function withCredentials<T>(action: (app: ReturnType<typeof initializeApp>, auth: ReturnType<typeof getAuth>) => Promise<T>) {
  const app = initializeApp(firebaseApp().options, `credentials-${crypto.randomUUID()}`)
  try {
    return await action(app, initializeAuth(app, { persistence: inMemoryPersistence }))
  } finally {
    await deleteApp(app)
  }
}

function adminEmail(email: string) {
  const value = email.trim().toLowerCase()
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) || value.length > 254 || value.endsWith(MEMBER_DOMAIN)) {
    throw new Error('Введите действительный адрес электронной почты')
  }
  return value
}

export class ParticipantCredentialsError extends Error {
  constructor(readonly field: 'login' | 'password', message: string) {
    super(message)
  }
}

export function validateParticipantCredentials(login: string, password: string) {
  if (!loginPattern.test(login)) throw new ParticipantCredentialsError('login', 'Логин: 3–32 латинские буквы, цифры, дефисы или подчёркивания. Первый символ — буква или цифра')
  if (password && password.length < 6) throw new ParticipantCredentialsError('password', 'Пароль должен содержать не менее 6 символов')
}

export function roomError(error: unknown): string {
  const code = (error as { code?: string } | null)?.code
  switch (code) {
    case 'functions/not-found': return 'Комната не найдена или уже удалена'
    case 'functions/failed-precondition': return 'Срок восстановления комнаты истёк или архив уже удалён'
    case 'functions/permission-denied': return 'Это действие доступно только владельцу комнаты'
    case 'auth/invalid-email': return 'Проверьте адрес электронной почты'
    case 'auth/email-already-in-use': return 'Этот адрес уже зарегистрирован'
    case 'auth/weak-password': case 'auth/password-does-not-meet-requirements': return 'Пароль не соответствует требованиям Firebase'
    case 'auth/invalid-credential': case 'auth/wrong-password': case 'auth/user-not-found': return 'Проверьте данные для входа'
    case 'auth/too-many-requests': return 'Слишком много попыток. Попробуйте позже'
    case 'auth/network-request-failed': return 'Проверьте подключение к интернету'
    case 'auth/operation-not-allowed': return 'Этот способ входа не включён в Firebase'
    case 'PERMISSION_DENIED': case 'permission-denied': return 'Нет доступа. Проверьте код комнаты, логин и настройки Firebase'
    default: return !code && error instanceof Error ? error.message : 'Не удалось выполнить действие. Попробуйте ещё раз'
  }
}

export const useRoomStore = defineStore('room', () => {
  const enabled = Boolean(env.firebase)
  const session = shallowRef<Session | null>(null)
  const archive = shallowRef<RoomArchive | null>(null)
  const archiveLoading = ref(false)
  const ownedRooms = shallowRef<OwnedRoom[]>([])
  const pending = shallowRef<{ room: string; device: string } | null>(null)
  const notice = ref('')
  const canEditAssigned = ref(false)
  const eventManagement = ref<'own' | 'own-and-leave' | null>(null)
  const verificationEmail = ref('')
  let init: Promise<void> | undefined
  let stops: (() => void)[] = []
  let generation = 0
  let stopArchive: (() => void) | undefined
  let deletingRoom = false

  async function observeDelegated(user: User, room: string, round: number) {
    const reject = () => {
      if (round !== generation) return
      session.value = null
      notice.value = 'Нет прав администратора в этой комнате. Проверьте код комнаты и email у владельца.'
    }
    try {
      if (!user.emailVerified) {
        verificationEmail.value = user.email ?? ''
        return
      }
      const email = user.email
      if (!email || !roomPattern.test(room)) return reject()
      const invites = await get(query(path(room, 'administrators'), orderByChild('email'), equalTo(email)))
      if (round !== generation) return
      const candidates: string[] = []
      invites.forEach((invite) => { if (invite.key) candidates.push(invite.key) })
      const participantKey = candidates[0]
      if (!participantKey) return reject()
      await set(path(room, `administratorClaims/${user.uid}`), participantKey)
      if (round !== generation) return
      stops.push(onValue(path(room, `administrators/${participantKey}`), (snap) => {
        if (round !== generation) return
        if (snap.child('email').val() !== email) return reject()
        if (!session.value) session.value = { role: 'admin', room, owner: false, email, emailVerified: true, participantKey }
        notice.value = ''
      }, reject))
    } catch { reject() }
  }

  function activateOwnedRoom(user: User, id: string, round: number) {
    stopArchive?.()
    archiveLoading.value = true
    archive.value = null
    session.value = { role: 'admin', room: id, owner: true, email: user.email ?? '', emailVerified: user.emailVerified }
    stopArchive = onValue(databaseRef(`roomArchives/${id}`), (snapshot) => {
      if (round !== generation || session.value?.room !== id) return
      const archivedAt: unknown = snapshot.child('archivedAt').val()
      archive.value = typeof archivedAt === 'number' ? { archivedAt, expiresAt: archivedAt + ROOM_ARCHIVE_TTL } : null
      archiveLoading.value = false
      if (!archive.value) void publishRestrictedThemeEligibility().catch(() => undefined)
    }, () => { if (round === generation && session.value?.room === id) archiveLoading.value = false })
  }

  function observeOwnedRooms(user: User, round: number) {
    const main = { id: user.uid, name: 'Основная комната' }
    ownedRooms.value = [main]
    const key = `${OWNED_ROOM}${user.uid}`
    const preferred = localStorage.getItem(key)
    if (!preferred || preferred === user.uid) activateOwnedRoom(user, user.uid, round)
    return new Promise<void>((ready) => {
      const timeout = setTimeout(() => {
        if (round === generation && !session.value) activateOwnedRoom(user, user.uid, round)
        ready()
      }, 5000)
      const finish = () => { clearTimeout(timeout); ready() }
      stops.push(finish, onValue(dbRef(getDatabase(firebaseApp()), `ownedRooms/${user.uid}`), (snapshot) => {
        if (round !== generation) return
        const list: OwnedRoom[] = [main]
        snapshot.forEach((entry) => {
          const name: unknown = entry.child('name').val()
          if (entry.key && typeof name === 'string') list.push({ id: entry.key, name })
        })
        ownedRooms.value = list
        const requested = localStorage.getItem(key)
        const id = list.some((item) => item.id === requested) && requested ? requested : user.uid
        if (!deletingRoom && session.value?.room !== id) {
          localStorage.setItem(key, id)
          activateOwnedRoom(user, id, round)
        }
        finish()
      }, () => {
        if (round === generation && !session.value) activateOwnedRoom(user, user.uid, round)
        finish()
      }))
    })
  }

  function observe(user: User | null) {
    const round = ++generation
    stops.forEach((stop) => stop())
    stops = []
    stopArchive?.()
    stopArchive = undefined
    ownedRooms.value = []
    session.value = null
    archive.value = null
    archiveLoading.value = false
    pending.value = null
    verificationEmail.value = ''
    canEditAssigned.value = false
    eventManagement.value = null
    if (!user) return Promise.resolve()
    if (!user.isAnonymous) {
      const delegated = localStorage.getItem(DELEGATED_ROOM)
      if (delegated) return observeDelegated(user, delegated, round)
      if (user.email && !user.email.endsWith(MEMBER_DOMAIN)) return observeOwnedRooms(user, round)
      return Promise.resolve()
    }
    const room = localStorage.getItem(DEVICE_ROOM)
    if (!room || !roomPattern.test(room)) return Promise.resolve()
    const device = user.uid
    let stopAccount: (() => void) | undefined
    let stopEditor: (() => void) | undefined
    let stopManagement: (() => void) | undefined
    const resetManagement = () => { stopManagement?.(); stopManagement = undefined; eventManagement.value = null }
    const reject = () => {
      if (round !== generation) return
      session.value = null
      pending.value = null
      canEditAssigned.value = false
      stopEditor?.()
      stopEditor = undefined
      resetManagement()
      notice.value = 'Запрос не найден или доступ отозван. Войдите заново, чтобы отправить новый запрос.'
    }
    return new Promise<void>((ready) => {
      const timeout = setTimeout(ready, 5000)
      const finish = () => { clearTimeout(timeout); ready() }
      stops.push(() => { stopAccount?.(); stopEditor?.(); resetManagement(); finish() })
      stops.push(onValue(path(room, `requests/${device}`), (snap) => {
        stopAccount?.()
        stopEditor?.()
        stopEditor = undefined
        canEditAssigned.value = false
        resetManagement()
        const request = snap.val() as DeviceRequest | null
        if (!request) { reject(); finish(); return }
        stopAccount = onValue(path(room, `accounts/${request.login}/directory`), (directory) => {
          const participantId = request.participantId
          if (directory.child('id').val() !== request.accountId) reject()
          else if (request.status === 'pending') {
            session.value = null
            pending.value = { room, device }
            notice.value = ''
          } else if (participantId) {
            if (session.value?.role !== 'participant' || session.value.participantId !== participantId) {
              session.value = { role: 'participant', room, participantId }
            }
            pending.value = null
            notice.value = ''
            stopEditor ??= onValue(path(room, `data/eventEditors/${databaseKey(participantId)}`), (snap) => {
              if (round === generation) canEditAssigned.value = snap.val() === true
            }, () => { if (round === generation) canEditAssigned.value = false })
            stopManagement ??= onValue(path(room, `data/eventManagement/${databaseKey(participantId)}`), (snap) => {
              if (round === generation) eventManagement.value = managementValue(snap.val())
            }, () => { if (round === generation) eventManagement.value = null })
          } else reject()
          finish()
        }, () => { reject(); finish() })
      }, () => { reject(); finish() }))
    })
  }

  function initialize() {
    if (!enabled) return Promise.resolve()
    return init ??= new Promise<void>((ready) => {
      onAuthStateChanged(auth(), (user) => { void observe(user).finally(ready) })
    })
  }

  async function loginAdmin(email: string, password: string, register: boolean, delegatedRoom = '') {
    await initialize()
    notice.value = ''
    const value = adminEmail(email)
    const room = delegatedRoom.trim()
    if (room && !roomPattern.test(room)) throw new Error('Проверьте код комнаты')
    if (room) localStorage.setItem(DELEGATED_ROOM, room)
    else localStorage.removeItem(DELEGATED_ROOM)
    const { user } = register ? await createUserWithEmailAndPassword(auth(), value, password)
      : await signInWithEmailAndPassword(auth(), value, password)
    if (room) {
      await user.reload()
      if (user.emailVerified) await user.getIdToken(true)
      await observe(user)
      if (register && !user.emailVerified) await sendEmailVerification(user)
    }
  }

  async function refreshVerification() {
    const user = auth().currentUser
    if (!user || user.isAnonymous) return
    await user.reload()
    if (!user.emailVerified) throw new Error('Email ещё не подтверждён. Откройте ссылку из письма.')
    await user.getIdToken(true)
    const active = session.value
    if (active?.role === 'admin' && active.owner && active.email === user.email) {
      session.value = { ...active, emailVerified: true }
      await publishRestrictedThemeEligibility()
      return
    }
    await observe(user)
  }

  async function confirmAdminPassword(password: string): Promise<void> {
    const active = session.value
    const user = auth().currentUser
    if (active?.role !== 'admin' || !user?.email || user.isAnonymous || user.email !== active.email) {
      throw new Error('Войдите как администратор комнаты')
    }
    await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email, password))
    const confirmed = session.value
    if (confirmed?.role !== 'admin' || confirmed.room !== active.room || confirmed.email !== active.email || auth().currentUser?.uid !== user.uid) {
      throw new Error('Войдите как администратор комнаты')
    }
  }

  async function sendVerification() {
    const user = auth().currentUser
    if (user && !user.isAnonymous) await sendEmailVerification(user)
  }

  async function resetAdminPassword(email: string) {
    await sendPasswordResetEmail(auth(), adminEmail(email))
  }

  async function loginParticipant(code: string, rawLogin: string, password: string) {
    await initialize()
    notice.value = ''
    const room = code.trim()
    const login = rawLogin.trim().toLowerCase()
    if (!roomPattern.test(room)) throw new Error('Проверьте код комнаты')
    validateParticipantCredentials(login, password)
    if (auth().currentUser && !auth().currentUser?.isAnonymous) await signOut(auth())
    const device = (auth().currentUser ?? (await signInAnonymously(auth())).user).uid
    const directory = (await get(path(room, `accounts/${login}/directory`))).val() as RoomAccount['directory'] | null
    if (!directory || Boolean(directory.email) !== Boolean(password)) throw new Error('Проверьте данные для входа')
    const email = directory.email
    const current = (await get(path(room, `requests/${device}`))).val() as DeviceRequest | null
    const submit = async (target: ReturnType<typeof dbRef>) => {
      if (current?.accountId === directory.id && current.login === login) return
      if (current) await remove(path(room, `requests/${device}`))
      await set(target, { login, accountId: directory.id, status: 'pending', at: serverTimestamp() })
    }
    if (email) {
      await withCredentials(async (app, temporaryAuth) => {
        await signInWithEmailAndPassword(temporaryAuth, email, password)
        await submit(dbRef(getDatabase(app), `rooms/${room}/requests/${device}`))
      })
    } else await submit(path(room, `requests/${device}`))
    localStorage.setItem(DEVICE_ROOM, room)
    await observe(auth().currentUser)
  }

  async function logout() {
    notice.value = ''
    const user = auth().currentUser
    const room = localStorage.getItem(DEVICE_ROOM)
    localStorage.removeItem(DEVICE_ROOM)
    localStorage.removeItem(DELEGATED_ROOM)
    // Drop the local session immediately; an anonymous identity is not reused after sign-out.
    await observe(null)
    if (user?.isAnonymous && room && roomPattern.test(room)) {
      let timeout: ReturnType<typeof setTimeout> | undefined
      await Promise.race([
        remove(path(room, `requests/${user.uid}`)).catch(() => undefined),
        new Promise<void>((resolve) => { timeout = setTimeout(resolve, 750) }),
      ]).finally(() => clearTimeout(timeout))
    }
    await signOut(auth())
  }

  function ownerRoom() {
    if (session.value?.role !== 'admin') throw new Error('Доступно только администратору')
    return session.value.room
  }

  function watchAccounts(callback: (value: Record<string, RoomAccount>) => void, onError: (error: Error) => void) {
    return onValue(path(ownerRoom(), 'accounts'), (snap) => callback(snap.val() ?? {}), onError)
  }

  function watchRequests(callback: (value: Record<string, DeviceRequest>) => void, onError: (error: Error) => void) {
    return onValue(path(ownerRoom(), 'requests'), (snap) => callback(snap.val() ?? {}), onError)
  }

  async function saveAccount(participantId: string, rawLogin: string, password: string) {
    const room = ownerRoom()
    const login = rawLogin.trim().toLowerCase()
    validateParticipantCredentials(login, password)
    const id = crypto.randomUUID()
    const publish = async (credential?: User) => {
      const account: RoomAccount = { participantId, directory: { id } }
      if (credential?.email) {
        account.directory.email = credential.email
        account.credential = credential.uid
      }
      const result = await runTransaction(path(room, 'accounts'), (current: Record<string, RoomAccount> | null) => {
        const accounts = current ?? {}
        if (Object.prototype.hasOwnProperty.call(accounts, login) && accounts[login]?.participantId !== participantId) return
        return { ...Object.fromEntries(Object.entries(accounts).filter(([, a]) => a.participantId !== participantId)), [login]: account }
      }, { applyLocally: false })
      if (!result.committed) throw new ParticipantCredentialsError('login', 'Этот логин уже занят в комнате')
    }
    if (!password) return publish()
    await withCredentials(async (_app, temporaryAuth) => {
      const { user } = await createUserWithEmailAndPassword(temporaryAuth, `${id}${MEMBER_DOMAIN}`, password)
      try { await publish(user) } catch (error) {
        await deleteUser(user).catch(() => undefined)
        throw error
      }
    })
  }

  function removeAccount(login: string) { return remove(path(ownerRoom(), `accounts/${login}`)) }

  async function approveDevice(device: string, request: DeviceRequest, account: RoomAccount) {
    if (request.accountId !== account.directory.id) throw new Error('Данные входа изменились. Участнику нужно отправить новый запрос')
    await update(path(ownerRoom(), `requests/${device}`), {
      status: 'approved', participantId: account.participantId, participantKey: databaseKey(account.participantId),
    })
  }

  function removeDevice(device: string) { return remove(path(ownerRoom(), `requests/${device}`)) }

  function watchEditor(participantId: string, callback: (allowed: boolean) => void, onError: (error: Error) => void) {
    return onValue(path(ownerRoom(), `data/eventEditors/${databaseKey(participantId)}`), (snap) => callback(snap.val() === true), onError)
  }

  function setEditor(participantId: string, allowed: boolean) {
    return set(path(ownerRoom(), `data/eventEditors/${databaseKey(participantId)}`), allowed ? true : null)
  }

  function managementValue(value: unknown): 'own' | 'own-and-leave' | null {
    return value === 'own' || value === 'own-and-leave' ? value : null
  }

  function watchEventManagement(participantId: string, callback: (value: typeof eventManagement.value) => void, onError: (error: Error) => void) {
    return onValue(path(ownerRoom(), `data/eventManagement/${databaseKey(participantId)}`), (snap) => callback(managementValue(snap.val())), onError)
  }

  function setEventManagement(participantId: string, value: typeof eventManagement.value) {
    return set(path(ownerRoom(), `data/eventManagement/${databaseKey(participantId)}`), value)
  }

  function watchRestrictedThemes(room: string, callback: (enabled: boolean) => void) {
    return onValue(path(room, 'themeOptions/restricted'), (snap) => callback(snap.val() === true), () => callback(false))
  }

  function adminAppearancePath() {
    const active = session.value
    const user = auth().currentUser
    if (active?.role !== 'admin' || !user) throw new Error('Войдите как администратор')
    // Owner preferences belong to the selected room; delegated preferences are personal.
    return path(active.owner ? active.room : user.uid, `appearance/${active.room}`)
  }

  function watchAppearance(callback: (value: unknown) => void, onError: (error: Error) => void) {
    return onValue(adminAppearancePath(), (snapshot) => callback(snapshot.val()), onError)
  }

  async function saveAppearance(initial: object, changes?: object) {
    await runTransaction(adminAppearancePath(), (current: object | null) => {
      if (!changes && current !== null) return
      return { ...(current ?? initial), ...changes }
    })
  }

  function isThemeOwner() {
    const active = session.value
    return active?.role === 'admin' && active.owner && active.email.toLowerCase() === THEME_OWNER_EMAIL
  }

  async function publishRestrictedThemeEligibility() {
    const active = session.value
    if (!isThemeOwner() || active?.role !== 'admin' || !active.emailVerified) return
    const target = path(active.room, 'themeOptions/restricted')
    const existing = await get(target)
    if (session.value === active && existing.val() !== true) await set(target, true)
  }

  function primaryRoom() {
    if (session.value?.role !== 'admin' || !session.value.owner) throw new Error('Доступно только владельцу комнаты')
    return session.value.room
  }

  async function deleteRoomAndLogout() {
    const room = primaryRoom()
    const user = auth().currentUser
    if (!user) throw new Error('Войдите как владелец комнаты')
    if (deletingRoom) return
    deletingRoom = true
    const round = generation
    try {
      await update(databaseRef(), {
        [`rooms/${room}`]: null,
        ...(room === user.uid ? {} : { [`ownedRooms/${user.uid}/${room}`]: null }),
      })
      if (round === generation && auth().currentUser === user) await logout()
    } finally { deletingRoom = false }
  }

  async function restoreRoom() {
    const room = primaryRoom()
    await remove(databaseRef(`roomArchives/${room}`))
  }

  function switchOwnedRoom(id: string) {
    if (id === primaryRoom()) return
    const user = auth().currentUser
    if (!user || !ownedRooms.value.some((room) => room.id === id)) throw new Error('Комната не найдена')
    localStorage.setItem(`${OWNED_ROOM}${user.uid}`, id)
    activateOwnedRoom(user, id, generation)
  }

  async function createRoom(name: string) {
    primaryRoom()
    const user = auth().currentUser
    if (!user) throw new Error('Войдите как владелец комнаты')
    const title = name.trim()
    if (!title || title.length > 60) throw new Error('Введите название комнаты (до 60 символов)')
    const round = generation
    const data = { id: `${user.uid}_${crypto.randomUUID()}`, name: title }
    await set(databaseRef(`ownedRooms/${user.uid}/${data.id}`), { name: title })
    if (round !== generation) return
    if (!ownedRooms.value.some((item) => item.id === data.id)) ownedRooms.value = [...ownedRooms.value, data]
    switchOwnedRoom(data.id)
  }

  function canManageArchives() {
    const active = session.value
    return active?.role === 'admin' && active.emailVerified && active.email === THEME_OWNER_EMAIL
  }

  async function expiredArchives() {
    if (!canManageArchives()) throw new Error('Доступно только разработчику')
    const offset: unknown = (await get(databaseRef('.info/serverTimeOffset'))).val()
    const cutoff = Date.now() + (typeof offset === 'number' ? offset : 0) - ROOM_ARCHIVE_TTL - 1000
    const snapshot = await get(query(databaseRef('roomArchives'), orderByChild('archivedAt'), endAt(cutoff), limitToFirst(100)))
    const entries: { id: string; ownerId: string; archivedAt: number }[] = []
    snapshot.forEach((entry) => {
      const ownerId: unknown = entry.child('ownerId').val()
      const archivedAt: unknown = entry.child('archivedAt').val()
      if (entry.key && typeof ownerId === 'string' && typeof archivedAt === 'number') entries.push({ id: entry.key, ownerId, archivedAt })
    })
    return entries
  }

  async function deleteExpiredArchive(id: string, ownerId: string) {
    if (!canManageArchives() || !roomPattern.test(id) || !roomPattern.test(ownerId)) throw new Error('Нет доступа к удалению архива')
    await update(databaseRef(), {
      [`rooms/${id}`]: null,
      [`roomArchives/${id}`]: null,
      ...(id !== ownerId ? { [`ownedRooms/${ownerId}/${id}`]: null } : {}),
    })
  }

  function watchAdministrator(participantId: string, callback: (email: string) => void, onError: (error: Error) => void) {
    return onValue(path(primaryRoom(), `administrators/${databaseKey(participantId)}`), (snap) => callback(snap.child('email').val() ?? ''), onError)
  }

  function watchAdministratorBadges(callback: (badges: Map<string, 'admin' | 'coadmin'>) => void) {
    const active = session.value
    if (active?.role !== 'admin' || !active.owner) return () => {}
    const ownerEmail = active.email.trim().toLowerCase()
    return onValue(path(active.room, 'administrators'), (snap) => {
      if (session.value !== active) return
      const badges = new Map<string, 'admin' | 'coadmin'>()
      snap.forEach((invite) => {
        const email = invite.child('email').val()
        if (invite.key && typeof email === 'string' && email.trim()) {
          badges.set(invite.key, email.trim().toLowerCase() === ownerEmail ? 'admin' : 'coadmin')
        }
      })
      callback(badges)
    }, () => { if (session.value === active) callback(new Map()) })
  }

  async function setAdministrator(participantId: string, email: string | null) {
    const room = primaryRoom()
    const key = databaseKey(participantId)
    const value = email === null ? null : adminEmail(email)
    const result = await runTransaction(path(room, 'administrators'), (invites: Record<string, { email: string }> | null) => {
      const entries = Object.entries(invites ?? {}).filter(([id]) => id !== key)
      if (value && entries.some(([, invite]) => invite.email === value)) return
      if (value) entries.push([key, { email: value }])
      return Object.fromEntries(entries)
    }, { applyLocally: false })
    if (!result.committed) throw new Error('Эта почта уже назначена другому профилю')
  }

  return { enabled, session, archive, archiveLoading, deleteRoomAndLogout, restoreRoom, ownedRooms, switchOwnedRoom, createRoom, canManageArchives, expiredArchives, deleteExpiredArchive, pending, notice, canEditAssigned, eventManagement, verificationEmail, initialize, loginAdmin, confirmAdminPassword, resetAdminPassword,
    loginParticipant, logout, refreshVerification, sendVerification, watchAccounts, watchRequests, saveAccount,
    removeAccount, approveDevice, removeDevice, watchEditor, setEditor, watchEventManagement, setEventManagement, watchAdministrator, setAdministrator,
    isThemeOwner, watchRestrictedThemes, watchAppearance, saveAppearance, watchAdministratorBadges }
})
