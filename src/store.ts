import { create } from 'zustand'
import { normalizeCountdown } from './lib/countdown.mjs'
import { cellCount, getLayout } from './lib/layouts'
import { DEFAULT_STRIP_CAPTION, stripCaptionText } from './lib/stripCaption'

export type Mode = 'solo' | 'live' | 'relay'
export type LiveStyle = 'split' | 'alternating'

const SETTINGS_KEY = 'cham-settings-v1'
const LEGACY_SETTINGS_KEY = 'snapora-settings-v1'
const PHOTOS_KEY = 'cham-photos-v1'
const LEGACY_PHOTOS_KEY = 'snapora-photos-v1'

interface StoredSettings {
  layoutId?: string
  frameId?: string
  mode?: Mode
  liveStyle?: LiveStyle
  countdown?: number
  filterId?: string
  aCells?: number[]
  caption?: string
  soundEnabled?: boolean
  autoSave?: boolean
  memePose?: { enabled?: boolean }
}

function loadStoredSettings(): StoredSettings {
  if (typeof window === 'undefined') return {}
  try {
    const raw =
      window.localStorage.getItem(SETTINGS_KEY) ?? window.localStorage.getItem(LEGACY_SETTINGS_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object') return {}
    const settings = parsed as StoredSettings
    if (typeof settings.caption === 'string' && settings.caption.trim()) {
      settings.caption = stripCaptionText(settings.caption)
    }
    return settings
  } catch {
    return {}
  }
}

function saveStoredSettings(state: BoothState) {
  if (typeof window === 'undefined') return
  try {
    const payload: StoredSettings = {
      layoutId: state.layoutId,
      frameId: state.frameId,
      mode: state.mode,
      liveStyle: state.liveStyle,
      countdown: state.countdown,
      filterId: state.filterId,
      aCells: state.aCells,
      caption: state.caption,
      soundEnabled: state.soundEnabled,
      autoSave: state.autoSave,
      memePose: { enabled: state.poseGuideEnabled },
    }
    window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(payload))
  } catch {
    // Ignore storage quota errors cleanly
  }
}

function loadStoredPhotos(): string[] {
  if (typeof window === 'undefined') return []
  try {
    const raw =
      window.sessionStorage.getItem(PHOTOS_KEY) ?? window.sessionStorage.getItem(LEGACY_PHOTOS_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string') : []
  } catch {
    return []
  }
}

function saveStoredPhotos(photos: string[]) {
  if (typeof window === 'undefined') return
  try {
    if (photos.length === 0) window.sessionStorage.removeItem(PHOTOS_KEY)
    else window.sessionStorage.setItem(PHOTOS_KEY, JSON.stringify(photos))
  } catch {
    // Ignore storage quota errors cleanly
  }
}

/** Default split: every other cell belongs to person A. */
export const alternate = (layoutId: string) =>
  Array.from({ length: cellCount(getLayout(layoutId)) }, (_, i) => i).filter((i) => i % 2 === 0)

interface BoothState {
  layoutId: string
  frameId: string
  mode: Mode
  liveStyle: LiveStyle
  countdown: number
  filterId: string
  /** cells person A shoots in relay mode; the rest belong to B */
  aCells: number[]
  /** final photos, one per cell, raw (mirrored, unfiltered) */
  photos: string[]
  caption: string
  soundEnabled: boolean
  autoSave: boolean
  poseGuideEnabled: boolean

  setLayout: (id: string) => void
  setFrameId: (id: string) => void
  setMode: (m: Mode) => void
  setLiveStyle: (s: LiveStyle) => void
  setCountdown: (n: number) => void
  setFilter: (id: string) => void
  setACells: (c: number[]) => void
  setPhotos: (p: string[]) => void
  setCaption: (c: string) => void
  setSoundEnabled: (v: boolean) => void
  setAutoSave: (v: boolean) => void
  setPoseGuideEnabled: (enabled: boolean) => void
}

const initial = loadStoredSettings()
const initialLayout = initial.layoutId || '1x4'

export const useBooth = create<BoothState>((set) => {
  const update = (fn: (state: BoothState) => Partial<BoothState>) =>
    set((state) => {
      const next = { ...state, ...fn(state) }
      saveStoredSettings(next)
      return next
    })

  return {
    layoutId: initialLayout,
    frameId: initial.frameId || 'solid-white',
    mode: initial.mode || 'solo',
    liveStyle: 'alternating',
    countdown: normalizeCountdown(initial.countdown),
    filterId: initial.filterId || 'none',
    aCells:
      Array.isArray(initial.aCells) && initial.aCells.length > 0
        ? initial.aCells
        : alternate(initialLayout),
    photos: loadStoredPhotos(),
    caption: initial.caption ?? DEFAULT_STRIP_CAPTION,
    soundEnabled: initial.soundEnabled ?? true,
    autoSave: initial.autoSave ?? true,
    poseGuideEnabled: initial.memePose?.enabled ?? false,

    setLayout: (layoutId) =>
      update(() => {
        saveStoredPhotos([])
        return {
          layoutId,
          photos: [],
          aCells: alternate(layoutId),
        }
      }),
    setFrameId: (frameId) => update(() => ({ frameId })),
    setMode: (mode) => update(() => ({ mode })),
    setLiveStyle: (liveStyle) => update(() => ({ liveStyle })),
    setCountdown: (countdown) => update(() => ({ countdown: normalizeCountdown(countdown) })),
    setFilter: (filterId) => update(() => ({ filterId })),
    setACells: (aCells) => update(() => ({ aCells })),
    setPhotos: (photos) => {
      saveStoredPhotos(photos)
      set({ photos })
    },
    setCaption: (caption) => update(() => ({ caption })),
    setSoundEnabled: (soundEnabled) => update(() => ({ soundEnabled })),
    setAutoSave: (autoSave) => update(() => ({ autoSave })),
    setPoseGuideEnabled: (poseGuideEnabled) => update(() => ({ poseGuideEnabled })),
  }
})
