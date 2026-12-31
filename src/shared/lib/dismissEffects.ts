export const dismissEffectLabels = {
  shatter: 'Разбитое стекло',
  deflate: 'Сдувающийся шарик',
  plane: 'Бумажный самолётик',
  stamp: 'Печать «Готово»',
  bubble: 'Мыльный пузырь',
  leaf: 'Падающий лист',
  ticket: 'Билетик',
  shot: 'Выстрел',
  zipper: 'Молния',
  foam: 'Мыльная пена',
  camera: 'Фотоаппарат',
  bulb: 'Лампочка',
  eraser: 'Ластик',
  darts: 'Дартс',
} as const

export type DismissEffect = keyof typeof dismissEffectLabels

export type DismissPreference = DismissEffect | 'random'

export function isDismissPreference(value: unknown): value is DismissPreference {
  return value === 'random' || isDismissEffect(value)
}

// Draw every animation once per cycle, including across the cycle boundary.
export function createEffectDraw() {
  let remaining: DismissEffect[] = []
  let previous: DismissEffect | undefined
  return (): DismissEffect => {
    if (!remaining.length) remaining = Object.keys(dismissEffectLabels) as DismissEffect[]
    const choices = remaining.filter(effect => effect !== previous)
    const chosen = choices[Math.floor(Math.random() * choices.length)]!
    remaining.splice(remaining.indexOf(chosen), 1)
    previous = chosen
    return chosen
  }
}

export const dismissDuration: Record<DismissEffect, number> = {
  zipper: 1050, foam: 1350, camera: 1400, bulb: 1150, eraser: 1450, darts: 950,
  plane: 3400, leaf: 2900, stamp: 1080, ticket: 1900, shot: 1800, bubble: 1150, shatter: 800, deflate: 2500,
}

export function isDismissEffect(value: unknown): value is DismissEffect {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(dismissEffectLabels, value)
}
