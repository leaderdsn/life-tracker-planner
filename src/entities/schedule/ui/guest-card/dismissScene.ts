import { dismissDuration, type DismissEffect } from '@/shared/lib'

import './dismissScene.sass'

type Scene = Exclude<DismissEffect, 'deflate' | 'shatter'>

// Static artwork only. Card titles are inserted separately as text.
const artwork: Record<Scene, string> = {
  plane: '<div class="paper"><i class="paper-back"></i><i class="paper-upper"></i><i class="paper-lower"></i><i class="paper-keel"></i></div>',
  leaf: `<svg viewBox="0 0 200 100" preserveAspectRatio="none" class="wind-leaf">
    <path class="blade" d="M12 82 Q25 28 54 30 L50 23 Q75 25 86 15 L85 20 Q108 9 130 14 Q163 16 191 6 Q173 33 166 48 L160 47 Q142 75 119 77 L122 72 Q76 99 32 82Z"/>
    <path class="veins" d="M1 95 Q24 77 48 73 Q107 64 182 14 M48 73Q45 57 53 40 M71 67Q69 44 82 30 M98 57Q100 36 117 23 M123 46Q133 31 146 26 M56 71Q70 79 87 79 M85 63Q99 70 115 68 M116 51Q130 56 143 51"/>
    </svg>`,
  stamp: `<div class="ink-print">Готово</div><svg viewBox="0 0 120 108" class="rubber-stamp">
    <path fill="#623727" stroke="#382620" stroke-width="2" d="M51 78Q59 57 49 45C24 39 29 9 52 5C77 -1 94 21 80 38Q75 43 68 45Q61 57 70 78Z"/>
    <path fill="none" stroke="#e9b083" stroke-width="4" stroke-linecap="round" d="M42 25Q42 14 54 12"/>
    <path fill="#be875e" stroke="#613b2b" stroke-width="2" d="M17 76Q60 65 103 76L109 86H11Z"/>
    <path fill="#64432f" d="M11 86H109V96H11Z"/><path fill="#302b33" d="M14 96H106V103H14Z"/>
    </svg>`,
  shot: '<i class="impact-hole"></i><i class="impact-flash"></i><div class="impact-smoke"><i></i><i></i><i></i><i></i></div>',
  ticket: '<div class="ticket-body"><b>БИЛЕТ</b><span></span></div><div class="ticket-stub"><b>КОНТРОЛЬ</b><i></i></div>',
  bubble: '<i class="bubble-film"></i><div class="bubble-spray"></div>',
}

function flightPath(scene: HTMLElement, effect: 'leaf' | 'plane', box: DOMRect) {
  const x = box.width / 2
  const y = box.height / 2
  const right = innerWidth - box.left
  const high = innerHeight * .19 - box.top
  const low = innerHeight * .64 - box.top
  const turn = right - Math.min(innerWidth * .12, 100)
  const span = innerWidth * .26
  const path = effect === 'plane'
    ? `M ${x} ${y} C ${x + 30} ${y}, ${turn - span} ${high}, ${turn} ${high} C ${right} ${high}, ${right} ${low}, ${turn - 24} ${low} S ${-box.left} ${low - 60}, ${-box.left - box.width} ${low - 110}`
    : `M ${x} ${y} C ${x - 55} ${y - 12}, ${x - 25} ${y - 85}, ${x + 42} ${y - 67} S ${x + 105} ${y + 23}, ${x + 53} ${y + 16} S ${x + 24} ${y - 70}, ${x + 112} ${y - 75} Q ${right - 20} ${high}, ${right + box.width} ${high - 70}`
  scene.style.setProperty('--route', `path("${path}")`)
}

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
  scene.style.setProperty('--time', dismissDuration[effect] + 'ms')
  // Only developer-authored shapes enter this markup.
  scene.innerHTML = artwork[effect]
  const title = card.querySelector('.guest-card__title')?.textContent ?? ''
  if (effect === 'plane' || effect === 'leaf' || effect === 'bubble') {
    const sheet = document.createElement('div')
    sheet.className = 'card-sheet'
    sheet.textContent = title
    scene.prepend(sheet)
  }
  if (effect === 'plane' || effect === 'leaf') flightPath(scene, effect, box)
  if (effect === 'ticket') scene.querySelector('.ticket-body span')!.textContent = title
  if (effect === 'bubble') {
    const spray = scene.querySelector('.bubble-spray')!
    for (let i = 0; i < 10; i++) {
      const drop = document.createElement('i')
      drop.style.setProperty('--angle', i * 36 + 'deg')
      spray.append(drop)
    }
  }
  if (effect === 'shot') {
    scene.style.left = (click.detail ? click.clientX : box.left + box.width / 2) - 22 + 'px'
    scene.style.top = (click.detail ? click.clientY : box.top + box.height / 2) - 22 + 'px'
  }
  const host = document.fullscreenElement ?? document.body
  host.append(scene)
  const animation = scene.animate([{ opacity: 1 }, { offset: .96, opacity: 1 }, { opacity: 0 }], { duration: dismissDuration[effect], fill: 'both' })
  const cleanup = () => { animation.onfinish = null; animation.cancel(); scene.remove() }
  animation.onfinish = () => { cleanup(); finished() }
  return cleanup
}
