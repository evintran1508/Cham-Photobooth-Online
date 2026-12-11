let audioCtx: AudioContext | null = null
let shutterAudio: HTMLAudioElement | null = null
let shutterBuffer: AudioBuffer | null = null
let printAudio: HTMLAudioElement | null = null
let printBuffer: AudioBuffer | null = null
let preloadStarted = false

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null
  if (!audioCtx) {
    const Ctor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (Ctor) audioCtx = new Ctor()
  }
  if (audioCtx && audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {})
  }
  return audioCtx
}

function getShutterAudio(): HTMLAudioElement | null {
  if (typeof window === 'undefined') return null
  if (!shutterAudio) {
    shutterAudio = new Audio('/sounds/shutter.mp3')
    shutterAudio.preload = 'auto'
  }
  return shutterAudio
}

function getPrintAudio(): HTMLAudioElement | null {
  if (typeof window === 'undefined') return null
  if (!printAudio) {
    printAudio = new Audio('/sounds/print.mp3')
    printAudio.preload = 'auto'
  }
  return printAudio
}

function playTone(
  ctx: AudioContext,
  freq: number,
  startOffset: number,
  duration: number,
  peakGain = 0.08,
  type: OscillatorType = 'sine',
) {
  const start = ctx.currentTime + startOffset
  const osc = ctx.createOscillator()
  const gain = ctx.createGain()
  osc.type = type
  osc.frequency.setValueAtTime(freq, start)
  gain.gain.setValueAtTime(0.0001, start)
  gain.gain.linearRampToValueAtTime(peakGain, start + 0.015)
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration)
  osc.connect(gain)
  gain.connect(ctx.destination)
  osc.start(start)
  osc.stop(start + duration + 0.02)
}

function preloadSoundBuffer(
  ctx: AudioContext,
  url: string,
  onDecoded: (decoded: AudioBuffer) => void,
) {
  fetch(url)
    .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error('fetch failed'))))
    .then((buf) => ctx.decodeAudioData(buf))
    .then(onDecoded)
    .catch(() => {})
}

/**
 * Unlocks Web Audio inside a user gesture so iOS/Android timers play cleanly after countdown.
 */
export function unlockAudio() {
  const ctx = getAudioContext()
  if (!ctx || preloadStarted) return
  preloadStarted = true
  preloadSoundBuffer(ctx, '/sounds/shutter.mp3', (decoded) => {
    shutterBuffer = decoded
  })
  preloadSoundBuffer(ctx, '/sounds/print.mp3', (decoded) => {
    printBuffer = decoded
  })
}

export function playBeep(high = false, enabled = true) {
  if (!enabled) return
  const ctx = getAudioContext()
  if (!ctx) return
  const osc = ctx.createOscillator()
  const gain = ctx.createGain()
  osc.type = 'sine'
  osc.frequency.setValueAtTime(high ? 980 : 680, ctx.currentTime)
  gain.gain.setValueAtTime(0.075, ctx.currentTime)
  gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.12)
  osc.connect(gain)
  gain.connect(ctx.destination)
  osc.start()
  osc.stop(ctx.currentTime + 0.13)
}

function playFallbackClick() {
  const ctx = getAudioContext()
  if (!ctx) return
  const now = ctx.currentTime
  const osc = ctx.createOscillator()
  const gain = ctx.createGain()
  osc.type = 'triangle'
  osc.frequency.setValueAtTime(1100, now)
  osc.frequency.exponentialRampToValueAtTime(220, now + 0.015)
  gain.gain.setValueAtTime(0.25, now)
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.018)
  osc.connect(gain)
  gain.connect(ctx.destination)
  osc.start(now)
  osc.stop(now + 0.02)
}

/**
 * Plays the shutter sound via decoded Web Audio buffer (mobile-safe) with HTMLAudio fallback.
 */
export function playShutter(enabled = true) {
  if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
    navigator.vibrate?.(25)
  }
  if (!enabled) return
  const ctx = getAudioContext()
  if (ctx && shutterBuffer) {
    try {
      const src = ctx.createBufferSource()
      src.buffer = shutterBuffer
      src.connect(ctx.destination)
      src.start()
      return
    } catch {
      // fall through to HTMLAudio
    }
  }
  const base = getShutterAudio()
  if (!base) {
    playFallbackClick()
    return
  }
  try {
    const instance = base.cloneNode(true) as HTMLAudioElement
    instance.volume = 1
    instance.play().catch(() => playFallbackClick())
  } catch {
    playFallbackClick()
  }
}

/**
 * Warm ascending 3-note chime when someone enters a room.
 */
export function playRoomJoin(enabled = true) {
  if (!enabled) return
  const ctx = getAudioContext()
  if (!ctx) return
  playTone(ctx, 523.25, 0, 0.14, 0.07, 'sine')
  playTone(ctx, 659.25, 0.08, 0.16, 0.075, 'sine')
  playTone(ctx, 783.99, 0.16, 0.24, 0.08, 'triangle')
}

/**
 * Soft descending 2-note tone when leaving or when a peer leaves the room.
 */
export function playRoomLeave(enabled = true) {
  if (!enabled) return
  const ctx = getAudioContext()
  if (!ctx) return
  playTone(ctx, 587.33, 0, 0.14, 0.07, 'sine')
  playTone(ctx, 392.0, 0.1, 0.22, 0.065, 'triangle')
}

/**
 * Plays the slowed dispenser print sound (/sounds/print.mp3) synced with the strip animation.
 * Returns a cleanup callback to stop audio early if the modal closes.
 */
export function playPrintStrip(enabled = true): () => void {
  if (!enabled) return () => {}
  const ctx = getAudioContext()
  if (ctx && printBuffer) {
    try {
      const src = ctx.createBufferSource()
      src.buffer = printBuffer
      src.connect(ctx.destination)
      src.start()
      return () => {
        try {
          src.stop()
        } catch {
          // already stopped
        }
      }
    } catch {
      // fall through to HTMLAudio
    }
  }

  const base = getPrintAudio()
  if (!base) return () => {}
  try {
    const instance = base.cloneNode(true) as HTMLAudioElement
    instance.volume = 1
    instance.play().catch(() => {})
    return () => {
      try {
        instance.pause()
        instance.currentTime = 0
      } catch {
        // ignore cleanup error
      }
    }
  } catch {
    return () => {}
  }
}
