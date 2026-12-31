import './balloonFlight.sass'

/** Fly in viewport coordinates so the balloon can leave its scrolling column. */
export function releaseBalloon(card: HTMLElement, title: string, finished: () => void) {
  const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  const explicitMotion = !!reducedMotion && card.closest('.guest-board--alarm-motion') !== null
  if (typeof card.animate !== 'function' || (reducedMotion && !explicitMotion)) return
  const rect = card.getBoundingClientRect()
  if (!rect.width || !rect.height) return
  const skin = getComputedStyle(card)
  const width = Math.min(innerWidth * .42, Math.max(90, Math.min(rect.width, 185)))
  const height = width * 1.16
  const balloon = document.createElement('div')
  balloon.className = 'guest-balloon-flight'
  if (explicitMotion) balloon.classList.add('is-alarm-motion')
  balloon.setAttribute('aria-hidden', 'true')
  const body = document.createElement('div')
  body.className = 'guest-balloon-flight__body'
  body.textContent = title
  balloon.append(body)
  balloon.style.setProperty('--latex', skin.backgroundColor)
  balloon.style.setProperty('--gloss', skin.backgroundImage)
  balloon.style.setProperty('--backdrop', skin.backdropFilter || 'none')
  balloon.style.color = skin.color
  balloon.style.width = width + 'px'
  balloon.style.height = height + 'px'
  const host = document.fullscreenElement ?? document.body
  host.append(balloon)

  const x = rect.left + rect.width / 2
  const y = rect.top + rect.height / 2
  const w = innerWidth
  const h = innerHeight
  const side = x < w / 2 ? 1 : -1
  const across = (fraction: number) => w * (side === 1 ? fraction : 1 - fraction)
  // Two looping arcs followed by a low, wavering return to the marked card.
  const path = `path("M ${x} ${y} C ${x + side * w * .18} ${y - h * .22}, ${across(.87)} ${h * .06}, ${across(.83)} ${h * .32} S ${across(.36)} ${h * .77}, ${across(.32)} ${h * .51} S ${across(.65)} ${h * .22}, ${across(.62)} ${h * .49} Q ${across(.53)} ${h * .81}, ${x} ${y}")`
  balloon.style.offsetPath = path
  const flight = balloon.animate([
    { offsetDistance: '0%', transform: 'rotate(-8deg) scale(1, .95)' },
    { offsetDistance: '18%', transform: 'rotate(48deg) scale(.93, 1.04)' },
    { offsetDistance: '42%', transform: 'rotate(157deg) scale(.81, .78)' },
    { offsetDistance: '65%', transform: 'rotate(238deg) scale(.62, .52)' },
    { offsetDistance: '83%', transform: 'rotate(303deg) scale(.56, .32)' },
    { offsetDistance: '100%', transform: 'rotate(365deg) scale(.5, .12)' },
  ], { duration: 2500, easing: 'cubic-bezier(.15,.55,.44,1)', fill: 'both' })
  const cleanup = () => { flight.onfinish = null; flight.cancel(); balloon.remove() }
  flight.onfinish = () => { cleanup(); finished() }
  return cleanup
}
