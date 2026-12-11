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
 * Mechanical paper-feed + release chime synced to the dispenser animation.
 * Returns a cleanup callback to stop audio early if the modal closes.
 */
export function playPrintStrip(enabled = true): () => void {
  if (!enabled) return () => {}
  const ctx = getAudioContext()
  if (!ctx) return () => {}

  const now = ctx.currentTime
  const feedDuration = 2.6

  // Filtered noise simulating photo paper sliding through the dispenser chute
  const sampleCount = Math.floor(ctx.sampleRate * feedDuration)
  const noiseBuf = ctx.createBuffer(1, sampleCount, ctx.sampleRate)
  const data = noiseBuf.getChannelData(0)
  for (let i = 0; i < sampleCount; i++) {
    data[i] = Math.random() * 2 - 1
  }

  const noiseSrc = ctx.createBufferSource()
  noiseSrc.buffer = noiseBuf

  const filter = ctx.createBiquadFilter()
  filter.type = 'bandpass'
  filter.frequency.setValueAtTime(1100, now)
  filter.frequency.linearRampToValueAtTime(1550, now + feedDuration)
  filter.Q.setValueAtTime(1.6, now)

  const noiseGain = ctx.createGain()
  noiseGain.gain.setValueAtTime(0.0001, now)
  noiseGain.gain.linearRampToValueAtTime(0.045, now + 0.15)
  noiseGain.gain.setValueAtTime(0.04, now + feedDuration - 0.35)
  noiseGain.gain.exponentialRampToValueAtTime(0.0001, now + feedDuration)

  noiseSrc.connect(filter)
  filter.connect(noiseGain)
  noiseGain.connect(ctx.destination)
  noiseSrc.start(now)
  noiseSrc.stop(now + feedDuration + 0.02)

  // Subtle low motor hum underneath paper feed
  const motorOsc = ctx.createOscillator()
  const motorGain = ctx.createGain()
  motorOsc.type = 'triangle'
  motorOsc.frequency.setValueAtTime(118, now)
  motorOsc.frequency.linearRampToValueAtTime(132, now + feedDuration)
  motorGain.gain.setValueAtTime(0.0001, now)
  motorGain.gain.linearRampToValueAtTime(0.032, now + 0.15)
  motorGain.gain.setValueAtTime(0.028, now + feedDuration - 0.3)
  motorGain.gain.exponentialRampToValueAtTime(0.0001, now + feedDuration)
  motorOsc.connect(motorGain)
  motorGain.connect(ctx.destination)
  motorOsc.start(now)
  motorOsc.stop(now + feedDuration + 0.02)

  // Crisp ready ding as the strip settles into the tray
  const chimeStart = now + feedDuration + 0.05
  const chimeOsc = ctx.createOscillator()
  const chimeGain = ctx.createGain()
  chimeOsc.type = 'sine'
  chimeOsc.frequency.setValueAtTime(880, chimeStart)
  chimeGain.gain.setValueAtTime(0.0001, chimeStart)
  chimeGain.gain.linearRampToValueAtTime(0.065, chimeStart + 0.012)
  chimeGain.gain.exponentialRampToValueAtTime(0.0001, chimeStart + 0.28)
  chimeOsc.connect(chimeGain)
  chimeGain.connect(ctx.destination)
  chimeOsc.start(chimeStart)
  chimeOsc.stop(chimeStart + 0.3)

  return () => {
    try {
      noiseSrc.stop()
    } catch {
      // already stopped
    }
    try {
      motorOsc.stop()
    } catch {
      // already stopped
    }
    try {
      chimeOsc.stop()
    } catch {
      // already stopped
    }
  }
}
