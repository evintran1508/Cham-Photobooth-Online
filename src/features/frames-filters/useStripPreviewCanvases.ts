import { useEffect, useMemo, useRef, useState } from 'react'
import { ensureFilterLoaded, renderFilteredImage, type PhotoFilter } from '../../lib/filters'
import {
  drawFrameBackground,
  drawFrameForeground,
  getFrameGeometry,
  type FrameTheme,
} from '../../lib/frames'
import { FOOTER, type Layout } from '../../lib/layouts'
import { drawStripBrand } from '../../lib/stripCaption'
import { loadImageSafe } from '../../lib/stripRenderer'

export function computeCoverCrop(srcW: number, srcH: number, dstW: number, dstH: number) {
  const srcRatio = srcW / Math.max(srcH, 1)
  const dstRatio = dstW / Math.max(dstH, 1)
  if (srcRatio > dstRatio) {
    const cropW = srcH * dstRatio
    return { x: (srcW - cropW) / 2, y: 0, width: cropW, height: srcH }
  }
  const cropH = srcW / dstRatio
  return { x: 0, y: (srcH - cropH) / 2, width: srcW, height: cropH }
}

export function useFilteredCanvases(
  photos: string[],
  filter: PhotoFilter,
  intensity = 1,
  maxPreviewDim = 520,
) {
  const [imgs, setImgs] = useState<HTMLCanvasElement[]>([])
  const imageCacheRef = useRef<Map<string, HTMLImageElement>>(new Map())

  useEffect(() => {
    let alive = true

    const activeSet = new Set(photos)
    for (const key of [...imageCacheRef.current.keys()]) {
      if (!activeSet.has(key)) imageCacheRef.current.delete(key)
    }

    const loadCached = async (src: string): Promise<HTMLImageElement> => {
      const existing = imageCacheRef.current.get(src)
      if (existing) return existing
      const im = await loadImageSafe(src)
      imageCacheRef.current.set(src, im)
      return im
    }

    const run = async () => {
      await ensureFilterLoaded(filter).catch(() => {})
      if (!alive) return

      const loadedImages = await Promise.all(photos.map((src) => loadCached(src)))
      if (!alive) return

      const out: HTMLCanvasElement[] = []
      const shouldYield = Boolean(filter.lutUrl) && loadedImages.length > 2 && intensity > 0

      for (const im of loadedImages) {
        if (!alive) return
        const natW = im.naturalWidth || 600
        const natH = im.naturalHeight || 450
        const scale = Math.min(1, maxPreviewDim / Math.max(natW, natH, 1))
        const c = document.createElement('canvas')
        c.width = Math.max(1, Math.round(natW * scale))
        c.height = Math.max(1, Math.round(natH * scale))
        renderFilteredImage(im, c, filter, undefined, undefined, 0, 0, intensity)
        out.push(c)

        if (shouldYield) {
          await new Promise<void>((resolve) => window.setTimeout(resolve, 0))
        }
      }

      if (alive) setImgs(out)
    }

    void run().catch(() => {})

    return () => {
      alive = false
    }
  }, [filter, intensity, maxPreviewDim, photos])

  return imgs
}

export function useOverlayImage(url?: string) {
  const [loaded, setLoaded] = useState<{ url: string; img: HTMLImageElement } | null>(null)
  useEffect(() => {
    if (!url) return
    let alive = true
    loadImageSafe(url)
      .then((img) => {
        if (alive) setLoaded({ url, img })
      })
      .catch(() => {})
    return () => {
      alive = false
    }
  }, [url])
  return url && loaded?.url === url ? loaded.img : null
}

export function useFrameCanvases(
  theme: FrameTheme,
  layout: Layout,
  dateText: string,
  decorSeed: number,
  brand?: HTMLImageElement[],
) {
  return useMemo(() => {
    const geom = getFrameGeometry(layout, theme)
    const bg = document.createElement('canvas')
    bg.width = geom.width
    bg.height = geom.height
    const bgCtx = bg.getContext('2d')
    if (bgCtx) drawFrameBackground(bgCtx, theme, geom.width, geom.height)

    const fg = document.createElement('canvas')
    fg.width = geom.width
    fg.height = geom.height
    const fgCtx = fg.getContext('2d')
    if (fgCtx) {
      drawFrameForeground(fgCtx, theme, geom.width, geom.height, layout, {
        dateText,
        seed: decorSeed,
      })
      if (theme.kind !== 'special' && brand) {
        drawStripBrand(fgCtx, brand, theme.fg, geom.width / 2, geom.height - FOOTER + 32)
      }
    }

    return { bgCanvas: bg, fgCanvas: fg }
  }, [theme, layout, dateText, decorSeed, brand])
}
