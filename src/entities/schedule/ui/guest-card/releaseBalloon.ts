import { dismissDuration } from '@/shared/lib'

import './balloonFlight.sass'

/** Integrate the air jet and drag before playback so frame rate does not affect the flight. */
function balloonFrames(startX: number, startY: number, width: number, height: number) {
  const duration = dismissDuration.deflate / 1000
  const steps = Math.ceil(duration * 60)
  const dt = duration / steps
  const size = Math.min(innerWidth, innerHeight, 850)
  const phase = Math.random() * Math.PI * 2
  const side = startX < innerWidth / 2 ? 1 : -1
  const flight: Keyframe[] = []
  const nozzle: Keyframe[] = []
  let x = startX
  let y = startY
  let vx = 0
  let vy = 0
  let angle = side * (startY < height ? 1.65 : 1.02)
  let spin = 0
  let air = 1

  for (let i = 0; i <= steps; i++) {
    const t = i * dt
    const offset = i / steps
    // The opening twists and briefly pinches shut. Both thrust and recoil follow it.
    const twist = Math.sin(t * 7.8 + phase) + .36 * Math.sin(t * 18.3 - phase)
    const opening = .67 + .33 * Math.sin(t * 12.5 + phase)
    const bend = twist * (.27 + .44 * (1 - air)) * Math.min(1, air * 10)
    const flutter = Math.sin(t * 49 + twist) * Math.min(1, air * 8)
    const breadth = .16 + .84 * Math.sqrt(air)
    const length = .49 + .51 * Math.sqrt(air)
    flight.push({
      offset,
      transform: `translate(${x - startX}px,${y - startY}px) rotate(${angle}rad) skewX(${flutter * 3 + twist * (1 - air) * 5}deg) scale(${breadth},${length})`,
      opacity: Math.min(1, (1 - offset) * 10),
    })
    nozzle.push({ offset, transform: `rotate(${bend}rad) scaleX(${.55 + opening * .55})` })

    const jet = size * 5.2 * air * opening
    const drag = 1.25 + .65 * air
    const dx = Math.sin(angle + bend)
    const dy = -Math.cos(angle + bend)
    const radius = Math.max(width * breadth, height * length) * .46
    const edgeX = Math.max(0, radius - x) - Math.max(0, x + radius - innerWidth)
    const edgeY = Math.max(0, radius - y) - Math.max(0, y + radius - innerHeight)
    vx += (jet * dx - drag * vx + edgeX * 22) * dt
    vy += (jet * dy + size * .52 - drag * vy + edgeY * 22) * dt
    spin += (air * bend * 78 - spin * 1.8 + (1 - air) * Math.sin(2 * angle) * 3) * dt
    angle += spin * dt
    x += vx * dt
    y += vy * dt
    // An empty skin settles against the lower edge instead of bouncing back up.
    if (y > innerHeight - radius && vy > 0) {
      y = innerHeight - radius
      vy = 0
      vx *= .93
      spin *= .92
    }
    air = Math.max(0, air - dt * (.41 + .95 * air) * opening)
  }
  return { flight, nozzle }
}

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
  const label = document.createElement('span')
  label.textContent = title
  body.append(label)
  const neck = document.createElement('span')
  neck.className = 'guest-balloon-flight__neck'
  balloon.append(body, neck)
  balloon.style.setProperty('--latex', skin.backgroundColor)
  balloon.style.setProperty('--gloss', skin.backgroundImage)
  balloon.style.setProperty('--backdrop', skin.backdropFilter || 'none')
  balloon.style.color = skin.color
  balloon.style.width = width + 'px'
  balloon.style.height = height + 'px'
  balloon.style.setProperty('--flight-time', dismissDuration.deflate + 'ms')
  const host = document.fullscreenElement ?? document.body
  host.append(balloon)

  const x = rect.left + rect.width / 2
  const y = rect.top + rect.height / 2
  balloon.style.left = x - width / 2 + 'px'
  balloon.style.top = y - height / 2 + 'px'
  const frames = balloonFrames(x, y, width, height)
  const timing = { duration: dismissDuration.deflate, fill: 'both' } as const
  const flight = balloon.animate(frames.flight, timing)
  const nozzle = neck.animate(frames.nozzle, timing)
  const cleanup = () => {
    flight.onfinish = null
    nozzle.cancel()
    flight.cancel()
    balloon.remove()
  }
  flight.onfinish = () => { cleanup(); finished() }
  return cleanup
}
