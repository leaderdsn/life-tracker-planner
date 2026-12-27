export const CALENDAR_THEMES = {
  standard: 'Стандартная', winter: 'Зима', spring: 'Весна', summer: 'Лето', autumn: 'Осень',
  'new-year': 'Новый год', 'womens-day': '8 Марта', 'february-23': '23 Февраля',
  'victory-day': 'День Победы', 'russia-day': 'День России', 'unity-day': 'День народного единства',
  'airborne-day': 'День ВДВ', 'special-forces-day': 'День спецназа ГРУ', 'intelligence-day': 'День разведки',
  kupala: 'Иван Купала', easter: 'Пасха', maslenitsa: 'Масленица', birthday: 'День рождения',
} as const

export type CalendarTheme = keyof typeof CALENDAR_THEMES
export const isCalendarTheme = (value: string): value is CalendarTheme => Object.prototype.hasOwnProperty.call(CALENDAR_THEMES, value)

const restrictedThemes = new Set<CalendarTheme>(['airborne-day', 'special-forces-day', 'intelligence-day'])
export const isThemeAvailable = (theme: CalendarTheme, eligible: boolean) => eligible || !restrictedThemes.has(theme)
