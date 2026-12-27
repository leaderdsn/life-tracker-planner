import { getApps, initializeApp } from 'firebase/app'

import { env } from './env'

export function firebaseApp(name = '[DEFAULT]') {
  if (!env.firebase) throw new Error('Firebase не настроен')
  return getApps().find((app) => app.name === name) ?? initializeApp(env.firebase, name)
}
