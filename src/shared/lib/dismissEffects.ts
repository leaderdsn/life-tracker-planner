export const dismissEffectLabels = {
  shatter: 'Разбитое стекло',
  deflate: 'Сдувающийся шарик',
  plane: 'Бумажный самолётик',
  stamp: 'Печать «Готово»',
  bubble: 'Мыльный пузырь',
  leaf: 'Падающий лист',
  ticket: 'Билетик',
  shot: 'Выстрел',
} as const

export type DismissEffect = keyof typeof dismissEffectLabels

export function isDismissEffect(value: unknown): value is DismissEffect {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(dismissEffectLabels, value)
}
