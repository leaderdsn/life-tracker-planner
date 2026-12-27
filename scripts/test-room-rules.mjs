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

async function db(path, user, method = 'GET', value, allowed = true) {
  const url = new URL(`${dbURL}/${path}.json`)
  url.searchParams.set('ns', `${project}-default-rtdb`)
  if (user) url.searchParams.set('auth', user.idToken)
  const response = await fetch(url, { method, body: JSON.stringify(value) })
  const body = await response.json()
  assert.equal(response.ok, allowed, `${method} ${path}: ${JSON.stringify(body)}`)
  if (!allowed) assert.match(body.error, /permission denied/i)
  return body
}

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
  const mark = { by: 'participant', status: 'done', at: Date.now() }
  const ownMark = `${data}/completions/e1/2026-03-07`
  const otherMark = `${data}/completions/e2/2026-03-07`
  await db(ownMark, openDevice, 'PUT', mark)
  assert.deepEqual(await db(ownMark, owner), mark)
  await db(otherMark, protectedDevice, 'PUT', mark)
  await db(otherMark, openDevice, 'DELETE', undefined, false)
  await db(otherMark, openDevice, 'PUT', mark, false)
  await db(ownMark, openDevice, 'PATCH', { by: 'admin' }, false)
  await db(ownMark, openDevice, 'DELETE')
  await db(`${data}/profiles/p1`, openDevice, 'PUT', { at: Date.now(), alarmSound: 'bell' })
  await db(`${data}/profiles/p2`, openDevice, 'PUT', { at: Date.now() }, false)
  await db(`${data}/ringing/e1`, openDevice, 'PUT', { startedAt: Date.now(), title: 'Занятие' })
  await db(`${data}/acks/e1`, openDevice, 'PUT', { by: 'guest', at: Date.now() })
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
