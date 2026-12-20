import { create } from 'zustand'
import { normalizeCountdown } from './lib/countdown.mjs'
import {
  clearDraftPhotos,
  loadDraftMotionClips,
  loadDraftPhotos,
  saveDraftMotionClips,
  saveDraftPhotos,
} from './lib/draftPhotos'
import { cellCount, getLayout } from './lib/layouts'

export type Mode = 'solo' | 'live' | 'relay' | 'upload'
export type LiveStyle = 'split' | 'alternating'

const SETTINGS_KEY = 'cham-settings-v1'
const LEGACY_SETTINGS_KEY = 'snapora-settings-v1'

interface StoredSettings {
  layoutId?: string
  frameId?: string
  mode?: Mode
  liveStyle?: LiveStyle
  countdown?: number
  filterId?: string
  filterIntensity?: number
  aCells?: number[]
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
    return parsed as StoredSettings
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
      filterIntensity: state.filterIntensity,
      aCells: state.aCells,
      soundEnabled: state.soundEnabled,
      autoSave: state.autoSave,
      memePose: { enabled: state.poseGuideEnabled },
    }
    window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(payload))
  } catch {
    // Ignore storage quota errors cleanly
  }
}

/** Default split: every other cell belongs to person A. */
export const alternate = (layoutId: string) =>
  Array.from({ length: cellCount(getLayout(layoutId)) }, (_, i) => i).filter((i) => i % 2 === 0)

let draftVersion = 0
let clipDraftVersion = 0
const canUseIndexedDb = typeof window !== 'undefined' && 'indexedDB' in window

interface BoothState {
  layoutId: string
  frameId: string
  mode: Mode
  liveStyle: LiveStyle
  countdown: number
  filterId: string
  filterIntensity: number
  /** cells person A shoots in relay mode; the rest belong to B */
  aCells: number[]
  /** final photos, one per cell, raw (mirrored, unfiltered) */
  photos: string[]
  photosHydrated: boolean
  /** in-memory motion clip frames captured right before each shutter */
  motionClips: Record<number, string[]>
  soundEnabled: boolean
  autoSave: boolean
  poseGuideEnabled: boolean

  setLayout: (id: string, options?: { keepPhotos?: boolean }) => void
  setFrameId: (id: string) => void
  setMode: (m: Mode) => void
  setLiveStyle: (s: LiveStyle) => void
  setCountdown: (n: number) => void
  setFilter: (id: string) => void
  setFilterIntensity: (v: number) => void
  setACells: (c: number[]) => void
  setPhotos: (p: string[]) => void
  setMotionClips: (clips: Record<number, string[]>) => void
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
    filterIntensity:
      typeof initial.filterIntensity === 'number' && Number.isFinite(initial.filterIntensity)
        ? Math.max(0, Math.min(1, initial.filterIntensity))
        : 1,
    aCells:
      Array.isArray(initial.aCells) && initial.aCells.length > 0
        ? initial.aCells
        : alternate(initialLayout),
    photos: [],
    photosHydrated: !canUseIndexedDb,
    motionClips: {},
    soundEnabled: initial.soundEnabled ?? true,
    autoSave: initial.autoSave ?? true,
    poseGuideEnabled: initial.memePose?.enabled ?? true,

    setLayout: (layoutId, options) =>
      update((state) => {
        if (!options?.keepPhotos) {
          draftVersion++
          clipDraftVersion++
          void clearDraftPhotos().catch(() => {})
        }
        return {
          layoutId,
          photos: options?.keepPhotos ? state.photos : [],
          motionClips: options?.keepPhotos ? state.motionClips : {},
          photosHydrated: options?.keepPhotos ? state.photosHydrated : true,
          aCells: alternate(layoutId),
        }
      }),
    setFrameId: (frameId) => update(() => ({ frameId })),
    setMode: (mode) => update(() => ({ mode })),
    setLiveStyle: (liveStyle) => update(() => ({ liveStyle })),
    setCountdown: (countdown) => update(() => ({ countdown: normalizeCountdown(countdown) })),
    setFilter: (filterId) => update(() => ({ filterId })),
    setFilterIntensity: (v) =>
      update(() => ({ filterIntensity: Math.max(0, Math.min(1, v)) })),
    setACells: (aCells) => update(() => ({ aCells })),
    setPhotos: (photos) => {
      draftVersion++
      void saveDraftPhotos(photos).catch(() => {})
      set({ photos, photosHydrated: true })
    },
    setMotionClips: (motionClips) => {
      clipDraftVersion++
      void saveDraftMotionClips(motionClips).catch(() => {})
      set({ motionClips })
    },
    setSoundEnabled: (soundEnabled) => update(() => ({ soundEnabled })),
    setAutoSave: (autoSave) => update(() => ({ autoSave })),
    setPoseGuideEnabled: (poseGuideEnabled) => update(() => ({ poseGuideEnabled })),
  }
})

if (canUseIndexedDb) {
  const startVersion = draftVersion
  const startClipVersion = clipDraftVersion
  Promise.all([loadDraftPhotos(), loadDraftMotionClips().catch(() => ({}))])
    .then(([loaded, loadedClips]) => {
      const patch: Partial<BoothState> = {}
      if (draftVersion === startVersion) {
        patch.photosHydrated = true
        if (loaded.length > 0) patch.photos = loaded
      }
      if (clipDraftVersion === startClipVersion && Object.keys(loadedClips).length > 0) {
        patch.motionClips = loadedClips
      }
      if (Object.keys(patch).length > 0) useBooth.setState(patch)
    })
    .catch(() => {
      if (draftVersion === startVersion) {
        useBooth.setState({ photosHydrated: true })
      }
    })
}
