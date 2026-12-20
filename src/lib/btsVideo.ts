import { ensureFilterLoaded, renderFilteredImage } from './filters'
import { drawFrameBackground, drawFrameForeground, getFrameGeometry } from './frames'
import { FOOTER, PAD } from './layouts'
import {
  DEFAULT_STRIP_CAPTION,
  drawStripBrand,
  loadStripBrand,
  stripCaptionText,
} from './stripCaption'
import { drawDoodleStrokes, loadImageSafe, type RenderStripInput } from './stripRenderer'

export function supportsBtsVideoExport(): boolean {
  return (
    typeof MediaRecorder !== 'undefined' &&
    typeof HTMLCanvasElement !== 'undefined' &&
    typeof HTMLCanvasElement.prototype.captureStream === 'function'
  )
}

export function pickVideoMimeType(): { mimeType: string; ext: 'mp4' | 'webm' } | null {
  if (typeof MediaRecorder === 'undefined') return null
  const candidates: Array<{ mimeType: string; ext: 'mp4' | 'webm' }> = [
    { mimeType: 'video/mp4;codecs=avc1.42E01E', ext: 'mp4' },
    { mimeType: 'video/mp4', ext: 'mp4' },
    { mimeType: 'video/webm;codecs=vp9', ext: 'webm' },
    { mimeType: 'video/webm;codecs=vp8', ext: 'webm' },
    { mimeType: 'video/webm', ext: 'webm' },
  ]
  for (const c of candidates) {
    try {
      if (MediaRecorder.isTypeSupported(c.mimeType)) return c
    } catch {
      // Try next codec
    }
  }
  return null
}

function drawCover(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number,
) {
  const aspect = w / Math.max(1, h)
  let sw = img.naturalWidth || w
  let sh = sw / aspect
  if (sh > (img.naturalHeight || h)) {
    sh = img.naturalHeight || h
    sw = sh * aspect
  }
  const sx = ((img.naturalWidth || w) - sw) / 2
  const sy = ((img.naturalHeight || h) - sh) / 2
  ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h)
}

export async function renderBtsVideoBlob(
  input: RenderStripInput,
  motionClips: Record<number, string[]>,
  onProgress?: (pct: number) => void,
): Promise<{ blob: Blob; ext: 'mp4' | 'webm' }> {
  const picked = pickVideoMimeType()
  if (!picked || !supportsBtsVideoExport()) {
    throw new Error('Trình duyệt chưa hỗ trợ xuất video hậu trường.')
  }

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
    strokes = [],
  } = input

  await document.fonts?.ready.catch(() => {})
  await ensureFilterLoaded(filter).catch(() => {})

  const geom = getFrameGeometry(layout, frame)
  const totalCells = geom.cells.length
  const captionText = stripCaptionText(caption)

  const [overlayImg, brand, loadedFinals] = await Promise.all([
    frame.kind === 'special' && frame.overlayUrl
      ? loadImageSafe(frame.overlayUrl).catch(() => null)
      : Promise.resolve(null),
    frame.kind !== 'special' && captionText === DEFAULT_STRIP_CAPTION
      ? loadStripBrand().catch(() => undefined)
      : Promise.resolve(undefined),
    Promise.all(photos.map((src) => loadImageSafe(src))),
  ])

  const cellSequences: HTMLImageElement[][] = await Promise.all(
    Array.from({ length: totalCells }, async (_, i) => {
      const photoIdx = order ? order[i] : i
      const clipUrls = motionClips[photoIdx]
      if (clipUrls && clipUrls.length > 0) {
        const imgs = await Promise.all(clipUrls.map((u) => loadImageSafe(u).catch(() => null)))
        const valid = imgs.filter((im): im is HTMLImageElement => Boolean(im))
        if (valid.length > 0) return valid
      }
      return [loadedFinals[photoIdx]]
    }),
  )

  const reelW = 1080
  const reelH = 1920
  const reelCanvas = document.createElement('canvas')
  reelCanvas.width = reelW
  reelCanvas.height = reelH
  const reelCtx = reelCanvas.getContext('2d')!
  reelCtx.imageSmoothingEnabled = true
  reelCtx.imageSmoothingQuality = 'high'

  const stripScale = Math.min(1.5, 1600 / Math.max(geom.width, geom.height))
  const stripCanvas = document.createElement('canvas')
  stripCanvas.width = Math.max(1, Math.round(geom.width * stripScale))
  stripCanvas.height = Math.max(1, Math.round(geom.height * stripScale))
  const stripCtx = stripCanvas.getContext('2d')!
  stripCtx.imageSmoothingEnabled = true
  stripCtx.imageSmoothingQuality = 'high'
  const scratchCanvas = document.createElement('canvas')

  const drawReelFrame = (frameIndex: number) => {
    const bgGrad = reelCtx.createRadialGradient(
      reelW * 0.5,
      reelH * 0.4,
      60,
      reelW * 0.5,
      reelH * 0.5,
      reelH * 0.72,
    )
    bgGrad.addColorStop(0, '#5A3626')
    bgGrad.addColorStop(0.55, '#3B2218')
    bgGrad.addColorStop(1, '#1E100B')
    reelCtx.fillStyle = bgGrad
    reelCtx.fillRect(0, 0, reelW, reelH)

    stripCtx.save()
    stripCtx.setTransform(stripScale, 0, 0, stripScale, 0, 0)
    drawFrameBackground(stripCtx, frame, geom.width, geom.height)

    for (let i = 0; i < totalCells; i++) {
      const cell = geom.cells[i]
      const seq = cellSequences[i]
      const img = seq[Math.min(seq.length - 1, frameIndex)]
      if (!cell || !img) continue

      stripCtx.save()
      stripCtx.beginPath()
      stripCtx.roundRect(cell.x, cell.y, cell.w, cell.h, frame.cellRadius)
      stripCtx.clip()

      if (filter.id !== 'none' && filterIntensity > 0) {
        scratchCanvas.width = Math.max(1, Math.round(cell.w * stripScale))
        scratchCanvas.height = Math.max(1, Math.round(cell.h * stripScale))
        const targetAspect = cell.w / cell.h
        let sw = img.naturalWidth || cell.w
        let sh = sw / targetAspect
        if (sh > (img.naturalHeight || cell.h)) {
          sh = img.naturalHeight || cell.h
          sw = sh * targetAspect
        }
        const sx = ((img.naturalWidth || cell.w) - sw) / 2
        const sy = ((img.naturalHeight || cell.h) - sh) / 2
        renderFilteredImage(img, scratchCanvas, filter, sw, sh, sx, sy, filterIntensity)
        stripCtx.drawImage(scratchCanvas, cell.x, cell.y, cell.w, cell.h)
      } else {
        drawCover(stripCtx, img, cell.x, cell.y, cell.w, cell.h)
      }
      stripCtx.restore()
    }

    if (frame.kind === 'special' && overlayImg) {
      stripCtx.drawImage(overlayImg, 0, 0, geom.width, geom.height)
    } else {
      drawFrameForeground(stripCtx, frame, geom.width, geom.height, layout, {
        dateText,
        seed: decorSeed,
      })
      stripCtx.save()
      stripCtx.fillStyle = frame.fg
      stripCtx.textAlign = 'center'
      stripCtx.textBaseline = 'top'
      stripCtx.font = '800 32px "Be Vietnam Pro", sans-serif'
      if (brand) {
        drawStripBrand(stripCtx, brand, frame.fg, geom.width / 2, geom.height - FOOTER + 32)
      } else {
        stripCtx.fillText(captionText, geom.width / 2, geom.height - FOOTER + 16, geom.width - PAD * 2)
      }
      stripCtx.globalAlpha = 0.72
      stripCtx.font = '600 18px "Be Vietnam Pro", sans-serif'
      stripCtx.fillText(dateText, geom.width / 2, geom.height - FOOTER + 60, geom.width - PAD * 2)
      stripCtx.restore()
    }

    if (strokes.length > 0) drawDoodleStrokes(stripCtx, strokes)
    stripCtx.restore()

    const maxW = reelW * 0.78
    const maxH = reelH * 0.78
    const s = Math.min(maxW / stripCanvas.width, maxH / stripCanvas.height)
    const dw = stripCanvas.width * s
    const dh = stripCanvas.height * s
    reelCtx.save()
    reelCtx.translate(reelW / 2, reelH / 2 - 30)
    reelCtx.rotate(-0.025)
    reelCtx.shadowColor = 'rgba(0,0,0,0.45)'
    reelCtx.shadowBlur = 48
    reelCtx.shadowOffsetY = 24
    reelCtx.drawImage(stripCanvas, -dw / 2, -dh / 2, dw, dh)
    reelCtx.restore()

    reelCtx.save()
    reelCtx.fillStyle = '#F1E6D6'
    reelCtx.globalAlpha = 0.86
    reelCtx.textAlign = 'center'
    reelCtx.font = '800 32px "Be Vietnam Pro", sans-serif'
    reelCtx.fillText('CHẠM PHOTOBOOTH · BTS', reelW / 2, reelH - 102)
    reelCtx.restore()
  }

  const maxFrames = Math.max(1, ...cellSequences.map((seq) => seq.length))
  const frameStepMs = maxFrames > 12 ? 90 : 100
  const timeline: Array<{ idx: number; ms: number }> = []
  for (let loop = 0; loop < 2; loop++) {
    for (let f = 0; f < maxFrames; f++) {
      timeline.push({ idx: f, ms: frameStepMs })
    }
  }
  timeline.push({ idx: maxFrames - 1, ms: 1200 })

  const stream = reelCanvas.captureStream(30)
  const chunks: Blob[] = []
  const recorder = new MediaRecorder(stream, {
    mimeType: picked.mimeType,
    videoBitsPerSecond: 8_000_000,
  })

  const donePromise = new Promise<Blob>((resolve, reject) => {
    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) chunks.push(ev.data)
    }
    recorder.onerror = () => reject(new Error('Lỗi khi xuất video hậu trường.'))
    recorder.onstop = () => resolve(new Blob(chunks, { type: picked.mimeType }))
  })

  recorder.start(100)
  for (let i = 0; i < timeline.length; i++) {
    const drawStart = performance.now()
    drawReelFrame(timeline[i].idx)
    onProgress?.(Math.round(((i + 1) / timeline.length) * 100))
    const elapsed = performance.now() - drawStart
    const waitMs = Math.max(16, timeline[i].ms - elapsed)
    await new Promise((r) => window.setTimeout(r, waitMs))
  }
  recorder.stop()
  const blob = await donePromise
  stream.getTracks().forEach((t) => t.stop())
  return { blob, ext: picked.ext }
}
