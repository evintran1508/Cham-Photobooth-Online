import { applyCubeLutToImageData, getCachedCubeLut, loadLutFromUrl } from './lut3d.ts'

export interface PhotoFilter {
  id: string
  label: string
  css: string
  lutUrl?: string
}

export const FILTERS: PhotoFilter[] = [
  { id: 'none', label: 'Gốc', css: 'none' },
  { id: 'bw', label: 'Đen trắng', css: 'grayscale(1) contrast(1.18) brightness(1.03)' },
  { id: 'film', label: 'Film 35mm', css: 'grayscale(1) contrast(1.34) brightness(0.94)' },
  {
    id: 'gmic-kodak-portra-400',
    label: 'Kodak Portra 400',
    css: 'none',
    lutUrl: '/luts/gmic-kodak-portra-400.png',
  },
  {
    id: 'gmic-fuji-classic-chrome',
    label: 'Fuji Classic Chrome',
    css: 'none',
    lutUrl: '/luts/gmic-fuji-classic-chrome.png',
  },
  {
    id: 'gmic-polaroid-px70',
    label: 'Polaroid PX-70',
    css: 'none',
    lutUrl: '/luts/gmic-polaroid-px70.png',
  },
  {
    id: 'gmic-soft-warming',
    label: 'Soft Warming',
    css: 'none',
    lutUrl: '/luts/gmic-soft-warming.png',
  },
]

const PREVIEW_CSS_BY_ID: Record<string, string> = {
  none: 'none',
  bw: 'grayscale(1) contrast(1.18) brightness(1.03)',
  film: 'grayscale(1) contrast(1.34) brightness(0.94)',
  'gmic-kodak-portra-400': 'contrast(1.06) saturate(1.14) sepia(0.14) brightness(1.04)',
  'gmic-fuji-classic-chrome': 'contrast(1.14) saturate(0.84) sepia(0.1) hue-rotate(-6deg)',
  'gmic-polaroid-px70': 'contrast(1.08) saturate(0.92) sepia(0.24) brightness(1.03)',
  'gmic-soft-warming': 'contrast(1.03) saturate(1.12) sepia(0.2) brightness(1.05)',
}

export const getFilter = (id: string): PhotoFilter =>
  FILTERS.find((f) => f.id === id) ?? FILTERS[0]

/**
 * Returns a fast GPU-accelerated CSS approximation for live camera previews and swatches.
 */
export function getFilterPreviewCss(filter: PhotoFilter, intensity = 1): string {
  const strength = Math.max(0, Math.min(1, intensity))
  if (filter.id === 'none' || strength <= 0.01) return 'none'
  const base = PREVIEW_CSS_BY_ID[filter.id] ?? filter.css
  if (base === 'none') return 'none'
  if (strength >= 0.99) return base

  const lerp = (from: number, to: number) => Number((from + (to - from) * strength).toFixed(3))
  return base.replace(
    /(grayscale|sepia|contrast|brightness|saturate|hue-rotate)\((-?[\d.]+)(deg)?\)/g,
    (_m, fn: string, numStr: string, unit = '') => {
      const value = Number(numStr)
      if (!Number.isFinite(value)) return `${fn}(${numStr}${unit})`
      if (fn === 'grayscale' || fn === 'sepia' || fn === 'hue-rotate') {
        return `${fn}(${lerp(0, value)}${unit})`
      }
      return `${fn}(${lerp(1, value)}${unit})`
    },
  )
}

export async function ensureFilterLoaded(filter: PhotoFilter): Promise<void> {
  if (filter.lutUrl) {
    await loadLutFromUrl(filter.lutUrl)
  }
}

let supportsCtxFilter: boolean | null = null
function checkCtxFilterSupport(): boolean {
  if (supportsCtxFilter !== null) return supportsCtxFilter
  try {
    const c = document.createElement('canvas')
    const ctx = c.getContext('2d')
    supportsCtxFilter = Boolean(ctx && 'filter' in ctx)
  } catch {
    supportsCtxFilter = false
  }
  return supportsCtxFilter
}

/**
 * Applies the selected filter (CSS filter or G'MIC HaldCLUT) onto a canvas context
 * with configurable intensity (0..1).
 */
export function renderFilteredImage(
  source: CanvasImageSource,
  targetCanvas: HTMLCanvasElement,
  filter: PhotoFilter,
  sw?: number,
  sh?: number,
  sx = 0,
  sy = 0,
  intensity = 1,
) {
  const w = targetCanvas.width
  const h = targetCanvas.height
  const ctx = targetCanvas.getContext('2d')!
  const srcW =
    sw ?? (source as HTMLImageElement).naturalWidth ?? (source as HTMLCanvasElement).width
  const srcH =
    sh ?? (source as HTMLImageElement).naturalHeight ?? (source as HTMLCanvasElement).height
  const strength = Math.max(0, Math.min(1, intensity))

  ctx.save()
  ctx.clearRect(0, 0, w, h)

  if (filter.id === 'none' || strength <= 0) {
    ctx.drawImage(source, sx, sy, srcW, srcH, 0, 0, w, h)
    ctx.restore()
    return
  }

  if (filter.css !== 'none') {
    if (checkCtxFilterSupport()) {
      if (strength >= 0.99) {
        ctx.filter = filter.css
        ctx.drawImage(source, sx, sy, srcW, srcH, 0, 0, w, h)
        ctx.filter = 'none'
      } else {
        ctx.drawImage(source, sx, sy, srcW, srcH, 0, 0, w, h)
        const off = document.createElement('canvas')
        off.width = w
        off.height = h
        const offCtx = off.getContext('2d')!
        offCtx.filter = filter.css
        offCtx.drawImage(source, sx, sy, srcW, srcH, 0, 0, w, h)
        ctx.globalAlpha = strength
        ctx.drawImage(off, 0, 0)
        ctx.globalAlpha = 1
      }
    } else {
      ctx.drawImage(source, sx, sy, srcW, srcH, 0, 0, w, h)
      if (filter.id === 'bw' || filter.id === 'film') {
        const img = ctx.getImageData(0, 0, w, h)
        const d = img.data
        const contrast = filter.id === 'film' ? 1.3 : 1.15
        const inv = 1 - strength
        for (let i = 0; i < d.length; i += 4) {
          const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]
          const v = Math.min(255, Math.max(0, (lum - 128) * contrast + 128))
          d[i] = Math.round(d[i] * inv + v * strength)
          d[i + 1] = Math.round(d[i + 1] * inv + v * strength)
          d[i + 2] = Math.round(d[i + 2] * inv + v * strength)
        }
        ctx.putImageData(img, 0, 0)
      }
    }
  } else {
    ctx.drawImage(source, sx, sy, srcW, srcH, 0, 0, w, h)
  }

  if (filter.lutUrl) {
    const lut = getCachedCubeLut(filter.lutUrl)
    if (lut) {
      const imgData = ctx.getImageData(0, 0, w, h)
      applyCubeLutToImageData(imgData, lut, strength)
      ctx.putImageData(imgData, 0, 0)
    }
  }

  ctx.restore()
}
