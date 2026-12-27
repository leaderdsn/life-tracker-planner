import { addDays, isBirthdayOn, toIsoDate } from '@/shared/lib'

import type { CalendarTheme } from '../config/calendarThemes'

/** Julian computus, converted to the Gregorian calendar for the local civil date. */
export function orthodoxEaster(year: number): Date {
  const d = (19 * (year % 19) + 15) % 30
  const e = (2 * (year % 4) + 4 * (year % 7) - d + 34) % 7
  const day = d + e + 114
  const offset = Math.floor(year / 100) - Math.floor(year / 400) - 2
  return new Date(year, Math.floor(day / 31) - 1, day % 31 + 1 + offset)
}

export { isBirthdayOn }

export function calendarTheme(date: Date, birthdays: string[], restricted: boolean): CalendarTheme {
  const iso = toIsoDate(date)
  const day = iso.slice(5)
  if (birthdays.some((birthday) => isBirthdayOn(birthday, date))) return 'birthday'
  if (day === '03-08') return 'womens-day'
  if (day === '02-23') return 'february-23'
  if (day === '05-09') return 'victory-day'
  if (day === '06-12') return 'russia-day'
  if (day === '07-07') return 'kupala'
  if (day === '11-04') return 'unity-day'
  if (restricted && day === '11-05') return 'intelligence-day'
  if (restricted && day === '08-02') return 'airborne-day'
  if (restricted && day === '10-24') return 'special-forces-day'
  const easter = orthodoxEaster(date.getFullYear())
  if (iso === toIsoDate(easter)) return 'easter'
  if (iso >= toIsoDate(addDays(easter, -55)) && iso <= toIsoDate(addDays(easter, -49))) return 'maslenitsa'
  if (day >= '12-25' || day <= '01-08') return 'new-year'
  const month = date.getMonth()
  return month < 2 || month === 11 ? 'winter' : month < 5 ? 'spring' : month < 8 ? 'summer' : 'autumn'
}
