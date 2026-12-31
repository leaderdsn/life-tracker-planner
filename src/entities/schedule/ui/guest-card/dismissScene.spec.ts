import { afterEach, describe, expect, it, vi } from 'vitest'

import { mixColor, playDismissScene } from './dismissScene'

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
  it.each(['plane', 'stamp', 'bubble', 'leaf', 'ticket', 'shot', 'zipper', 'foam', 'camera', 'bulb', 'eraser', 'darts'] as const)('plays %s once in the viewport and removes it when finished', (effect) => {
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

  it('honors the guest motion opt-in when reduced motion is enabled', () => {
    const { card, animate } = makeCard()
    const board = document.createElement('div')
    board.className = 'guest-board--alarm-motion'
    board.append(card)
    vi.stubGlobal('matchMedia', () => ({ matches: true }))
    playDismissScene(card, 'plane', new MouseEvent('click'), vi.fn())
    expect(animate).toHaveBeenCalledOnce()
    expect(document.querySelector('.dismiss-scene')?.classList.contains('is-alarm-motion')).toBe(true)
  })

  it('mixes effect colors without CSS color-mix', () => {
    expect(mixColor('#ffffff', '#000000', .9)).toBe('rgb(230, 230, 230)')
    expect(mixColor('rgba(255, 0, 0, 0.5)', 'rgb(0, 0, 255)', .5)).toBe('rgba(85, 0, 170, 0.75)')
    expect(mixColor('not-a-color', '#000000', .5)).toBeNull()
  })
})
