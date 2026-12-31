import type { DismissEffect } from '../dismissEffects'

export type AlarmSoundName =
  | 'chime'
  | 'bell'
  | 'marimba'
  | 'xylophone'
  | 'harp'
  | 'piano'
  | 'cuckoo'
  | 'soft'
  | 'birds'
  | 'drops'
  | 'beep'
  | 'digital'
  | 'glass'
  | 'gong'
  | 'woodblock'
  | 'ticktock'
  | 'bubbles'
  | 'wind'
  | 'pulse'
  | 'radar'
  | 'doubletone'
  | 'celesta'
  | 'handpan'
  | 'vibraphone'
  | 'flute'
  | 'shimmer'
  | 'nightwave'
  | 'click'
  | 'tap'
  | 'pluck'
  | 'pop'
  | 'token'
  | 'snap'
  | 'knock'
  | 'buzzer'
  | 'sweep'
  | 'klaxon'
  | 'pager'
  | 'tripleburst'
  | 'rise'

export type PlaybackSound = AlarmSoundName | 'birthday' | DismissEffect

export type Note = {
  freq: number
  at: number
  length: number
  noise?: BiquadFilterType
  type?: OscillatorType
  gain?: number
  attack?: number
  /** target frequency of a glide over the note */
  to?: number
}

const LOOP_INTERVAL_MS = 3000
const SILENT = 0.0001

let context: AudioContext | null = null
let loopTimer: ReturnType<typeof setTimeout> | undefined
let stopLoopVoice: (() => void) | undefined

function getContext(): AudioContext | null {
  if (context) return context
  const Ctor =
    window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!Ctor) return null
  context = new Ctor()
  return context
}

const clamp01 = (value: number) => Math.min(1, Math.max(0, Number.isFinite(value) ? value : 0))

const C5 = 523.25
const E5 = 659.25
const G5 = 783.99
const A5 = 880
const C6 = 1046.5

/** a struck tone: the fundamental plus a quickly fading overtone */
function struck(freq: number, at: number, length: number, gain: number, overtone: number): Note[] {
  return [
    { freq, at, length, gain },
    { freq: freq * overtone, at, length: length * 0.35, gain: gain * 0.35 },
  ]
}

const BELL_PARTIALS = [
  { ratio: 1, gain: 1 },
  { ratio: 2.76, gain: 0.45 },
  { ratio: 5.4, gain: 0.22 },
  { ratio: 8.93, gain: 0.1 },
]

const DROPS: [number, number][] = [
  [0, 700],
  [0.45, 900],
  [0.85, 600],
  [1.35, 800],
]

const chirp = (at: number, freq: number, to: number): Note => ({ freq, to, at, length: 0.11, gain: 0.3, attack: 0.01 })

const pattern = (steps: [at: number, freq: number][], tone: Omit<Note, 'at' | 'freq'>): Note[] =>
  steps.map(([at, freq]) => ({ ...tone, at, freq }))

export const SOUND_GENERATORS: Readonly<Record<AlarmSoundName, () => Note[]>> = {
  chime: () => [E5, G5, C6].map((freq, index) => ({ freq, at: index * 0.18, length: 1.2, gain: 0.5 })),
  bell: () =>
    [0, 0.9].flatMap((at) =>
      BELL_PARTIALS.map(({ ratio, gain }) => ({ freq: C5 * ratio, at, length: 2.2, gain: gain * 0.4 })),
    ),
  marimba: () => [C5, E5, G5, E5, C6].flatMap((freq, i) => struck(freq, i * 0.22, 0.55, 0.55, 4)),
  xylophone: () => [G5, C6, E5 * 2, G5 * 2, E5 * 2, C6].flatMap((freq, i) => struck(freq, i * 0.13, 0.4, 0.4, 3)),
  harp: () =>
    [C5, E5, G5, C6, E5 * 2, G5 * 2].flatMap((freq, i): Note[] => [
      { freq, at: i * 0.14, length: 1.1, gain: 0.4, type: 'triangle' },
      { freq: freq * 2, at: i * 0.14, length: 0.4, gain: 0.1 },
    ]),
  piano: () =>
    [C5, E5, G5, C6].flatMap((freq, i): Note[] => [
      { freq, at: i * 0.32, length: 1.3, gain: 0.45, type: 'triangle', attack: 0.006 },
      { freq: freq * 2, at: i * 0.32, length: 0.7, gain: 0.14 },
      { freq: freq * 3, at: i * 0.32, length: 0.3, gain: 0.06 },
    ]),
  cuckoo: () =>
    [0, 0.8].flatMap((base): Note[] => [
      { freq: G5, at: base, length: 0.32, gain: 0.5, attack: 0.03 },
      { freq: E5, at: base + 0.4, length: 0.4, gain: 0.5, attack: 0.03 },
    ]),
  soft: () => [
    { freq: 392, at: 0, length: 2, gain: 0.45, attack: 0.5, to: C5 },
    { freq: 784, at: 0.1, length: 1.9, gain: 0.12, attack: 0.6, to: C6 },
  ],
  birds: () => [
    chirp(0, 2600, 3600),
    chirp(0.16, 2800, 3900),
    chirp(0.32, 3000, 2400),
    chirp(0.8, 2400, 3400),
    chirp(0.95, 3200, 4000),
    chirp(1.1, 3800, 2600),
    chirp(1.26, 2600, 3500),
  ],
  drops: () =>
    DROPS.flatMap(([at, freq]): Note[] => [
      { freq, to: freq * 2, at, length: 0.16, gain: 0.5, attack: 0.005 },
      { freq: freq * 0.9, to: freq * 1.8, at: at + 0.14, length: 0.2, gain: 0.12, attack: 0.005 },
    ]),
  beep: () => [0, 0.22, 0.44].map((at): Note => ({ freq: A5, at, length: 0.14, type: 'square', gain: 0.25 })),
  digital: () =>
    [0, 0.5, 1, 1.5].flatMap((base) =>
      [0, 0.12, 0.24, 0.36].map((offset): Note => ({
        freq: 1760,
        at: base + offset,
        length: 0.07,
        type: 'square',
        gain: 0.16,
      })),
    ),
  glass: () => [0, 0.55].flatMap((at, i) => struck(1180 + i * 143, at, 0.95, 0.36, 2.71)),
  gong: () => [
    { freq: 169, at: 0, length: 1.8, gain: 0.45, attack: 0.03 },
    { freq: 281, at: 0, length: 1.4, gain: 0.22, attack: 0.05, to: 268 },
    { freq: 615, at: 0, length: 0.68, gain: 0.12 },
  ],
  woodblock: () => [0, 0.15, 0.69].flatMap((at, i) => struck(i === 1 ? 520 : 690, at, 0.13, 0.46, 1.62)),
  ticktock: () => [0, 0.38, 0.76, 1.14].map((at, i): Note => ({
    freq: i % 2 ? 410 : 1100, at, length: 0.065, type: 'triangle', gain: 0.34, attack: 0.003,
  })),
  bubbles: () => [0, 0.24, 0.4, 0.78].map((at, i) => ({
    freq: 310 + i * 80, to: 540 + i * 60, at, length: 0.17, gain: 0.32, attack: 0.035,
  })),
  wind: () => [
    { freq: 285, to: 360, at: 0, length: 1.65, gain: 0.28, attack: 0.58, type: 'triangle' },
    { freq: 573, to: 715, at: 0.14, length: 1.4, gain: 0.1, attack: 0.48 },
  ],
  pulse: () => [0, 0.17, 0.6, 0.77].map((at): Note => ({
    freq: 390, to: 305, at, length: 0.12, type: 'triangle', gain: 0.55,
  })),
  radar: () => [0, 0.48, 0.96].map((at) => ({
    freq: 1350, to: 790, at, length: 0.23, gain: 0.36, attack: 0.025,
  })),
  doubletone: () => [0, 0.67].flatMap((at): Note[] => [
    { freq: 740, at, length: 0.16, type: 'triangle', gain: 0.33 },
    { freq: 980, at, length: 0.16, gain: 0.24 },
  ]),
  celesta: () => [932, 664, 1113].flatMap((freq, i) => struck(freq, i * 0.31, 0.8, 0.38, 2.98)),
  handpan: () => [0, 0.39, 0.61].flatMap((at, i) => struck(i === 1 ? 353 : 266, at, 1.15, 0.42, 2.02)),
  vibraphone: () => [0, 0.48].flatMap((at, i) => struck(i === 0 ? 445 : 593, at, 1.1, 0.36, 3.9)),
  flute: () => pattern([[0, 545], [0.56, 630]], { length: 0.57, gain: 0.28, attack: 0.16 }),
  shimmer: () => pattern([[0, 680], [0.14, 686], [0.37, 1040]], { length: 1.2, gain: 0.16, attack: 0.3 }),
  nightwave: () => [
    { freq: 210, to: 255, at: 0, length: 1.85, gain: 0.3, type: 'triangle', attack: 0.42 },
    { freq: 422, to: 385, at: 0.52, length: 1.25, gain: 0.13, attack: 0.38 },
  ],
  click: () => pattern([[0, 1690], [0.13, 1440], [0.83, 1690]], { length: 0.025, gain: 0.3, attack: 0.002, type: 'triangle' }),
  tap: () => pattern([[0, 410], [0.35, 510], [0.81, 410]], { length: 0.055, gain: 0.42, attack: 0.004 }),
  pluck: () => pattern([[0, 620], [0.7, 620]], { length: 0.19, gain: 0.36, attack: 0.007, type: 'triangle' }),
  pop: () => [0, 0.74].map((at) => ({ freq: 560, to: 200, at, length: 0.1, gain: 0.35, attack: 0.019 })),
  token: () => pattern([[0, 930], [0.08, 1460], [0.72, 1860]], { length: 0.105, gain: 0.27, attack: 0.006 }),
  snap: () => pattern([[0, 2100], [0.42, 1880], [0.82, 2100]], { length: 0.035, gain: 0.19, attack: 0.002, type: 'sawtooth' }),
  knock: () => pattern([[0, 220], [0.14, 261], [0.64, 220]], { length: 0.19, gain: 0.45, attack: 0.004, type: 'triangle' }),
  buzzer: () => pattern([[0, 270], [0.57, 270]], { length: 0.29, type: 'square', gain: 0.23 }),
  sweep: () => [0, 0.65].map((at): Note => ({ freq: 570, to: 1250, at, length: 0.34, gain: 0.3, type: 'triangle' })),
  klaxon: () => pattern([[0, 455], [0.52, 380], [1.04, 455]], { length: 0.39, gain: 0.2, attack: 0.03, type: 'sawtooth' }),
  pager: () => pattern([[0, 1390], [0.14, 960], [0.75, 1390], [0.89, 960]], { length: 0.1, gain: 0.21, type: 'square' }),
  tripleburst: () => pattern([[0, 1050], [0.18, 1050], [0.36, 1050], [0.97, 1050]], { length: 0.12, gain: 0.31, type: 'triangle' }),
  rise: () => pattern([[0, 540], [0.46, 710], [0.92, 940]], { length: 0.3, gain: 0.29, attack: 0.06, type: 'sawtooth' }),
}

// Mildred J. Hill, “Good-Morning to All”, Song Stories for the Kindergarten,
// Clayton F. Summy, 1896, p. 3: https://archive.org/download/SongStoriesForTheKindergarten/ss015.gif
function birthdayNotes(): Note[] {
  const melody = [
    [62, 1], [64, 1], [62, 1], [67, 1], [66, 2],
    [62, 1], [64, 1], [62, 1], [69, 1], [67, 2],
    [62, 1], [74, 1], [71, 1], [67, 1], [66, 1], [64, 1],
    [72, 1], [71, 1], [67, 1], [69, 1], [67, 2],
  ] as const
  const beat = 0.3
  let at = 0
  return melody.map(([pitch, beats]) => {
    const note: Note = { freq: 440 * 2 ** ((pitch - 69) / 12), at, length: beat * beats * 0.95, gain: 0.48, type: 'triangle' }
    at += beat * beats
    return note
  })
}

function notesFor(sound: PlaybackSound): Note[] {
  if (sound === 'zipper') return Array.from({ length: 19 }, (_, i) => ({
    at: .08 + i * .039, length: .05, noise: 'bandpass', freq: 1300 + i * 75, to: 750, gain: .22,
  }))
  if (sound === 'foam') return Array.from({ length: 9 }, (_, i) => ({
    at: .54 + i * .081, freq: 720 + (i * 137) % 590, to: 230, length: .042, gain: .13,
  }))
  if (sound === 'camera') return [
    ...struck(1200, .13, .045, .18, 1.7), ...struck(720, .19, .06, .23, 1.3),
    { at: .33, freq: 950, to: 570, noise: 'bandpass', length: .64, gain: .15 },
  ]
  if (sound === 'bulb') return struck(630, .37, .075, .23, 2.8)
  if (sound === 'eraser') return Array.from({ length: 8 }, (_, i) => ({
    at: .11 + i * .13, freq: 1450 - (i % 2) * 420, noise: 'bandpass', length: .115, gain: .23, attack: .023,
  }))
  if (sound === 'darts') return [
    { at: .02, freq: 1100, to: 2800, noise: 'bandpass', length: .21, attack: .09, gain: .18 },
    ...struck(145, .26, .12, .32, 2.3),
  ]
  if (sound === 'stamp') return struck(124, 0.46, 0.12, 0.38, 2.1)
  if (sound === 'bubble') return [{ freq: 820, to: 155, at: 0.77, length: 0.09, gain: 0.26 }]
  if (sound === 'shot') return [
    { freq: 6200, to: 980, at: 0, length: 0.08, noise: 'lowpass', attack: 0.001, gain: 0.72 },
    { freq: 1900, to: 410, at: .055, length: .19, noise: 'bandpass', attack: .003, gain: .23 },
    { freq: 970, to: 320, at: .13, length: .23, noise: 'lowpass', attack: .005, gain: .12 },
    { freq: 165, to: 55, at: 0.015, length: 0.14, gain: 0.32 },
  ]
  if (sound === 'plane' || sound === 'leaf' || sound === 'ticket') {
    const beats = sound === 'plane' ? [.07, .16, .37, .45, .68, .84, 1.05, 1.2] :
      sound === 'leaf' ? [.04, .24, .49, .85, 1.27, 1.64, 2.1] : [.32, .48, .63, .77, .89, .99, 1.07, 1.14, 1.2]
    return beats.map((at, i) => ({
      at, freq: 1460 + (i % 3) * 295, to: 480 + (i % 2) * 210,
      length: sound === 'leaf' ? .42 : .09, noise: 'bandpass', attack: sound === 'leaf' ? .13 : .006, gain: sound === 'ticket' ? .26 : .16,
    }))
  }
  if (sound === 'shatter') {
    // An initial crack followed by irregular, increasingly quiet shard impacts.
    return [
      { freq: 6500, to: 1500, at: 0, length: 0.07, noise: 'highpass', gain: 0.22, attack: 0.001 },
      ...[2200, 3400, 1620, 3850, 2750, 1900, 3170].flatMap((hz, i) =>
        struck(hz, 0.018 + i * i * 0.011, 0.14 - i * 0.009, 0.18 / (1 + i * 0.4), 1.57)),
    ]
  }
  if (sound === 'deflate') {
    // The lip chatters in short bursts, then the remaining air escapes quietly.
    const flutter = Array.from({ length: 25 }, (_, i): Note => ({
      freq: 520 - i * 11 + Math.sin(i * .83) * 64, to: 310 - i * 7,
      at: i * (.034 + i * .0017), length: .063 + i * .0015, attack: .009,
      type: 'triangle', gain: (.1 - i * .0035) * (.8 + .2 * Math.cos(i * .8)),
    }))
    return [
      ...flutter,
      { freq: 3100, to: 900, at: 0, length: .78, noise: 'bandpass', attack: .018, gain: .30 },
      { freq: 1650, to: 560, at: .34, length: 1.53, noise: 'bandpass', attack: .13, gain: .15 },
      { freq: 900, to: 470, at: 1.62, length: .68, noise: 'bandpass', attack: .07, gain: .06 },
    ]
  }
  return sound === 'birthday' ? birthdayNotes() : (SOUND_GENERATORS[sound] ?? SOUND_GENERATORS.chime)()
}

export function soundDuration(sound: PlaybackSound): number {
  return Math.max(...notesFor(sound).map((note) => note.at + note.length))
}

function schedule(ctx: AudioContext, sound: PlaybackSound, volume: number) {
  const master = ctx.createGain()
  master.gain.value = clamp01(volume)
  master.connect(ctx.destination)
  const origin = ctx.currentTime + 0.02
  for (const note of notesFor(sound)) {
    const env = ctx.createGain()
    const start = origin + note.at
    let source: AudioScheduledSourceNode
    let frequency: AudioParam
    if (note.noise) {
      const buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * (note.length + .01)), ctx.sampleRate)
      const samples = buffer.getChannelData(0)
      for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1
      const burst = ctx.createBufferSource()
      const filter = ctx.createBiquadFilter()
      burst.buffer = buffer
      filter.type = note.noise
      burst.connect(filter).connect(env)
      frequency = filter.frequency
      source = burst
    } else {
      const osc = ctx.createOscillator()
      osc.type = note.type ?? 'sine'
      osc.connect(env)
      frequency = osc.frequency
      source = osc
    }
    frequency.setValueAtTime(note.freq, start)
    if (note.to) frequency.exponentialRampToValueAtTime(note.to, start + note.length * 0.8)
    env.gain.setValueAtTime(SILENT, start)
    env.gain.linearRampToValueAtTime(note.gain ?? 0.5, start + Math.min(note.attack ?? 0.012, note.length / 2))
    env.gain.exponentialRampToValueAtTime(SILENT, start + note.length)
    env.connect(master)
    source.start(start)
    source.stop(start + note.length + 0.05)
  }
  return () => master.disconnect()
}

/** Must be called from a user gesture; browsers keep audio suspended until then. */
export async function unlockAudio(): Promise<boolean> {
  try {
    const ctx = getContext()
    if (!ctx) return false
    if (ctx.state !== 'running') {
      await ctx.resume()
    }
    return ctx.state === 'running'
  } catch {
    return false
  }
}

function play(sound: PlaybackSound, volume: number, waitForUnlock = false) {
  const ctx = getContext()
  if (!ctx) return
  if (ctx.state !== 'running') {
    void ctx.resume().catch(() => undefined)
    if (waitForUnlock) return
  }
  return schedule(ctx, sound, volume)
}

export function playOnce(sound: PlaybackSound, volume: number) {
  return play(sound, volume)
}

export function playLoop(sound: PlaybackSound | readonly PlaybackSound[], volume: number, intervalMs = LOOP_INTERVAL_MS): void {
  stopLoop()
  const sounds = typeof sound === 'string' ? [sound] : sound
  let index = 0
  const repeat = () => {
    const current = sounds[index]
    if (!current) return
    stopLoopVoice?.()
    stopLoopVoice = play(current, volume, true)
    index = (index + 1) % sounds.length
    loopTimer = setTimeout(repeat, Math.max(intervalMs, soundDuration(current) * 1000 + 500))
  }
  repeat()
}

export function stopLoop(): void {
  clearTimeout(loopTimer)
  loopTimer = undefined
  stopLoopVoice?.()
  stopLoopVoice = undefined
}

export function isLooping(): boolean {
  return loopTimer !== undefined
}
