export type SocialFormat = 'original' | 'story' | 'post'
export type SocialBackdrop = 'ambient' | 'cocoa' | 'cream'
export type SocialCardSource = HTMLCanvasElement | HTMLImageElement

export const SOCIAL_FORMAT_OPTIONS: ReadonlyArray<{ id: SocialFormat; label: string }> = [
  { id: 'original', label: 'Dải gốc' },
  { id: 'story', label: 'Story 9:16' },
  { id: 'post', label: 'Bài đăng 4:5' },
]

export const SOCIAL_BACKDROP_OPTIONS: ReadonlyArray<{
  id: SocialBackdrop
  label: string
  swatchClass: string
}> = [
  {
    id: 'ambient',
    label: 'Mờ từ ảnh',
    swatchClass: 'bg-gradient-to-br from-[#FFC83D] via-[#B79C82] to-[#3B2218]',
  },
  {
    id: 'cocoa',
    label: 'Nền cacao',
    swatchClass: 'bg-[#3B2218]',
  },
  {
    id: 'cream',
    label: 'Giấy kem',
    swatchClass: 'bg-[#F5ECE0]',
  },
]

export function getSocialExportFilenameBase(base: string, format: SocialFormat): string {
  return format === 'original' ? base : `${base}-${format}`
}

function getSourceDimensions(source: SocialCardSource): { width: number; height: number } {
  if (typeof HTMLImageElement !== 'undefined' && source instanceof HTMLImageElement) {
    return {
      width: Math.max(1, source.naturalWidth || source.width),
      height: Math.max(1, source.naturalHeight || source.height),
    }
  }
  return {
    width: Math.max(1, source.width),
    height: Math.max(1, source.height),
  }
}

export function loadImageFromUrl(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => {
      if (typeof img.decode === 'function') {
        img.decode().then(() => resolve(img)).catch(() => resolve(img))
      } else {
        resolve(img)
      }
    }
    img.onerror = () => reject(new Error('Failed to load social export source image'))
    img.src = url
  })
}

const FORMAT_SIZES: Record<Exclude<SocialFormat, 'original'>, { width: number; height: number }> = {
  story: { width: 1080, height: 1920 },
  post: { width: 1080, height: 1350 },
}

let cachedLogoPromise: Promise<HTMLImageElement | null> | undefined

export function loadChamLogo(): Promise<HTMLImageElement | null> {
  if (typeof Image === 'undefined') return Promise.resolve(null)
  cachedLogoPromise ??= (async () => {
    try {
      const img = new Image()
      img.src = '/cham-logo-white.png'
      await img.decode()
      return img
    } catch {
      cachedLogoPromise = undefined
      return null
    }
  })()
  return cachedLogoPromise
}

function tintLogoCanvas(
  logo: HTMLImageElement,
  drawW: number,
  drawH: number,
  color: string,
): HTMLCanvasElement | null {
  const stamp = document.createElement('canvas')
  stamp.width = drawW
  stamp.height = drawH
  const sctx = stamp.getContext('2d')
  if (!sctx) return null
  sctx.imageSmoothingEnabled = true
  sctx.imageSmoothingQuality = 'high'
  sctx.drawImage(logo, 0, 0, drawW, drawH)
  sctx.globalCompositeOperation = 'source-in'
  sctx.fillStyle = color
  sctx.fillRect(0, 0, drawW, drawH)
  return stamp
}

function drawArtisticCornerLogo(
  ctx: CanvasRenderingContext2D,
  logo: HTMLImageElement | null | undefined,
  format: Exclude<SocialFormat, 'original'>,
  backdrop: 'cocoa' | 'cream',
) {
  if (!logo) return
  const naturalRatio =
    logo.naturalWidth > 0 && logo.naturalHeight > 0 ? logo.naturalWidth / logo.naturalHeight : 488 / 564
  const drawH = format === 'story' ? 340 : 250
  const drawW = Math.round(drawH * naturalRatio)
  const cx = format === 'story' ? 175 : 138
  const cy = format === 'story' ? 190 : 140
  const angle = -0.18

  const mainColor = backdrop === 'cream' ? '#3B2218' : '#F1E6D6'
  const tinted = tintLogoCanvas(logo, drawW, drawH, mainColor)
  if (!tinted) return

  ctx.save()
  ctx.translate(cx, cy)
  ctx.rotate(angle)
  ctx.shadowColor = backdrop === 'cream' ? 'rgba(59, 34, 24, 0.14)' : 'rgba(0, 0, 0, 0.32)'
  ctx.shadowBlur = 16
  ctx.shadowOffsetY = 6
  ctx.globalAlpha = 0.95
  ctx.drawImage(tinted, -drawW / 2, -drawH / 2, drawW, drawH)
  ctx.restore()
}

function drawWashiTape(ctx: CanvasRenderingContext2D, x: number, y: number, angleRad: number) {
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(angleRad)
  ctx.fillStyle = 'rgba(255, 224, 150, 0.72)'
  ctx.shadowColor = 'rgba(0,0,0,0.22)'
  ctx.shadowBlur = 8
  ctx.shadowOffsetY = 3
  ctx.fillRect(-58, -18, 116, 36)
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.38)'
  ctx.lineWidth = 1.5
  ctx.strokeRect(-58, -18, 116, 36)
  ctx.restore()
}

export function applyAmbientBlurToImageData(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  radius = 4,
  passes = 3,
  saturation = 1.28,
  brightness = 0.78,
): void {
  if (width <= 0 || height <= 0 || data.length < width * height * 4) return

  const count = width * height
  const r = Math.max(1, Math.floor(radius))
  const win = r * 2 + 1
  const bufA = new Float32Array(count * 3)
  const bufB = new Float32Array(count * 3)

  for (let i = 0; i < count; i++) {
    const srcIdx = i * 4
    const dstIdx = i * 3
    bufA[dstIdx] = data[srcIdx]
    bufA[dstIdx + 1] = data[srcIdx + 1]
    bufA[dstIdx + 2] = data[srcIdx + 2]
  }

  for (let p = 0; p < passes; p++) {
    // Horizontal pass: bufA -> bufB
    for (let y = 0; y < height; y++) {
      const rowOffset = y * width
      let sr = 0
      let sg = 0
      let sb = 0
      for (let k = -r; k <= r; k++) {
        const sx = Math.max(0, Math.min(width - 1, k))
        const idx = (rowOffset + sx) * 3
        sr += bufA[idx]
        sg += bufA[idx + 1]
        sb += bufA[idx + 2]
      }
      for (let x = 0; x < width; x++) {
        const dstIdx = (rowOffset + x) * 3
        bufB[dstIdx] = sr / win
        bufB[dstIdx + 1] = sg / win
        bufB[dstIdx + 2] = sb / win

        const outX = Math.max(0, x - r)
        const inX = Math.min(width - 1, x + r + 1)
        const outIdx = (rowOffset + outX) * 3
        const inIdx = (rowOffset + inX) * 3
        sr += bufA[inIdx] - bufA[outIdx]
        sg += bufA[inIdx + 1] - bufA[outIdx + 1]
        sb += bufA[inIdx + 2] - bufA[outIdx + 2]
      }
    }

    // Vertical pass: bufB -> bufA
    for (let x = 0; x < width; x++) {
      let sr = 0
      let sg = 0
      let sb = 0
      for (let k = -r; k <= r; k++) {
        const sy = Math.max(0, Math.min(height - 1, k))
        const idx = (sy * width + x) * 3
        sr += bufB[idx]
        sg += bufB[idx + 1]
        sb += bufB[idx + 2]
      }
      for (let y = 0; y < height; y++) {
        const dstIdx = (y * width + x) * 3
        bufA[dstIdx] = sr / win
        bufA[dstIdx + 1] = sg / win
        bufA[dstIdx + 2] = sb / win

        const outY = Math.max(0, y - r)
        const inY = Math.min(height - 1, y + r + 1)
        const outIdx = (outY * width + x) * 3
        const inIdx = (inY * width + x) * 3
        sr += bufB[inIdx] - bufB[outIdx]
        sg += bufB[inIdx + 1] - bufB[outIdx + 1]
        sb += bufB[inIdx + 2] - bufB[outIdx + 2]
      }
    }
  }

  for (let i = 0; i < count; i++) {
    const srcIdx = i * 3
    const dstIdx = i * 4
    const cr = bufA[srcIdx]
    const cg = bufA[srcIdx + 1]
    const cb = bufA[srcIdx + 2]
    const lum = 0.2126 * cr + 0.7152 * cg + 0.0722 * cb
    data[dstIdx] = Math.round((lum + (cr - lum) * saturation) * brightness)
    data[dstIdx + 1] = Math.round((lum + (cg - lum) * saturation) * brightness)
    data[dstIdx + 2] = Math.round((lum + (cb - lum) * saturation) * brightness)
    data[dstIdx + 3] = 255
  }
}

function drawAmbientBlurredBackdrop(
  ctx: CanvasRenderingContext2D,
  source: SocialCardSource,
  srcWidth: number,
  srcHeight: number,
  width: number,
  height: number,
) {
  const grad = ctx.createLinearGradient(0, 0, 0, height)
  grad.addColorStop(0, '#3B2218')
  grad.addColorStop(1, '#1D100B')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, width, height)

  const bw = 72
  const bh = Math.max(1, Math.round(bw * (height / width)))
  const srcAspect = srcWidth / srcHeight
  const dstAspect = width / height

  try {
    const blurCanvas = document.createElement('canvas')
    blurCanvas.width = bw
    blurCanvas.height = bh
    const bctx = blurCanvas.getContext('2d')
    if (!bctx) throw new Error('No 2D context for blur canvas')

    bctx.imageSmoothingEnabled = true
    bctx.imageSmoothingQuality = 'high'
    let dw = bw * 1.22
    let dh = bh * 1.22
    if (srcAspect > dstAspect) dw = dh * srcAspect
    else dh = dw / srcAspect
    bctx.drawImage(source, (bw - dw) / 2, (bh - dh) / 2, dw, dh)

    const imgData = bctx.getImageData(0, 0, bw, bh)
    applyAmbientBlurToImageData(imgData.data, bw, bh, 4, 3, 1.28, 0.78)
    bctx.putImageData(imgData, 0, 0)

    ctx.save()
    ctx.imageSmoothingEnabled = true
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(blurCanvas, 0, 0, width, height)
    ctx.restore()
  } catch {
    try {
      const tinyW = 20
      const tinyH = Math.max(1, Math.round(tinyW * (height / width)))
      const tinyCanvas = document.createElement('canvas')
      tinyCanvas.width = tinyW
      tinyCanvas.height = tinyH
      const tctx = tinyCanvas.getContext('2d')
      if (tctx) {
        tctx.imageSmoothingEnabled = true
        tctx.imageSmoothingQuality = 'high'
        let dw = tinyW * 1.22
        let dh = tinyH * 1.22
        if (srcAspect > dstAspect) dw = dh * srcAspect
        else dh = dw / srcAspect
        tctx.drawImage(source, (tinyW - dw) / 2, (tinyH - dh) / 2, dw, dh)

        ctx.save()
        ctx.imageSmoothingEnabled = true
        ctx.imageSmoothingQuality = 'high'
        ctx.drawImage(tinyCanvas, 0, 0, width, height)
        ctx.restore()
      }
    } catch {
      // Fallback solid cocoa gradient already drawn above
    }
  }

  const overlay = ctx.createRadialGradient(
    width / 2,
    height / 2,
    120,
    width / 2,
    height / 2,
    height * 0.7,
  )
  overlay.addColorStop(0, 'rgba(29, 16, 11, 0.10)')
  overlay.addColorStop(1, 'rgba(18, 9, 6, 0.52)')
  ctx.fillStyle = overlay
  ctx.fillRect(0, 0, width, height)
}

export function renderSocialCardCanvas(
  source: SocialCardSource,
  format: Exclude<SocialFormat, 'original'>,
  backdrop: SocialBackdrop = 'ambient',
  logoImg?: HTMLImageElement | null,
): HTMLCanvasElement {
  const { width, height } = FORMAT_SIZES[format]
  const { width: srcWidth, height: srcHeight } = getSourceDimensions(source)
  const out = document.createElement('canvas')
  out.width = width
  out.height = height
  const ctx = out.getContext('2d')!

  // 1. Backdrop
  if (backdrop === 'cream') {
    const grad = ctx.createLinearGradient(0, 0, width, height)
    grad.addColorStop(0, '#F7EFE3')
    grad.addColorStop(1, '#E6D6C0')
    ctx.fillStyle = grad
    ctx.fillRect(0, 0, width, height)
    drawArtisticCornerLogo(ctx, logoImg, format, 'cream')
    ctx.fillStyle = 'rgba(59, 34, 24, 0.14)'
    ctx.font = '700 42px sans-serif'
    ctx.fillText('★', width - 120, height - 120)
  } else if (backdrop === 'cocoa') {
    const grad = ctx.createRadialGradient(
      width * 0.5,
      height * 0.38,
      80,
      width * 0.5,
      height * 0.5,
      height * 0.72,
    )
    grad.addColorStop(0, '#5A3626')
    grad.addColorStop(0.55, '#3B2218')
    grad.addColorStop(1, '#1E100B')
    ctx.fillStyle = grad
    ctx.fillRect(0, 0, width, height)
    drawArtisticCornerLogo(ctx, logoImg, format, 'cocoa')
  } else {
    drawAmbientBlurredBackdrop(ctx, source, srcWidth, srcHeight, width, height)
  }

  // 2. Centered tilted photostrip with soft studio shadow & washi tape
  const maxW = Math.round(width * 0.78)
  const maxH = Math.round(height * (format === 'story' ? 0.72 : 0.76))
  const scale = Math.min(maxW / srcWidth, maxH / srcHeight)
  const drawW = Math.round(srcWidth * scale)
  const drawH = Math.round(srcHeight * scale)
  const cx = width / 2
  const cy = height / 2 - (format === 'story' ? 28 : 18)

  ctx.save()
  ctx.translate(cx, cy)
  ctx.rotate(-0.032)

  ctx.save()
  ctx.shadowColor = 'rgba(0, 0, 0, 0.42)'
  ctx.shadowBlur = 46
  ctx.shadowOffsetX = 10
  ctx.shadowOffsetY = 22
  ctx.fillStyle = '#FFFFFF'
  ctx.fillRect(-drawW / 2, -drawH / 2, drawW, drawH)
  ctx.restore()

  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(source, -drawW / 2, -drawH / 2, drawW, drawH)

  drawWashiTape(ctx, -drawW / 2 + 24, -drawH / 2 + 4, -0.58)
  drawWashiTape(ctx, drawW / 2 - 22, drawH / 2 - 4, -0.52)
  ctx.restore()

  // 3. Subtle brand footer signature in safe area
  ctx.save()
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = backdrop === 'cream' ? '#3B2218' : '#F1E6D6'
  ctx.globalAlpha = backdrop === 'cream' ? 0.75 : 0.85
  ctx.font = '800 28px "Be Vietnam Pro", sans-serif'
  ctx.fillText('CHẠM PHOTOBOOTH', width / 2, height - (format === 'story' ? 120 : 62))
  ctx.restore()

  return out
}

export async function renderSocialCardBlob(
  source: SocialCardSource,
  format: Exclude<SocialFormat, 'original'>,
  backdrop: SocialBackdrop = 'ambient',
): Promise<Blob> {
  await document.fonts?.ready.catch(() => {})
  const logoImg = backdrop === 'cocoa' || backdrop === 'cream' ? await loadChamLogo() : null
  const cardCanvas = renderSocialCardCanvas(source, format, backdrop, logoImg)
  return new Promise<Blob>((resolve, reject) => {
    cardCanvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('Failed to create social card blob'))),
      'image/png',
      0.92,
    )
  })
}
