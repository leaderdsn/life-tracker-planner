import { afterEach, describe, expect, it, vi } from 'vitest'

import { playDismissScene } from './dismissScene'

function makeCard() {
  const card = document.createElement('button')
  card.getBoundingClientRect = () => new DOMRect(80, 60, 200, 72)
  const flight = { cancel: vi.fn(), onfinish: null as (() => void) | null }
  const animate = vi.fn(() => flight as unknown as Animation)
  vi.stubGlobal('matchMedia', () => ({ matches: false }))
  Object.defineProperty(HTMLElement.prototype, 'animate', { configurable: true, value: animate })
  return { card, flight, animate }
}

const originalAnimation = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'animate')
afterEach(() => {
  if (originalAnimation) Object.defineProperty(HTMLElement.prototype, 'animate', originalAnimation)
  else Reflect.deleteProperty(HTMLElement.prototype, 'animate')
  vi.unstubAllGlobals()
  document.body.replaceChildren()
})

describe('dismissal scenes', () => {
  it.each(['plane', 'stamp', 'bubble', 'leaf', 'ticket', 'shot'] as const)('plays %s once in the viewport and removes it when finished', (effect) => {
    const { card, flight, animate } = makeCard()
    const finished = vi.fn()
    playDismissScene(card, effect, new MouseEvent('click', { detail: 1, clientX: 120, clientY: 94 }), finished)
    const scene = document.querySelector<HTMLElement>('.dismiss-scene--' + effect)
    expect(scene?.getAttribute('aria-hidden')).toBe('true')
    expect(scene?.style.left).toBe(effect === 'shot' ? '98px' : '80px')
    expect(animate).toHaveBeenCalledOnce()
    flight.onfinish?.()
    expect(finished).toHaveBeenCalledOnce()
    expect(scene?.isConnected).toBe(false)
  })

  it('skips the animation when reduced motion is enabled', () => {
    const { card, animate } = makeCard()
    vi.stubGlobal('matchMedia', () => ({ matches: true }))
    expect(playDismissScene(card, 'shot', new MouseEvent('click'), vi.fn())).toBeUndefined()
    expect(animate).not.toHaveBeenCalled()
  })
})
