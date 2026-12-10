import { create } from 'zustand'
import { MEME_PRESETS } from './features/meme-pose/presets'
import { cellCount, getLayout } from './lib/layouts'

export type Mode = 'solo' | 'live' | 'relay'
export type LiveStyle = 'split' | 'alternating'

export interface CustomMemeItem {
  id: string
  url: string
}

export interface MemePoseConfig {
  enabled: boolean
  selectedId: string
  /** Distinct pose id assigned per cell index so every photo gets a different pose */
  cellPoses: Record<number, string>
  flipped: boolean
  customMemes: CustomMemeItem[]
}

const SETTINGS_KEY = 'snapora-settings-v1'
const PHOTOS_KEY = 'snapora-photos-v1'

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
  memePose?: Partial<MemePoseConfig>
}

function loadStoredSettings(): StoredSettings {
  if (typeof window === 'undefined') return {}
  try {
    const raw = window.localStorage.getItem(SETTINGS_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw)
    return parsed && typeof parsed === 'object' ? parsed : {}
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
      memePose: {
        enabled: state.memePose.enabled,
        selectedId: state.memePose.selectedId,
        cellPoses: state.memePose.cellPoses,
        flipped: state.memePose.flipped,
      },
    }
    window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(payload))
  } catch {
    // Ignore storage quota errors cleanly
  }
}

function loadStoredPhotos(): string[] {
  if (typeof window === 'undefined') return []
  try {
    const raw = window.sessionStorage.getItem(PHOTOS_KEY)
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

function buildDistinctCellPoses(total: number, customMemes: CustomMemeItem[]): Record<number, string> {
  const pool = [...MEME_PRESETS.map((m) => m.id), ...customMemes.map((m) => m.id)]
  const shuffled = [...pool]
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]]
  }
  const map: Record<number, string> = {}
  for (let i = 0; i < total; i++) {
    map[i] = shuffled[i % shuffled.length]
  }
  return map
}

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
  memePose: MemePoseConfig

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
  updateMemePose: (patch: Partial<MemePoseConfig>) => void
  setPoseForCell: (cellIndex: number, poseId: string) => void
  shuffleAllCellPoses: (totalCells: number) => void
  addCustomMeme: (item: CustomMemeItem, activeCell?: number | null) => void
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
    frameId: initial.frameId || 'classic-white',
    mode: initial.mode || 'solo',
    liveStyle: 'alternating',
    countdown: initial.countdown || 3,
    filterId: initial.filterId || 'none',
    aCells:
      Array.isArray(initial.aCells) && initial.aCells.length > 0
        ? initial.aCells
        : alternate(initialLayout),
    photos: loadStoredPhotos(),
    caption: initial.caption ?? 'SNAPORA · MEMORIES',
    soundEnabled: initial.soundEnabled ?? true,
    memePose: {
      enabled: initial.memePose?.enabled ?? false,
      selectedId: initial.memePose?.selectedId || 'pose-01',
      cellPoses:
        initial.memePose?.cellPoses ||
        buildDistinctCellPoses(cellCount(getLayout(initialLayout)), []),
      flipped: initial.memePose?.flipped ?? false,
      customMemes: [],
    },

    setLayout: (layoutId) =>
      update((state) => {
        saveStoredPhotos([])
        return {
          layoutId,
          photos: [],
          aCells: alternate(layoutId),
          memePose: {
            ...state.memePose,
            cellPoses: buildDistinctCellPoses(
              cellCount(getLayout(layoutId)),
              state.memePose.customMemes,
            ),
          },
        }
      }),
    setFrameId: (frameId) => update(() => ({ frameId })),
    setMode: (mode) => update(() => ({ mode })),
    setLiveStyle: (liveStyle) => update(() => ({ liveStyle })),
    setCountdown: (countdown) => update(() => ({ countdown })),
    setFilter: (filterId) => update(() => ({ filterId })),
    setACells: (aCells) => update(() => ({ aCells })),
    setPhotos: (photos) => {
      saveStoredPhotos(photos)
      set({ photos })
    },
    setCaption: (caption) => update(() => ({ caption })),
    setSoundEnabled: (soundEnabled) => update(() => ({ soundEnabled })),
    updateMemePose: (patch) =>
      update((state) => ({ memePose: { ...state.memePose, ...patch } })),
    setPoseForCell: (cellIndex, poseId) =>
      update((state) => ({
        memePose: {
          ...state.memePose,
          enabled: true,
          selectedId: poseId,
          cellPoses: { ...state.memePose.cellPoses, [cellIndex]: poseId },
        },
      })),
    shuffleAllCellPoses: (totalCells) =>
      update((state) => {
        const nextMap = buildDistinctCellPoses(totalCells, state.memePose.customMemes)
        return {
          memePose: {
            ...state.memePose,
            selectedId: nextMap[0] ?? state.memePose.selectedId,
            cellPoses: nextMap,
          },
        }
      }),
    addCustomMeme: (item, activeCell) =>
      update((state) => ({
        memePose: {
          ...state.memePose,
          enabled: true,
          selectedId: item.id,
          cellPoses:
            typeof activeCell === 'number'
              ? { ...state.memePose.cellPoses, [activeCell]: item.id }
              : state.memePose.cellPoses,
          customMemes: [...state.memePose.customMemes, item],
        },
      })),
  }
})
