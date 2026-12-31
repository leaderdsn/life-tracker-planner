import { dismissDuration, type DismissEffect } from '@/shared/lib'

import './dismissScene.sass'
import './smallDismissScenes.sass'

type Scene = Exclude<DismissEffect, 'deflate' | 'shatter'>

// Static artwork only. Card titles are inserted separately as text.
const artwork: Record<Scene, string> = {
  zipper: '<div class="zip-track"><i></i><b></b></div>',
  foam: '<div class="foam-wave"></div>',
  camera: '<div class="instant-camera"><i></i></div><div class="photo-slot"><div class="photo-print"></div></div>',
  bulb: '<div class="hanging-bulb"><i class="pi pi-lightbulb"></i><b></b></div>',
  eraser: '<div class="rub-strip"><span></span></div><div class="rub-tool"><i></i><b></b></div>',
  darts: '<div class="dart-target"><svg class="dart" viewBox="0 0 70 35"><path fill="#bcc5ca" stroke="#424751" d="M1 31L40 10l3 4z"/><path fill="#f06458" stroke="#703944" d="M39 11L48 1l16 1-10 8 15 1-13 9-16-5z"/></svg></div>',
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

type Rgba = { r: number; g: number; b: number; a: number }

function parseColor(value: string): Rgba | null {
  const text = value.trim()
  const hex = /^#([0-9a-f]{3,8})$/i.exec(text)
  if (hex) {
    const digits = hex[1] as string
    if (![3, 4, 6, 8].includes(digits.length)) return null
    const full = digits.length <= 4 ? [...digits].map((digit) => digit + digit).join('') : digits
    const channel = (offset: number) => Number.parseInt(full.slice(offset, offset + 2), 16)
    return { r: channel(0), g: channel(2), b: channel(4), a: full.length === 8 ? channel(6) / 255 : 1 }
  }
  const rgb = /^rgba?\(\s*([^)]+)\)$/i.exec(text)
  if (!rgb) return null
  const [channelsPart, alphaPart] = (rgb[1] as string).split('/')
  const parts = (channelsPart as string).trim().split(/[\s,]+/)
  if (parts.length < 3) return null
  const channel = (part: string) => (part.endsWith('%') ? Number.parseFloat(part) * 2.55 : Number.parseFloat(part))
  const alphaText = alphaPart ?? parts[3]
  const alpha = alphaText === undefined ? 1 : alphaText.endsWith('%') ? Number.parseFloat(alphaText) / 100 : Number.parseFloat(alphaText)
  const [r, g, b] = [channel(parts[0] as string), channel(parts[1] as string), channel(parts[2] as string)]
  if ([r, g, b, alpha].some((number) => !Number.isFinite(number))) return null
  return { r, g, b, a: Math.min(1, Math.max(0, alpha)) }
}

/** sRGB `color-mix(in srgb, first amount, second)`, with an alpha-aware fallback for Chrome 109. */
export function mixColor(first: string, second: string, amount: number): string | null {
  const a = parseColor(first)
  const b = parseColor(second)
  if (!a || !b) return null
  const p = Math.min(1, Math.max(0, amount))
  const q = 1 - p
  const alpha = a.a * p + b.a * q
  if (alpha <= 0) return 'rgba(0, 0, 0, 0)'
  const channel = (x: number, y: number) => Math.round((x * a.a * p + y * b.a * q) / alpha)
  const [r, g, bl] = [channel(a.r, b.r), channel(a.g, b.g), channel(a.b, b.b)]
  return alpha < .9995 ? `rgba(${r}, ${g}, ${bl}, ${Number(alpha.toFixed(4))})` : `rgb(${r}, ${g}, ${bl})`
}

export function playDismissScene(card: HTMLElement, effect: Scene, click: MouseEvent, finished: () => void) {
  const box = card.getBoundingClientRect()
  const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  const explicitMotion = !!reducedMotion && card.closest('.guest-board--alarm-motion') !== null
  if (!box.width || !box.height || !card.animate || (reducedMotion && !explicitMotion)) return
  const scene = document.createElement('div')
  const theme = getComputedStyle(card)
  scene.className = 'dismiss-scene dismiss-scene--' + effect
  if (explicitMotion) scene.classList.add('is-alarm-motion')
  scene.setAttribute('aria-hidden', 'true')
  scene.style.cssText = `left:${box.left}px;top:${box.top}px;width:${box.width}px;height:${box.height}px`
  const skin = document.documentElement.classList.contains('transparent-panels') ? theme.backgroundColor : theme.getPropertyValue('--app-card').trim() || theme.backgroundColor
  scene.style.setProperty('--skin', skin)
  scene.style.setProperty('--ink', theme.color)
  // Chrome 109 cannot evaluate color-mix(), including through custom properties.
  const paper = mixColor(skin, theme.color, .9)
  const shade = mixColor(skin, theme.color, .68)
  const blade = mixColor(skin, '#a39642', .42)
  if (paper) scene.style.setProperty('--paper', paper)
  if (shade) scene.style.setProperty('--shade', shade)
  if (blade) scene.style.setProperty('--leaf', blade)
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
  scene.style.setProperty('--accent', theme.getPropertyValue('--ringing-color').trim() || theme.color)
  if (effect === 'camera') {
    const icon = card.querySelector('.event-category-icon')
    if (icon) scene.querySelector('.photo-print')?.append(icon.cloneNode(true))
  }
  if (effect === 'eraser') {
    const hint = card.querySelector<HTMLElement>('.guest-card__hint')
    if (hint) {
      const strip = scene.querySelector<HTMLElement>('.rub-strip')!
      strip.style.background = getComputedStyle(hint).background
      strip.style.color = getComputedStyle(hint).color
      strip.style.height = hint.offsetHeight + 'px'
      strip.querySelector('span')!.textContent = hint.textContent
    }
  }
  if (effect === 'foam') {
    const wave = scene.querySelector('.foam-wave')!
    for (let i = 0; i < 16; i++) {
      const bead = document.createElement('i')
      bead.style.left = (i * 6) + '%'
      bead.style.bottom = (i % 3) * 4 + 'px'
      bead.style.width = 9 + (i * 7) % 14 + 'px'
      bead.style.animationDelay = i * 44 + 'ms'
      wave.append(bead)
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
