export const INK_DARK = '#1f2937'
export const INK_LIGHT = '#ffffff'

export function normalizeHex(input: string): string | null {
  const match = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(input.trim())
  if (!match) return null
  const digits = (match[1] as string).toLowerCase()
  const full = digits.length === 3 ? [...digits].map((d) => d + d).join('') : digits
  return `#${full}`
}

function rgbOf(hex: string): [number, number, number] | null {
  const full = normalizeHex(hex)
  if (!full) return null
  return [1, 3, 5].map((i) => Number.parseInt(full.slice(i, i + 2), 16)) as [number, number, number]
}

function luminance([r, g, b]: [number, number, number]): number {
  const lin = (v: number) => {
    const s = v / 255
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b)
}

function hexOf([r, g, b]: [number, number, number]): string {
  return `#${[r, g, b].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`
}

function hslOf([r, g, b]: [number, number, number]): [number, number, number] {
  const [rr, gg, bb] = [r / 255, g / 255, b / 255]
  const max = Math.max(rr, gg, bb)
  const min = Math.min(rr, gg, bb)
  const l = (max + min) / 2
  if (max === min) return [0, 0, l]
  const d = max - min
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
  const h = max === rr ? (gg - bb) / d + (gg < bb ? 6 : 0) : max === gg ? (bb - rr) / d + 2 : (rr - gg) / d + 4
  return [h / 6, s, l]
}

function rgbOfHsl(h: number, s: number, l: number): [number, number, number] {
  const f = (n: number) => {
    const k = (n + h * 12) % 12
    return l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1))
  }
  return [f(0) * 255, f(8) * 255, f(4) * 255]
}

export function richColor(input: string): string {
  const rgb = rgbOf(input)
  if (!rgb) return input
  const [h, s0, l0] = hslOf(rgb)
  const s = s0 < 0.08 ? 0 : Math.min(Math.max(s0, 0.35), 0.7)
  let l = Math.min(l0, 0.36)
  let out = rgbOfHsl(h, s, l)
  while (l > 0.2 && 1.05 / (luminance(out) + 0.05) < 4.6) {
    l = Math.round((l - 0.01) * 100) / 100
    out = rgbOfHsl(h, s, l)
  }
  return hexOf(out)
}

export function readableInk(hex: string): string {
  const rgb = rgbOf(hex)
  if (!rgb) return INK_DARK
  const l = luminance(rgb)
  const dark = (l + 0.05) / (luminance(rgbOf(INK_DARK) as [number, number, number]) + 0.05)
  const light = 1.05 / (l + 0.05)
  return dark >= light ? INK_DARK : INK_LIGHT
}

/** Ink for a surface painted with several colors: judged on their average. */
export function readableInkForAll(colors: readonly string[]): string | null {
  const all = colors.map(rgbOf).filter((c): c is [number, number, number] => c !== null)
  if (all.length === 0) return null
  const avg = [0, 1, 2].map((i) => Math.round(all.reduce((s, c) => s + (c[i] as number), 0) / all.length))
  return readableInk(`#${avg.map((v) => v.toString(16).padStart(2, '0')).join('')}`)
}
