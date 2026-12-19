export const DEFAULT_STRIP_CAPTION = 'Chạm Photobooth'

export const STRIP_BRAND_PARTS = [
  { src: '/cham-wordmark.png', width: 180, height: 53, displayHeight: 34 },
  // Keep the PHOTOBOOTH portion of the existing lockup, before ONLINE.
  { src: '/cham-photobooth-online.png', width: 234, height: 22, displayHeight: 18 },
] as const

export function stripCaptionText(caption?: string) {
  const original = typeof caption === 'string' ? caption : ''
  const text = original.trim()
  if (
    !text ||
    /^(CHẠM|SNAPORA) · MEMORIES$/i.test(text) ||
    text.toLowerCase() === DEFAULT_STRIP_CAPTION.toLowerCase()
  ) {
    return DEFAULT_STRIP_CAPTION
  }
  return original
}

let brandImages: Promise<HTMLImageElement[]> | undefined

export function loadStripBrand() {
  brandImages ??= Promise.all(
    STRIP_BRAND_PARTS.map(async ({ src }) => {
      const image = new Image()
      image.src = src
      await image.decode()
      return image
    }),
  ).catch((error) => {
    brandImages = undefined
    throw error
  })
  return brandImages
}

export function drawStripBrand(
  ctx: CanvasRenderingContext2D,
  images: HTMLImageElement[],
  color: string,
  centerX: number,
  centerY: number,
) {
  const gap = 10
  const height = STRIP_BRAND_PARTS[0].displayHeight
  const widths = STRIP_BRAND_PARTS.map((part) => (part.width / part.height) * part.displayHeight)
  const width = Math.ceil(widths[0] + gap + widths[1])
  const stamp = document.createElement('canvas')
  stamp.width = width * 2
  stamp.height = height * 2
  const stampCtx = stamp.getContext('2d')
  if (!stampCtx) return

  stampCtx.scale(2, 2)
  STRIP_BRAND_PARTS.forEach((part, index) => {
    stampCtx.drawImage(
      images[index],
      0,
      0,
      part.width,
      part.height,
      index === 0 ? 0 : widths[0] + gap,
      (height - part.displayHeight) / 2,
      widths[index],
      part.displayHeight,
    )
  })
  stampCtx.globalCompositeOperation = 'source-in'
  stampCtx.fillStyle = color
  stampCtx.fillRect(0, 0, width, height)
  ctx.drawImage(stamp, centerX - width / 2, centerY - height / 2, width, height)
}
