export const CALENDAR_THEMES = {
  standard: 'Стандартная', winter: 'Зима', spring: 'Весна', summer: 'Лето', autumn: 'Осень',
  'new-year': 'Новый год', 'womens-day': 'Международный женский день', 'february-23': 'День защитника Отечества',
  'victory-day': 'День Победы', 'russia-day': 'День России', 'unity-day': 'День народного единства',
  christmas: 'Рождество Христово', 'spring-labor': 'Праздник Весны и Труда',
  'airborne-day': 'День ВДВ', 'special-forces-day': 'День спецназа ГРУ', 'intelligence-day': 'День разведки',
  kupala: 'Иван Купала', easter: 'Пасха', maslenitsa: 'Масленица', birthday: 'День рождения',
} as const

export type CalendarTheme = keyof typeof CALENDAR_THEMES
export const FEDERAL_HOLIDAYS = {
  'new-year': 'Новогодние каникулы · 1–8 января',
  christmas: 'Рождество Христово · 7 января',
  'february-23': 'День защитника Отечества · 23 февраля',
  'womens-day': 'Международный женский день · 8 марта',
  'spring-labor': 'Праздник Весны и Труда · 1 мая',
  'victory-day': 'День Победы · 9 мая',
  'russia-day': 'День России · 12 июня',
  'unity-day': 'День народного единства · 4 ноября',
} as const

export type FederalHoliday = keyof typeof FEDERAL_HOLIDAYS
export const isFederalHoliday = (value: string): value is FederalHoliday => Object.prototype.hasOwnProperty.call(FEDERAL_HOLIDAYS, value)
export const isCalendarTheme = (value: string): value is CalendarTheme => Object.prototype.hasOwnProperty.call(CALENDAR_THEMES, value)

const restrictedThemes = new Set<CalendarTheme>(['airborne-day', 'special-forces-day', 'intelligence-day'])
export const isThemeAvailable = (theme: CalendarTheme, eligible: boolean) => eligible || !restrictedThemes.has(theme)
