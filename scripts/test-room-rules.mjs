import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { test } from 'node:test'

const project = 'demo-life-tracker'
const authURL = 'http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:'
const dbURL = 'http://127.0.0.1:9000'

async function signUp(email, password = 'example-password') {
  const response = await fetch(`${authURL}signUp?key=fake-api-key`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ returnSecureToken: true, ...(email ? { email, password } : {}) }),
  })
  assert.ok(response.ok, await response.clone().text())
  return response.json()
}

async function db(path, user, method = 'GET', value, allowed = true, params = {}) {
  const url = new URL(`${dbURL}/${path}.json`)
  url.searchParams.set('ns', `${project}-default-rtdb`)
  if (user && user.idToken !== 'owner') url.searchParams.set('auth', user.idToken)
  for (const [key, val] of Object.entries(params)) url.searchParams.set(key, JSON.stringify(val))
  const headers = user?.idToken === 'owner' ? { Authorization: 'Bearer owner' } : undefined
  const response = await fetch(url, { method, headers, body: JSON.stringify(value) })
  const body = await response.json()
  assert.equal(response.ok, allowed, `${method} ${path}: ${JSON.stringify(body)}`)
  if (!allowed) assert.match(body.error, /permission denied/i)
  return body
}

test('only the owner can archive and restore the room without losing its contents', async () => {
  const owner = await signUp(`${randomUUID()}@example.test`)
  const outsider = await signUp(`${randomUUID()}@example.test`)
  const participant = await signUp()
  const room = `rooms/${owner.localId}`
  const schedule = { version: 3, roster: { p1: 'p1' } }
  const accountId = randomUUID()
  await db(`${room}/data/schedule`, owner, 'PUT', schedule)
  await db(`${room}/accounts/anna`, owner, 'PUT', { participantId: 'p1', directory: { id: accountId } })
  await db(`${room}/requests/${participant.localId}`, owner, 'PUT', {
    status: 'approved', login: 'anna', accountId, at: Date.now(), participantId: 'p1', participantKey: 'p1',
  })
  await db(`${room}/data/schedule`, participant)

  const marker = `roomArchives/${owner.localId}`
  const archive = { ownerId: owner.localId, archivedAt: { '.sv': 'timestamp' } }
  await db(marker, outsider, 'PUT', archive, false)
  await db(marker, participant, 'PUT', archive, false)
  await db(marker, owner, 'PUT', { ...archive, archivedAt: 1 }, false)
  await db(marker, owner, 'PUT', archive)
  assert.equal((await db(marker, owner)).ownerId, owner.localId)
  await db(marker, outsider, 'GET', undefined, false)
  await db(`${room}/data/schedule`, participant, 'GET', undefined, false)
  await db(`${room}/data/schedule`, owner, 'PUT', schedule, false)
  await db(`${room}/data/profiles/p1`, participant, 'PUT', { at: Date.now() }, false)
  await db(marker, outsider, 'DELETE', undefined, false)
  await db(marker, owner, 'DELETE')
  assert.deepEqual(await db(`${room}/data/schedule`, participant), schedule)
  assert.equal(await db(marker, owner), null)

  const second = `${owner.localId}_${randomUUID()}`
  const namedRoom = `rooms/${second}`
  const catalog = `ownedRooms/${owner.localId}/${second}`
  await db(catalog, owner, 'PUT', { name: 'Студия' })
  assert.deepEqual(await db(catalog, owner), { name: 'Студия' })
  await db(catalog, outsider, 'GET', undefined, false)
  await db(`ownedRooms/${outsider.localId}/${second}`, outsider, 'PUT', { name: 'Студия' }, false)
  assert.equal(await db(`${namedRoom}/data/schedule`, owner), null)
  await db(`${namedRoom}/data/schedule`, owner, 'PUT', { version: 3, roster: { p2: 'p2' } })
  await db(`${namedRoom}/data/schedule`, participant, 'GET', undefined, false)
  await db(`roomArchives/${second}`, outsider, 'PUT', archive, false)
  await db(`roomArchives/${second}`, owner, 'PUT', archive)
  await db(`${namedRoom}/data/schedule`, owner, 'GET', undefined, false)
  assert.deepEqual(await db(`${room}/data/schedule`, participant), schedule)
  const deletion = { [namedRoom]: null, [catalog]: null }
  await db('', owner, 'PATCH', deletion, false)
  await db(`roomArchives/${second}`, owner, 'DELETE')
  assert.deepEqual(await db(`${namedRoom}/data/schedule`, owner), { version: 3, roster: { p2: 'p2' } })
  await db(namedRoom, owner, 'DELETE', undefined, false)
  await db(catalog, owner, 'DELETE', undefined, false)
  await db('', outsider, 'PATCH', deletion, false)
  await db('', owner, 'PATCH', deletion)
  assert.equal(await db(namedRoom, { idToken: 'owner' }), null)
  assert.equal(await db(catalog, owner), null)
  assert.deepEqual(await db(`${room}/data/schedule`, participant), schedule)
  await db(room, owner, 'DELETE')
  assert.equal(await db(room, owner), null)
})

test('Firebase room isolation, password proof, device approval and assignment permissions', async () => {
  const owner = await signUp(`${randomUUID()}@example.test`)
  const outsiderAdmin = await signUp(`${randomUUID()}@example.test`)
  const protectedEmail = `${randomUUID()}@participant.life-tracker.invalid`
  const credential = await signUp(protectedEmail)
  const openDevice = await signUp()
  const protectedDevice = await signUp()
  const room = `rooms/${owner.localId}`
  const data = `${room}/data`
  const ask = (user) => `${room}/requests/${user.localId}`
  const passwordless = { login: 'anna', status: 'pending', accountId: randomUUID(), at: Date.now() }
  const protectedRequest = { login: 'boris', status: 'pending', accountId: randomUUID(), at: Date.now() }

  const accounts = {
    anna: { participantId: 'p1', directory: { id: passwordless.accountId } },
    boris: { participantId: 'p2', credential: credential.localId, directory: { id: protectedRequest.accountId, email: protectedEmail } },
  }
  await db(`${room}/accounts`, owner, 'PUT', accounts)
  await db(`${data}/schedule`, owner, 'PUT', {
    version: 3, roster: { p1: 'p1', p2: 'p2' }, assignments: { e1: { p1: true }, e2: { p2: true } },
  })
  await db('rooms', owner, 'GET', undefined, false)
  await db(data, outsiderAdmin, 'GET', undefined, false)
  await db(data, outsiderAdmin, 'PUT', {}, false)
  await db(`rooms/${outsiderAdmin.localId}/data/schedule`, outsiderAdmin, 'PUT', { version: 3 })
  await db(`rooms/${outsiderAdmin.localId}/data`, owner, 'GET', undefined, false)
  await db(`rooms/${credential.localId}/data/schedule`, credential, 'PUT', { version: 3 }, false)
  await db(data, null, 'GET', undefined, false)
  await db(`${room}/accounts`, openDevice, 'GET', undefined, false)
  await db(`${room}/accounts/boris/credential`, openDevice, 'GET', undefined, false)
  assert.equal((await db(`${room}/accounts/boris/directory`, openDevice)).email, protectedEmail)
  await db(ask(protectedDevice), protectedDevice, 'PUT', protectedRequest, false)
  await db(ask(protectedDevice), credential, 'PUT', protectedRequest)
  await db(ask(openDevice), openDevice, 'PUT', { ...passwordless, status: 'approved', participantId: 'p1', participantKey: 'p1' }, false)
  await db(ask(openDevice), openDevice, 'PUT', passwordless)
  await db(ask(openDevice), openDevice, 'PATCH', { status: 'approved' }, false)
  await db(ask(openDevice), protectedDevice, 'GET', undefined, false)
  await db(`${data}/schedule`, openDevice, 'GET', undefined, false)
  await db(`${data}/schedule`, credential, 'GET', undefined, false)
  await db(ask(openDevice), owner, 'PATCH', { status: 'approved', participantId: 'p1', participantKey: 'p2' }, false)
  await db(ask(openDevice), owner, 'PATCH', { status: 'approved', participantId: 'p1', participantKey: 'p1' })
  await db(ask(protectedDevice), owner, 'PATCH', { status: 'approved', participantId: 'p2', participantKey: 'p2' })
  await db(`${data}/schedule`, openDevice)
  await db(`${data}/schedule`, protectedDevice)
  await db(`${data}/schedule`, openDevice, 'PATCH', { version: 4 }, false)
  const permissions = `${data}/eventEditors/p1`
  const details = `${data}/schedule/eventDetails`
  const edited = { title: 'Вокал', category: 'activity', start: '08:00', end: '09:00', date: '2026-03-07', remindBefore: 120 }
  await db(permissions, openDevice, 'PUT', true, false)
  await db(`${details}/e1`, openDevice, 'PUT', edited, false)
  await db(permissions, owner, 'PUT', true)
  await db(`${details}/e1`, openDevice, 'PUT', edited)
  assert.deepEqual(await db(`${details}/e1`, owner), edited)
  await db(`${details}/e2`, openDevice, 'PUT', edited, false)
  await db(`${details}/new`, openDevice, 'PUT', edited, false)
  await db(`${details}/e1`, openDevice, 'DELETE', undefined, false)
  await db(`${details}/e1/title`, openDevice, 'DELETE', undefined, false)
  await db(`${details}/e1`, openDevice, 'PATCH', { participantIds: ['p2'], showInAll: false }, false)
  await db(`${details}/e1`, openDevice, 'PATCH', { start: '11:00' }, false)
  await db(`${data}/schedule/assignments/e1`, openDevice, 'DELETE', undefined, false)
  await db(permissions, owner, 'DELETE')
  await db(`${details}/e1`, openDevice, 'PATCH', { title: 'После отзыва' }, false)
  const mark = { by: 'participant', status: 'done', at: Date.now() }
  const ownMark = `${data}/completions/e1/2026-03-07`
  const otherMark = `${data}/completions/e2/2026-03-07`
  await db(ownMark, openDevice, 'PUT', mark)
  assert.deepEqual(await db(ownMark, owner), mark)
  await db(otherMark, protectedDevice, 'PUT', mark)
  await db(otherMark, openDevice, 'DELETE', undefined, false)
  await db(otherMark, openDevice, 'PUT', mark, false)
  await db(ownMark, openDevice, 'PATCH', { by: 'admin' }, false)
  const guestMark = { ...mark, guestBy: 'p1' }
  await db(ownMark, openDevice, 'PUT', guestMark)
  assert.deepEqual(await db(ownMark, owner), guestMark)
  await db(ownMark, openDevice, 'PUT', { ...guestMark, guestBy: 'p2' }, false)
  await db(ownMark, owner, 'PUT', { ...guestMark, by: 'admin' }, false)
  await db(ownMark, openDevice, 'PUT', { ...guestMark, status: 'skipped' }, false)
  await db(ownMark, openDevice, 'DELETE')
  const commonBoardMark = { ...mark, by: 'guest', guestBy: 'p1' }
  await db(ownMark, owner, 'PUT', commonBoardMark)
  assert.deepEqual(await db(ownMark, owner), commonBoardMark)
  await db(ownMark, owner, 'PUT', { ...commonBoardMark, guestBy: 'p2' }, false)
  await db(ownMark, openDevice, 'PUT', commonBoardMark, false)
  await db(ownMark, owner, 'DELETE')
  await db(`${data}/profiles/p1`, openDevice, 'PUT', { at: Date.now(), alarmSound: 'bell' })
  await db(`${data}/profiles/p2`, openDevice, 'PUT', { at: Date.now() }, false)
  await db(`${data}/ringing/e1`, openDevice, 'PUT', { startedAt: Date.now(), title: 'Занятие' })
  await db(`${data}/acks/e1`, openDevice, 'PUT', { by: 'guest', at: Date.now() })
  const alarm = 'e1|2026-03-07'
  const timedAck = `${data}/acks/${alarm}`
  const credit = { participantKey: 'p1', eventKey: 'e1', date: '2026-03-07' }
  const ack = { by: 'guest', at: Date.now(), credit, effect: 'ticket' }
  await db(timedAck, owner, 'PUT', ack, false)
  await db(`${data}/ringing/${alarm}`, owner, 'PUT', { startedAt: Date.now(), title: 'Занятие' })
  await db(timedAck, owner, 'PUT', { ...ack, by: 'admin' }, false)
  await db(timedAck, protectedDevice, 'PUT', ack, false)
  await db(`${room}/administrators/p1`, owner, 'PUT', { email: 'coadmin@example.test' })
  await db(timedAck, owner, 'PUT', ack, false)
  await db(`${room}/administrators/p1`, owner, 'DELETE')
  await db(timedAck, owner, 'PUT', { ...ack, effect: 'random' }, false)
  await db(timedAck, owner, 'PUT', ack)
  await db(timedAck, openDevice, 'PUT', ack, false)
  assert.deepEqual(await db(timedAck, owner), ack)
  await db(`${room}/accounts/boris/directory/id`, owner, 'PUT', randomUUID())
  await db(data, protectedDevice, 'GET', undefined, false)
  await db(otherMark, protectedDevice, 'PUT', mark, false)
  await db(`${data}/schedule/roster/p1`, owner, 'DELETE')
  await db(data, openDevice, 'GET', undefined, false)
  await db(`${data}/schedule/roster/p1`, owner, 'PUT', 'p1')
  await db(ask(openDevice), owner, 'DELETE')
  await db(data, openDevice, 'GET', undefined, false)
  await db('households/old-long-secret-room-key', outsiderAdmin, 'GET', undefined, false)
})

test('participants manage personal entries and can only leave shared entries with the additional grant', async () => {
  const owner = await signUp(`${randomUUID()}@example.test`)
  const devices = [await signUp(), await signUp()]
  const room = `rooms/${owner.localId}`
  const schedule = `${room}/data/schedule`
  const permissions = `${room}/data/eventManagement`
  const details = { title: 'Вокал', category: 'activity', start: '08:00', day: 'mon' }
  await db(schedule, owner, 'PUT', { entriesVersion: 1, roster: { p1: 'p1', p2: 'p2' }, entries: {
    group: { id: 'group', details, members: { p1: true, p2: true } },
    solo: { id: 'solo', details, owner: 'p2' },
  } })
  for (const [index, device] of devices.entries()) {
    const participantId = `p${index + 1}`
    const login = `user${index + 1}`
    const accountId = randomUUID()
    await db(`${room}/accounts/${login}`, owner, 'PUT', { directory: { id: accountId }, participantId })
    await db(`${room}/requests/${device.localId}`, device, 'PUT', { status: 'pending', login, accountId, at: Date.now() })
    await db(`${room}/requests/${device.localId}`, owner, 'PATCH', { status: 'approved', participantId, participantKey: participantId })
  }
  const [first, second] = devices
  const id = randomUUID()
  const personal = `${schedule}/entries/${id}`
  const group = `${schedule}/entries/group`
  await db(`${permissions}/p1`, first, 'PUT', 'own-and-leave', false)
  await db(personal, first, 'PUT', { id, details, owner: 'p1' }, false)
  await db(`${permissions}/p1`, owner, 'PUT', 'own')
  await db(personal, first, 'PUT', { id, details, owner: 'p2' }, false)
  await db(personal, first, 'PUT', { id, details, owner: 'p1', members: { p2: true } }, false)
  await db(personal, first, 'PUT', { id, details: { ...details, category: 'leisure', note: 'Взять билеты\nВстречаемся у входа' }, owner: 'p1' })
  assert.equal((await db(`${personal}/details`, owner)).note, 'Взять билеты\nВстречаемся у входа')
  await db(`${personal}/details/title`, first, 'PUT', 'Правка без разрешения', false)
  await db(`${room}/data/eventEditors/p1`, owner, 'PUT', true)
  await db(`${personal}/details/title`, first, 'PUT', 'Правка с разрешением')
  await db(`${personal}/details`, first, 'PATCH', { category: 'sport', note: '' })
  const mark = { by: 'participant', status: 'done', at: Date.now() }
  await db(`${room}/data/completions/${id}/2026-03-02`, first, 'PUT', mark)
  await db(`${personal}/excluded`, first, 'PATCH', { '2026-03-02': true, '2026-03-16': true })
  assert.deepEqual(await db(`${personal}/excluded`, owner), { '2026-03-02': true, '2026-03-16': true })
  await db(`${room}/data/completions/${id}/2026-03-02`, first, 'PUT', mark, false)
  await db(`${schedule}/entries/solo`, first, 'DELETE', undefined, false)
  await db(group, first, 'DELETE', undefined, false)
  await db(`${group}/members/p1`, first, 'DELETE', undefined, false)
  await db(`${permissions}/p1`, owner, 'PUT', 'own-and-leave')
  await db(`${permissions}/p2`, owner, 'PUT', 'own-and-leave')
  await db(`${group}/members/p2`, first, 'DELETE', undefined, false)
  await db(`${group}/members/p1`, first, 'DELETE')
  assert.deepEqual(await db(`${group}/members`, owner), { p2: true })
  await db(group, second, 'DELETE', undefined, false)
  await db(`${group}/members/p2`, second, 'DELETE', undefined, false)
  await db(`${permissions}/p1`, owner, 'DELETE')
  await db(personal, first, 'DELETE', undefined, false)
  await db(`${permissions}/p1`, owner, 'PUT', 'own')
  await db(personal, first, 'DELETE')
  await db(schedule, owner, 'PUT', { version: 3, roster: { p1: 'p1', p2: 'p2' } }, false)
})

async function authRequest(action, data) {
  const response = await fetch(`${authURL}${action}?key=fake-api-key`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data),
  })
  assert.ok(response.ok, await response.clone().text())
  return response.json()
}

async function verifyEmail(account) {
  await authRequest('sendOobCode', { requestType: 'VERIFY_EMAIL', idToken: account.idToken })
  const response = await fetch(`http://127.0.0.1:9099/emulator/v1/projects/${project}/oobCodes`)
  assert.ok(response.ok)
  const { oobCodes } = await response.json()
  const code = oobCodes.find((entry) => entry.email === account.email && entry.requestType === 'VERIFY_EMAIL')?.oobCode
  assert.ok(code)
  await authRequest('update', { oobCode: code })
  return authRequest('signInWithPassword', { email: account.email, password: 'example-password', returnSecureToken: true })
}

test('only the verified designated owner can enable restricted themes for their own room', async () => {
  const regular = await verifyEmail(await signUp(`${randomUUID()}@example.test`))
  const owner = await signUp('leaderdsn@yandex.ru')
  const setting = `rooms/${owner.localId}/themeOptions/restricted`
  const other = `rooms/${regular.localId}/themeOptions/restricted`
  await db(setting, owner, 'PUT', true, false)
  await db(other, regular, 'PUT', true, false)
  const verified = await verifyEmail(owner)
  await db(other, verified, 'PUT', true, false)
  await db(setting, verified, 'PUT', true)
  await db(setting, regular, 'GET', undefined, false)
  assert.equal(await db(setting, verified), true)
  await db(setting, verified, 'DELETE')

  const expiredRoom = `${regular.localId}_${randomUUID()}`
  const freshRoom = `${regular.localId}_${randomUUID()}`
  const marker = `roomArchives/${expiredRoom}`
  const catalog = `ownedRooms/${regular.localId}/${expiredRoom}`
  const cutoff = Date.now() - 14 * 24 * 60 * 60 * 1000 - 1000
  // Seed historical records using the local emulator's admin credential.
  await db('', { idToken: 'owner' }, 'PATCH', {
    [marker]: { ownerId: regular.localId, archivedAt: cutoff - 1000 },
    [catalog]: { name: 'Expired' },
    [`rooms/${expiredRoom}/data/schedule`]: { version: 3 },
    [`roomArchives/${freshRoom}`]: { ownerId: regular.localId, archivedAt: Date.now() },
    [`ownedRooms/${regular.localId}/${freshRoom}`]: { name: 'Fresh' },
    [`rooms/${freshRoom}/data/schedule`]: { version: 3 },
  })
  const expired = { orderBy: 'archivedAt', endAt: cutoff, limitToFirst: 100 }
  await db('roomArchives', regular, 'GET', undefined, false, expired)
  await db('roomArchives', verified, 'GET', undefined, false)
  assert.deepEqual(Object.keys(await db('roomArchives', verified, 'GET', undefined, true, expired)), [expiredRoom])
  await db(marker, regular, 'DELETE', undefined, false)
  await db(`rooms/${expiredRoom}`, verified, 'GET', undefined, false)
  await db(`rooms/${expiredRoom}`, verified, 'DELETE', undefined, false)
  const deletion = (id) => ({ [`rooms/${id}`]: null, [`roomArchives/${id}`]: null, [`ownedRooms/${regular.localId}/${id}`]: null })
  await db('', verified, 'PATCH', deletion(freshRoom), false)
  await db('', regular, 'PATCH', deletion(expiredRoom), false)
  await db('', verified, 'PATCH', deletion(expiredRoom))
  assert.equal(await db(`rooms/${expiredRoom}`, { idToken: 'owner' }), null)
  assert.equal(await db(catalog, regular), null)
  assert.equal(await db(marker, { idToken: 'owner' }), null)
})

test('only the invited verified email can administer the room; only the owner can delegate', async () => {
  const owner = await signUp(`${randomUUID()}@example.test`)
  const invited = await signUp(`${randomUUID()}@example.test`)
  const unrelated = await verifyEmail(await signUp(`${randomUUID()}@example.test`))
  const room = `rooms/${owner.localId}`
  const grants = `${room}/administrators`
  const claim = `${room}/administratorClaims/${invited.localId}`
  await db(`${room}/data/schedule`, owner, 'PUT', { roster: { p1: 'p1', p2: 'p2' } })
  await db(`${grants}/p1`, owner, 'PUT', { email: '' }, false)
  await db(`${grants}/p1`, owner, 'PUT', { email: invited.email })
  await db(`${grants}/p2`, owner, 'PUT', { email: 'another@example.test' })
  await db(grants, invited, 'GET', undefined, false, { orderBy: 'email', equalTo: invited.email })
  await db(claim, invited, 'PUT', 'p1', false)
  await db(`${room}/administratorClaims/${unrelated.localId}`, unrelated, 'PUT', 'p1', false)
  await db(grants, unrelated, 'GET', undefined, false, { orderBy: 'email', equalTo: invited.email })
  const verified = await verifyEmail(invited)
  assert.deepEqual(await db(grants, verified, 'GET', undefined, true, { orderBy: 'email', equalTo: invited.email }), {
    p1: { email: invited.email },
  })
  await db(`${room}/data`, verified, 'GET', undefined, false)
  await db(claim, verified, 'PUT', 'p1')
  await db(`${room}/data`, verified)
  const profile = `${room}/data/profiles/p2`
  await db(profile, owner, 'PATCH', { at: Date.now(), dismissEffect: 'deflate' })
  await db(profile, verified, 'PATCH', { at: Date.now(), dismissEffect: 'shatter' })
  assert.equal((await db(profile, owner)).dismissEffect, 'shatter')
  for (const dismissEffect of ['plane', 'stamp', 'bubble', 'leaf', 'ticket', 'shot', 'zipper', 'foam', 'camera', 'bulb', 'eraser', 'darts', 'random']) {
    await db(profile, verified, 'PATCH', { dismissEffect })
  }
  await db(profile, verified, 'PATCH', { at: Date.now(), dismissEffect: null })
  assert.equal((await db(profile, owner)).dismissEffect, undefined)
  await db(`${room}/data/schedule/version`, verified, 'PUT', 3)
  await db(`${room}/data/eventEditors/p2`, verified, 'PUT', true)
  await db(`${room}/accounts`, verified)
  await db(`${room}/requests`, verified)
  await db(grants, verified, 'GET', undefined, false)
  await db(`${grants}/p2`, verified, 'PUT', { email: unrelated.email }, false)
  await db(`${grants}/p1`, owner, 'DELETE')
  await db(profile, verified, 'PATCH', { at: Date.now(), dismissEffect: 'shatter' }, false)
  await db(`${room}/data`, verified, 'GET', undefined, false)
  await db(`${room}/data/schedule/version`, verified, 'PUT', 4, false)
  await db(`${room}/accounts`, verified, 'GET', undefined, false)
})
