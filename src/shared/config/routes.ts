export const ROUTE_NAMES = {
  all: 'all',
  participant: 'participant',
  guest: 'guest',
  join: 'join',
  login: 'login',
  register: 'register',
  notFound: 'not-found',
} as const

export type RouteName = (typeof ROUTE_NAMES)[keyof typeof ROUTE_NAMES]
