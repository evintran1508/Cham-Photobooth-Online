export type SocialFormat = 'original' | 'story' | 'post'
export type SocialBackdrop = 'ambient' | 'cocoa' | 'cream'

const FORMAT_SIZES: Record<Exclude<SocialFormat, 'original'>, { width: number; height: number }> = {
  story: { width: 1080, height: 1920 },
  post: { width: 1080, height: 1350 },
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
  stripCanvas: HTMLCanvasElement,
  format: Exclude<SocialFormat, 'original'>,
  backdrop: SocialBackdrop = 'ambient',
): HTMLCanvasElement {
  const { width, height } = FORMAT_SIZES[format]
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
    ctx.fillStyle = 'rgba(59, 34, 24, 0.14)'
    ctx.font = '700 42px sans-serif'
    ctx.fillText('✦', 82, 130)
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
  } else {
    const grad = ctx.createLinearGradient(0, 0, 0, height)
    grad.addColorStop(0, '#3B2218')
    grad.addColorStop(1, '#1D100B')
    ctx.fillStyle = grad
    ctx.fillRect(0, 0, width, height)
    try {
      ctx.save()
      ctx.filter = 'blur(46px) saturate(1.25) brightness(0.72)'
      const srcAspect = stripCanvas.width / Math.max(1, stripCanvas.height)
      const dstAspect = width / height
      let dw = width * 1.2
      let dh = height * 1.2
      if (srcAspect > dstAspect) dw = dh * srcAspect
      else dh = dw / srcAspect
      ctx.drawImage(stripCanvas, (width - dw) / 2, (height - dh) / 2, dw, dh)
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
  const scale = Math.min(maxW / stripCanvas.width, maxH / stripCanvas.height)
  const drawW = Math.round(stripCanvas.width * scale)
  const drawH = Math.round(stripCanvas.height * scale)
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
  ctx.drawImage(stripCanvas, -drawW / 2, -drawH / 2, drawW, drawH)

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
