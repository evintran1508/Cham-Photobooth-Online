import { applyCubeLutToImageData, getCachedCubeLut, loadLutFromUrl } from './lut3d'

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
    id: 'gmic-fuji-provia',
    label: 'Fuji Provia',
    css: 'none',
    lutUrl: '/luts/gmic-fuji-provia.png',
  },
  {
    id: 'gmic-fuji-velvia',
    label: 'Fuji Velvia',
    css: 'none',
    lutUrl: '/luts/gmic-fuji-velvia.png',
  },
  {
    id: 'gmic-polaroid-px70',
    label: 'Polaroid PX-70',
    css: 'none',
    lutUrl: '/luts/gmic-polaroid-px70.png',
  },
  {
    id: 'gmic-fuji-fp100c',
    label: 'Fuji FP-100c',
    css: 'none',
    lutUrl: '/luts/gmic-fuji-fp100c.png',
  },
  {
    id: 'gmic-soft-warming',
    label: 'Soft Warming',
    css: 'none',
    lutUrl: '/luts/gmic-soft-warming.png',
  },
  {
    id: 'gmic-crisp-warm',
    label: 'Crisp Warm',
    css: 'none',
    lutUrl: '/luts/gmic-crisp-warm.png',
  },
  {
    id: 'gmic-teal-orange',
    label: 'Teal & Orange',
    css: 'none',
    lutUrl: '/luts/gmic-teal-orange.png',
  },
  {
    id: 'gmic-sweet-gelato',
    label: 'Sweet Gelato',
    css: 'none',
    lutUrl: '/luts/gmic-sweet-gelato.png',
  },
  {
    id: 'gmic-faded-look',
    label: 'Faded Look',
    css: 'none',
    lutUrl: '/luts/gmic-faded-look.png',
  },
  {
    id: 'gmic-memories',
    label: 'Memories',
    css: 'none',
    lutUrl: '/luts/gmic-memories.png',
  },
]

export const getFilter = (id: string): PhotoFilter =>
  FILTERS.find((f) => f.id === id) ?? FILTERS[0]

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
 * Applies the selected filter (CSS filter or G'MIC HaldCLUT) onto a canvas context.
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
    }
  }

  if (filter.lutUrl) {
    const lut = getCachedCubeLut(filter.lutUrl)
    if (lut) {
      const imgData = ctx.getImageData(0, 0, w, h)
      applyCubeLutToImageData(imgData, lut)
      ctx.putImageData(imgData, 0, 0)
    }
  }

  ctx.restore()
}
