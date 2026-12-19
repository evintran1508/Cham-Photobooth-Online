import type { DoodleStroke } from './doodle'
import { ensureFilterLoaded, renderFilteredImage, type PhotoFilter } from './filters'
import {
  drawFrameBackground,
  drawFrameForeground,
  getFrameGeometry,
  type FrameTheme,
} from './frames'
import { FOOTER, PAD, type Layout } from './layouts'
import { DEFAULT_STRIP_CAPTION, drawStripBrand, loadStripBrand, stripCaptionText } from './stripCaption'

export interface RenderStripInput {
  layout: Layout
  frame: FrameTheme
  filter: PhotoFilter
  filterIntensity?: number
  photos: string[]
  order?: number[]
  caption: string
  dateText: string
  decorSeed?: number
  pixelRatio?: number
  strokes?: DoodleStroke[]
}

export interface RenderStripPackageResult {
  stripCanvas: HTMLCanvasElement
  cellCanvases: HTMLCanvasElement[]
}

export function loadImageSafe(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new window.Image()
    if (!src.startsWith('data:') && !src.startsWith('blob:')) {
      img.crossOrigin = 'anonymous'
    }
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error(`Failed to load image: ${src.slice(0, 64)}`))
    img.src = src
  })
}

export function drawDoodleStrokes(ctx: CanvasRenderingContext2D, strokes: DoodleStroke[]) {
  ctx.save()
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  for (const stroke of strokes) {
    if (!stroke.points || stroke.points.length < 4) continue
    ctx.beginPath()
    ctx.strokeStyle = stroke.color
    ctx.lineWidth = stroke.width
    ctx.moveTo(stroke.points[0], stroke.points[1])
    for (let i = 2; i < stroke.points.length; i += 2) {
      ctx.lineTo(stroke.points[i], stroke.points[i + 1])
    }
    ctx.stroke()
  }
  ctx.restore()
}

export async function renderStripPackage(input: RenderStripInput): Promise<RenderStripPackageResult> {
  const {
    layout,
    frame,
    filter,
    filterIntensity = 1,
    photos,
    order,
    caption,
    dateText,
    decorSeed,
    pixelRatio = 2,
    strokes = [],
  } = input

  await document.fonts?.ready.catch(() => {})

  const { width, height, cells } = getFrameGeometry(layout, frame)
  const total = cells.length

  const canvas = document.createElement('canvas')
  canvas.width = Math.round(width * pixelRatio)
  canvas.height = Math.round(height * pixelRatio)

  const ctx = canvas.getContext('2d')!
  ctx.scale(pixelRatio, pixelRatio)

  // 1. Frame Background
  drawFrameBackground(ctx, frame, width, height)

  // 2. Load & draw filtered photo cells
  const captionText = stripCaptionText(caption)
  const [loaded, overlayImg, , brand] = await Promise.all([
    Promise.all(photos.map((src) => loadImageSafe(src))),
    frame.kind === 'special' && frame.overlayUrl
      ? loadImageSafe(frame.overlayUrl)
      : Promise.resolve(null),
    ensureFilterLoaded(filter).catch(() => {}),
    frame.kind !== 'special' && captionText === DEFAULT_STRIP_CAPTION
      ? loadStripBrand().catch(() => undefined)
      : undefined,
  ])

  const cellCanvases: HTMLCanvasElement[] = []

  for (let i = 0; i < total; i++) {
    const cell = cells[i]
    const photoIdx = order ? order[i] : i
    const img = loaded[photoIdx]
    if (!img || !cell) continue

    const targetAspect = cell.w / cell.h
    let sw = img.naturalWidth
    let sh = sw / targetAspect
    if (sh > img.naturalHeight) {
      sh = img.naturalHeight
      sw = sh * targetAspect
    }
    const sx = (img.naturalWidth - sw) / 2
    const sy = (img.naturalHeight - sh) / 2

    const stripCellW = Math.round(cell.w * pixelRatio)
    const stripCellH = Math.round(cell.h * pixelRatio)
    // Filter once at the highest required resolution (up to source camera width)
    const exportScale = Math.min(sw / cell.w, Math.max(pixelRatio, 1080 / Math.max(cell.w, cell.h)))
    const targetW = Math.max(stripCellW, Math.round(cell.w * exportScale))
    const targetH = Math.max(stripCellH, Math.round(cell.h * exportScale))

    const cellCanvas = document.createElement('canvas')
    cellCanvas.width = targetW
    cellCanvas.height = targetH
    renderFilteredImage(img, cellCanvas, filter, sw, sh, sx, sy, filterIntensity)

    ctx.save()
    ctx.beginPath()
    ctx.roundRect(cell.x, cell.y, cell.w, cell.h, frame.cellRadius)
    ctx.clip()
    ctx.imageSmoothingEnabled = true
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(cellCanvas, cell.x, cell.y, cell.w, cell.h)
    ctx.restore()

    cellCanvases.push(cellCanvas)
  }

  // 3. Frame Foreground Overlay or Solid Stamps + Footer
  if (frame.kind === 'special' && overlayImg) {
    ctx.drawImage(overlayImg, 0, 0, width, height)
  } else {
    drawFrameForeground(ctx, frame, width, height, layout, { dateText, seed: decorSeed })

    ctx.save()
    ctx.fillStyle = frame.fg
    ctx.textAlign = 'center'
    ctx.textBaseline = 'top'
    ctx.font = '800 32px "Be Vietnam Pro", sans-serif'
    if (brand) {
      drawStripBrand(ctx, brand, frame.fg, width / 2, height - FOOTER + 32)
    } else {
      ctx.fillText(captionText, width / 2, height - FOOTER + 16, width - PAD * 2)
    }

    ctx.globalAlpha = 0.72
    ctx.font = '600 18px "Be Vietnam Pro", sans-serif'
    ctx.fillText(dateText, width / 2, height - FOOTER + 60, width - PAD * 2)
    ctx.restore()
  }

  // 4. Handwritten doodle strokes on top
  if (strokes.length > 0) drawDoodleStrokes(ctx, strokes)

  return { stripCanvas: canvas, cellCanvases }
}

export async function renderStripCanvas(input: RenderStripInput): Promise<HTMLCanvasElement> {
  const { stripCanvas } = await renderStripPackage(input)
  return stripCanvas
}

export function exportStripDataUrl(canvas: HTMLCanvasElement, format: 'png' | 'jpeg' = 'png'): string {
  return format === 'jpeg'
    ? canvas.toDataURL('image/jpeg', 0.92)
    : canvas.toDataURL('image/png')
}

export function canvasToBlob(canvas: HTMLCanvasElement, mime = 'image/png', quality = 0.92): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('Failed to create image blob'))),
      mime,
      quality,
    )
  })
}
