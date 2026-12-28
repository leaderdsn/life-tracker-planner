import { addDays, isBirthdayOn, toIsoDate } from '@/shared/lib'

import type { CalendarTheme, FederalHoliday } from '../config/calendarThemes'

/** Julian computus, converted to the Gregorian calendar for the local civil date. */
export function orthodoxEaster(year: number): Date {
  const d = (19 * (year % 19) + 15) % 30
  const e = (2 * (year % 4) + 4 * (year % 7) - d + 34) % 7
  const day = d + e + 114
  const offset = Math.floor(year / 100) - Math.floor(year / 400) - 2
  return new Date(year, Math.floor(day / 31) - 1, day % 31 + 1 + offset)
}

export { isBirthdayOn }

const fixedHolidays: Partial<Record<string, FederalHoliday>> = {
  '01-07': 'christmas', '02-23': 'february-23', '03-08': 'womens-day', '05-01': 'spring-labor',
  '05-09': 'victory-day', '06-12': 'russia-day', '11-04': 'unity-day',
}

export function federalHolidayOn(date: Date, hidden: readonly FederalHoliday[] = []): FederalHoliday | undefined {
  const day = toIsoDate(date).slice(5)
  const holiday = fixedHolidays[day]
  if (holiday && !hidden.includes(holiday)) return holiday
  if (day >= '01-01' && day <= '01-08' && !hidden.includes('new-year')) return 'new-year'
  return undefined
}

export function calendarTheme(date: Date, birthdays: string[], restricted: boolean, hidden: readonly FederalHoliday[] = []): CalendarTheme {
  const iso = toIsoDate(date)
  const day = iso.slice(5)
  if (birthdays.some((birthday) => isBirthdayOn(birthday, date))) return 'birthday'
  const holiday = federalHolidayOn(date, hidden)
  if (holiday) return holiday
  if (day === '07-07') return 'kupala'
  if (restricted && day === '11-05') return 'intelligence-day'
  if (restricted && day === '08-02') return 'airborne-day'
  if (restricted && day === '10-24') return 'special-forces-day'
  const easter = orthodoxEaster(date.getFullYear())
  if (iso === toIsoDate(easter)) return 'easter'
  if (iso >= toIsoDate(addDays(easter, -55)) && iso <= toIsoDate(addDays(easter, -49))) return 'maslenitsa'
  if (day >= '12-25' && !hidden.includes('new-year')) return 'new-year'
  const month = date.getMonth()
  return month < 2 || month === 11 ? 'winter' : month < 5 ? 'spring' : month < 8 ? 'summer' : 'autumn'
}
