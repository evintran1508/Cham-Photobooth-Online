let audioCtx: AudioContext | null = null
let shutterAudio: HTMLAudioElement | null = null
let shutterBuffer: AudioBuffer | null = null
let shutterFetchStarted = false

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

/**
 * Unlocks Web Audio inside a user gesture so iOS/Android timers play cleanly after countdown.
 */
export function unlockAudio() {
  const ctx = getAudioContext()
  if (!ctx || shutterFetchStarted) return
  shutterFetchStarted = true
  fetch('/sounds/shutter.mp3')
    .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error('fetch failed'))))
    .then((buf) => ctx.decodeAudioData(buf))
    .then((decoded) => {
      shutterBuffer = decoded
    })
    .catch(() => {})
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
