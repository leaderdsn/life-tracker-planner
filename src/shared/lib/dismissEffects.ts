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

export const dismissDuration: Record<DismissEffect, number> = {
  plane: 3400, leaf: 2900, stamp: 1080, ticket: 1900, shot: 1800, bubble: 1150, shatter: 800, deflate: 2500,
}

export function isDismissEffect(value: unknown): value is DismissEffect {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(dismissEffectLabels, value)
}
