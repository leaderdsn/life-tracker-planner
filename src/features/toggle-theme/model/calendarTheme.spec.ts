import { describe, expect, it } from 'vitest'

import { parseIsoDate, toIsoDate } from '@/shared/lib'

import { isThemeAvailable } from '../config/calendarThemes'

import { calendarTheme, federalHolidayOn, isBirthdayOn, orthodoxEaster } from './calendarTheme'

const on = (value: string, restricted = false, birthdays: string[] = []) => calendarTheme(parseIsoDate(value), birthdays, restricted)

describe('calendar appearance', () => {
  it('switches at the civil boundaries of winter and the New Year period', () => {
    expect(on('2026-11-30')).toBe('autumn')
    expect(on('2026-12-01')).toBe('winter')
    expect(on('2026-12-24')).toBe('winter')
    expect(on('2026-12-25')).toBe('new-year')
    expect(on('2027-01-08')).toBe('new-year')
    expect(on('2027-01-09')).toBe('winter')
    expect(on('2027-03-01')).toBe('spring')
    expect(on('2027-06-01')).toBe('summer')
  })

  it('uses the Orthodox dates, including all seven days of Maslenitsa', () => {
    expect(toIsoDate(orthodoxEaster(2026))).toBe('2026-04-12')
    expect(toIsoDate(orthodoxEaster(2027))).toBe('2027-05-02')
    expect(on('2026-02-15')).toBe('winter')
    expect(on('2026-02-16')).toBe('maslenitsa')
    expect(on('2026-02-22')).toBe('maslenitsa')
    expect(on('2026-02-23')).toBe('february-23')
    expect(on('2026-04-12')).toBe('easter')
  })

  it('uses exact holiday dates and reserves three holidays for the eligible room', () => {
    expect(on('2026-03-08')).toBe('womens-day')
    expect(on('2026-07-07')).toBe('kupala')
    expect(on('2026-11-05')).toBe('autumn')
    expect(on('2026-11-05', true)).toBe('intelligence-day')
    expect(on('2026-08-02')).toBe('summer')
    expect(on('2026-08-02', true)).toBe('airborne-day')
    expect(on('2026-10-24')).toBe('autumn')
    expect(on('2026-10-24', true)).toBe('special-forces-day')
    expect(on('2026-10-25', true)).toBe('autumn')
  })

  it('switches for the new holidays and keeps consecutive November holidays distinct', () => {
    expect(on('2026-05-08')).toBe('spring')
    expect(on('2026-05-09')).toBe('victory-day')
    expect(on('2026-05-10')).toBe('spring')
    expect(on('2026-06-11')).toBe('summer')
    expect(on('2026-06-12')).toBe('russia-day')
    expect(on('2026-06-13')).toBe('summer')
    expect(on('2026-11-03')).toBe('autumn')
    expect(on('2026-11-04')).toBe('unity-day')
    expect(on('2026-11-05', true)).toBe('intelligence-day')
  })

  it('filters the same holidays from the theme selection outside the eligible room', () => {
    const themes = ['airborne-day', 'special-forces-day', 'intelligence-day'] as const
    expect(themes.filter((theme) => isThemeAvailable(theme, false))).toEqual([])
    expect(isThemeAvailable('intelligence-day', true)).toBe(true)
    expect(isThemeAvailable('victory-day', false)).toBe(true)
  })

  it('prioritizes a participant birthday without moving February 29 to another day', () => {
    expect(on('2026-03-08', false, ['2010-03-08'])).toBe('birthday')
    expect(on('2026-03-08', false, ['2028-03-08'])).toBe('womens-day')
    expect(on('2027-02-28', false, ['2012-02-29'])).toBe('winter')
    expect(on('2028-02-29', false, ['2012-02-29'])).toBe('birthday')
  })

  it('distinguishes Christmas and May Day and falls back when a holiday is hidden', () => {
    expect(on('2027-01-07')).toBe('christmas')
    expect(on('2027-05-01')).toBe('spring-labor')
    const christmas = parseIsoDate('2027-01-07')
    expect(federalHolidayOn(christmas, ['christmas'])).toBe('new-year')
    expect(calendarTheme(christmas, [], false, ['christmas', 'new-year'])).toBe('winter')
    expect(calendarTheme(parseIsoDate('2026-05-09'), [], false, ['victory-day'])).toBe('spring')
  })

  it('matches a birthday on the civil date only after the birth date', () => {
    expect(isBirthdayOn('2010-06-12', parseIsoDate('2026-06-12'))).toBe(true)
    expect(isBirthdayOn('2010-06-12', parseIsoDate('2026-06-11'))).toBe(false)
    expect(isBirthdayOn('2028-06-12', parseIsoDate('2026-06-12'))).toBe(false)
    expect(isBirthdayOn('2012-02-29', parseIsoDate('2027-02-28'))).toBe(false)
  })
})
