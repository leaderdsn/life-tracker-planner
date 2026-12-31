import type { DismissEffect } from '@/shared/lib'

import './dismissScene.sass'

type Scene = Exclude<DismissEffect, 'deflate' | 'shatter'>

function frames(effect: Scene, distance: number): Keyframe[] {
  switch (effect) {
    case 'plane':
      return [
        { clipPath: 'polygon(0 0,100% 0,100% 100%,0 100%)', transform: 'scale(1)' },
        { offset: .24, clipPath: 'polygon(0 0,100% 35%,75% 64%,0 100%)', transform: 'scale(.9)' },
        { offset: .47, clipPath: 'polygon(0 0,100% 45%,18% 83%,32% 51%)', transform: 'rotate(-8deg) scale(.8)' },
        { clipPath: 'polygon(0 0,100% 45%,18% 83%,32% 51%)', transform: `translate(${distance}px,-22vh) rotate(-17deg) scale(.34)` },
      ]
    case 'leaf':
      return [
        { borderRadius: '12px', transform: 'scale(1)' },
        { offset: .22, borderRadius: '4% 85%', transform: 'translate(0,0) rotate(-15deg) scale(.66)' },
        { offset: .48, borderRadius: '4% 85%', transform: 'translate(8vw,4vh) rotate(24deg) scale(.48)' },
        { offset: .75, borderRadius: '4% 85%', transform: 'translate(-4vw,14vh) rotate(-29deg) scale(.31)' },
        { borderRadius: '4% 85%', transform: 'translate(3vw,23vh) rotate(9deg) scale(.18)', opacity: 0 },
      ]
    case 'stamp':
      return [{ transform: 'translateY(-28px) rotate(-12deg) scale(1.7)', opacity: 0 },
        { offset: .28, transform: 'rotate(-9deg) scale(.9)', opacity: 1 },
        { transform: 'rotate(-9deg) scale(1)', opacity: 0 }]
    case 'bubble':
      return [{ borderRadius: '12px', transform: 'scale(1)' },
        { offset: .52, borderRadius: '50%', transform: 'translateY(-12px) scale(var(--round-x),1.12)' },
        { offset: .72, borderRadius: '50%', transform: 'translateY(-14px) scale(var(--round-x),1.24)', opacity: 1 },
        { borderRadius: '50%', transform: 'translateY(-16px) scale(calc(var(--round-x) * 1.24),1.48)', opacity: 0 }]
    case 'ticket':
      return [{ transform: 'rotate(0)' }, { offset: .3, transform: 'rotate(-4deg)' },
        { transform: 'translate(27px,34px) rotate(36deg)', opacity: 0 }]
    case 'shot':
      return [{ transform: 'scale(.25)', opacity: 1 }, { offset: .22, transform: 'scale(1.2)', opacity: 1 },
        { transform: 'scale(1.65)', opacity: 0 }]
  }
}

const duration = { plane: 1250, stamp: 470, bubble: 760, leaf: 1500, ticket: 540, shot: 280 }

export function playDismissScene(card: HTMLElement, effect: Scene, click: MouseEvent, finished: () => void) {
  const box = card.getBoundingClientRect()
  if (!box.width || !box.height || !card.animate || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
  const scene = document.createElement('div')
  const theme = getComputedStyle(card)
  scene.className = 'dismiss-scene dismiss-scene--' + effect
  scene.setAttribute('aria-hidden', 'true')
  scene.style.cssText = `left:${box.left}px;top:${box.top}px;width:${box.width}px;height:${box.height}px`
  scene.style.setProperty('--skin', document.documentElement.classList.contains('transparent-panels') ? theme.backgroundColor : theme.getPropertyValue('--app-card'))
  scene.style.setProperty('--ink', theme.color)
  scene.style.setProperty('--round-x', String(box.height / box.width))
  if (effect === 'plane' || effect === 'leaf' || effect === 'bubble') {
    const title = document.createElement('span')
    title.className = 'dismiss-scene__title'
    title.textContent = card.querySelector('.guest-card__title')?.textContent ?? ''
    scene.append(title)
  }
  if (effect === 'stamp') scene.textContent = 'ГОТОВО'
  if (effect === 'shot') {
    scene.style.left = (click.detail ? click.clientX : box.left + box.width / 2) - 22 + 'px'
    scene.style.top = (click.detail ? click.clientY : box.top + box.height / 2) - 22 + 'px'
  }
  const host = document.fullscreenElement ?? document.body
  host.append(scene)
  const animation = scene.animate(frames(effect, innerWidth - box.left + box.width), { duration: duration[effect], easing: 'ease-out', fill: 'both' })
  const cleanup = () => { animation.onfinish = null; animation.cancel(); scene.remove() }
  animation.onfinish = () => { cleanup(); finished() }
  return cleanup
}
