import { applyCubeLutToImageData, getCachedCubeLut, loadCubeLutFromUrl, registerCubeLut } from './lut3d'

export interface PhotoFilter {
  id: string
  label: string
  css: string
  softGlow?: boolean
  lutUrl?: string
  lutKey?: string
  badge?: string
}

export const FILTERS: PhotoFilter[] = [
  { id: 'none', label: 'Gốc', css: 'none' },
  {
    id: 'soft-beauty',
    label: 'Mịn da nhẹ',
    css: 'brightness(1.06) contrast(0.95) saturate(1.06)',
    softGlow: true,
  },
  {
    id: 'pastel',
    label: 'Pastel',
    css: 'brightness(1.1) contrast(0.92) saturate(1.15) hue-rotate(-4deg)',
  },
  {
    id: 'vintage',
    label: 'Vintage',
    css: 'sepia(0.38) contrast(0.92) saturate(0.84) brightness(1.07)',
  },
  { id: 'bw', label: 'Đen trắng', css: 'grayscale(1) contrast(1.18) brightness(1.03)' },
  { id: 'film', label: 'Film 35mm', css: 'grayscale(1) contrast(1.34) brightness(0.94)' },
  {
    id: 'warm',
    label: 'Ấm áp',
    css: 'sepia(0.24) saturate(1.28) hue-rotate(-10deg) brightness(1.04)',
  },
  {
    id: 'cool',
    label: 'Hàn Quốc',
    css: 'saturate(1.05) contrast(1.02) hue-rotate(12deg) brightness(1.07)',
  },
  { id: 'sepia', label: 'Sepia', css: 'sepia(0.82) contrast(1.06)' },
  {
    id: 'lut-amber',
    label: 'Hoàng hôn Amber',
    css: 'none',
    lutUrl: '/luts/slay-01-amber.cube',
    badge: '3D LUT',
  },
  {
    id: 'lut-fade',
    label: 'Film Fade',
    css: 'none',
    lutUrl: '/luts/slay-02-fade.cube',
    badge: '3D LUT',
  },
  {
    id: 'lut-neon',
    label: 'Neon Đêm',
    css: 'none',
    lutUrl: '/luts/slay-03-neon.cube',
    badge: '3D LUT',
  },
  {
    id: 'lut-film',
    label: 'Cinema Film',
    css: 'none',
    lutUrl: '/luts/slay-04-film.cube',
    badge: '3D LUT',
  },
  {
    id: 'lut-portrait',
    label: 'Chân dung dịu',
    css: 'none',
    lutUrl: '/luts/slay-05-portrait.cube',
    badge: '3D LUT',
  },
]

const customFilters: PhotoFilter[] = []
let customCounter = 1

export function getAllFilters(): PhotoFilter[] {
  return [...FILTERS, ...customFilters]
}

export function registerCustomCubeFilter(fileName: string, cubeText: string): PhotoFilter {
  const id = `custom-lut-${customCounter++}`
  const key = `custom://${id}`
  const parsed = registerCubeLut(key, cubeText)
  const cleanName = fileName.replace(/\.cube$/i, '').trim()
  const label = (parsed.title || cleanName || `LUT #${customCounter - 1}`).slice(0, 28)
  const filter: PhotoFilter = {
    id,
    label,
    css: 'none',
    lutKey: key,
    badge: '.cube',
  }
  customFilters.push(filter)
  return filter
}

export const getFilter = (id: string): PhotoFilter =>
  customFilters.find((f) => f.id === id) ?? FILTERS.find((f) => f.id === id) ?? FILTERS[0]

export async function ensureFilterLoaded(filter: PhotoFilter): Promise<void> {
  if (filter.lutUrl) {
    await loadCubeLutFromUrl(filter.lutUrl)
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
 * Applies the selected filter (CSS filter, 3D/1D .cube LUT, and soft-glow pass)
 * onto a canvas context safely across browsers.
 */
export function renderFilteredImage(
  source: CanvasImageSource,
  targetCanvas: HTMLCanvasElement,
  filter: PhotoFilter,
  sw?: number,
  sh?: number,
  sx = 0,
  sy = 0,
) {
  const w = targetCanvas.width
  const h = targetCanvas.height
  const ctx = targetCanvas.getContext('2d')!
  const srcW = sw ?? (source as HTMLImageElement).naturalWidth ?? (source as HTMLCanvasElement).width
  const srcH = sh ?? (source as HTMLImageElement).naturalHeight ?? (source as HTMLCanvasElement).height

  ctx.save()
  ctx.clearRect(0, 0, w, h)

  if (checkCtxFilterSupport()) {
    ctx.filter = filter.css === 'none' ? 'none' : filter.css
    ctx.drawImage(source, sx, sy, srcW, srcH, 0, 0, w, h)
    ctx.filter = 'none'
  } else {
    ctx.drawImage(source, sx, sy, srcW, srcH, 0, 0, w, h)
    if (filter.id === 'bw' || filter.id === 'film') {
      const img = ctx.getImageData(0, 0, w, h)
      const d = img.data
      const contrast = filter.id === 'film' ? 1.3 : 1.15
      for (let i = 0; i < d.length; i += 4) {
        const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]
        const v = Math.min(255, Math.max(0, (lum - 128) * contrast + 128))
        d[i] = d[i + 1] = d[i + 2] = v
      }
      ctx.putImageData(img, 0, 0)
    } else if (filter.id === 'sepia' || filter.id === 'vintage') {
      const img = ctx.getImageData(0, 0, w, h)
      const d = img.data
      const amt = filter.id === 'sepia' ? 0.8 : 0.38
      for (let i = 0; i < d.length; i += 4) {
        const r = d[i]
        const g = d[i + 1]
        const b = d[i + 2]
        const sr = r * 0.393 + g * 0.769 + b * 0.189
        const sg = r * 0.349 + g * 0.686 + b * 0.168
        const sb = r * 0.272 + g * 0.534 + b * 0.131
        d[i] = Math.min(255, r * (1 - amt) + sr * amt)
        d[i + 1] = Math.min(255, g * (1 - amt) + sg * amt)
        d[i + 2] = Math.min(255, b * (1 - amt) + sb * amt)
      }
      ctx.putImageData(img, 0, 0)
    }
  }

  const lutLookupKey = filter.lutKey ?? filter.lutUrl
  if (lutLookupKey) {
    const lut = getCachedCubeLut(lutLookupKey)
    if (lut) {
      const imgData = ctx.getImageData(0, 0, w, h)
      applyCubeLutToImageData(imgData, lut)
      ctx.putImageData(imgData, 0, 0)
    }
  }

  // Soft-focus subtle skin-smoothing glow pass
  if (filter.softGlow && checkCtxFilterSupport()) {
    const glow = document.createElement('canvas')
    glow.width = Math.max(1, Math.round(w * 0.5))
    glow.height = Math.max(1, Math.round(h * 0.5))
    const gctx = glow.getContext('2d')!
    gctx.filter = 'blur(6px) brightness(1.08)'
    gctx.drawImage(targetCanvas, 0, 0, glow.width, glow.height)
    ctx.globalAlpha = 0.24
    ctx.globalCompositeOperation = 'screen'
    ctx.drawImage(glow, 0, 0, w, h)
    ctx.globalCompositeOperation = 'source-over'
    ctx.globalAlpha = 1
  }

  ctx.restore()
}
