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
    const grad = ctx.createLinearGradient(0, 0, 0, height)
    grad.addColorStop(0, '#3B2218')
    grad.addColorStop(1, '#1D100B')
    ctx.fillStyle = grad
    ctx.fillRect(0, 0, width, height)
    try {
      ctx.save()
      ctx.filter = 'blur(46px) saturate(1.25) brightness(0.72)'
      const srcAspect = srcWidth / srcHeight
      const dstAspect = width / height
      let dw = width * 1.2
      let dh = height * 1.2
      if (srcAspect > dstAspect) dw = dh * srcAspect
      else dh = dw / srcAspect
      ctx.drawImage(source, (width - dw) / 2, (height - dh) / 2, dw, dh)
      ctx.filter = 'none'
      ctx.restore()
    } catch {
      // Fallback solid cocoa gradient already drawn above
    }
    const overlay = ctx.createRadialGradient(
      width / 2,
      height / 2,
      120,
      width / 2,
      height / 2,
      height * 0.7,
    )
    overlay.addColorStop(0, 'rgba(29, 16, 11, 0.12)')
    overlay.addColorStop(1, 'rgba(18, 9, 6, 0.58)')
    ctx.fillStyle = overlay
    ctx.fillRect(0, 0, width, height)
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
