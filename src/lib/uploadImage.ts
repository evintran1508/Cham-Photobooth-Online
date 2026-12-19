const IMAGE_EXT_RE = /\.(png|jpe?g|webp|gif|bmp|avif|heic|heif)$/i
const HEIC_EXT_RE = /\.(heic|heif)$/i

export function isHeicFile(file: { type?: string; name?: string }): boolean {
  if (/(heic|heif)/i.test(file.type || '')) return true
  return HEIC_EXT_RE.test(file.name || '')
}

export function isImageFile(file: File): boolean {
  if (file.type.startsWith('image/')) return true
  return IMAGE_EXT_RE.test(file.name)
}

function loadImageElement(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const img = new window.Image()
    img.onload = () => {
      URL.revokeObjectURL(url)
      resolve(img)
    }
    img.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error('Could not decode image file'))
    }
    img.src = url
  })
}

/**
 * Decode an uploaded image file, normalize orientation/transparency on a white canvas,
 * downscale only if larger than `maxDimension`, and export a crisp JPEG data URL.
 */
export async function processUploadedImage(file: File, maxDimension = 1400): Promise<string> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file)
      try {
        const scale = Math.min(1, maxDimension / Math.max(bitmap.width, bitmap.height, 1))
        const w = Math.max(1, Math.round(bitmap.width * scale))
        const h = Math.max(1, Math.round(bitmap.height * scale))
        const canvas = document.createElement('canvas')
        canvas.width = w
        canvas.height = h
        const ctx = canvas.getContext('2d')!
        ctx.fillStyle = '#ffffff'
        ctx.fillRect(0, 0, w, h)
        ctx.drawImage(bitmap, 0, 0, w, h)
        return canvas.toDataURL('image/jpeg', 0.9)
      } finally {
        bitmap.close()
      }
    } catch {
      // Fall back to HTMLImageElement decoding below
    }
  }

  let img: HTMLImageElement
  try {
    img = await loadImageElement(file)
  } catch (err) {
    if (isHeicFile(file)) {
      throw Object.assign(new Error('HEIC_UNSUPPORTED'), { code: 'HEIC_UNSUPPORTED' })
    }
    throw err
  }
  const srcW = img.naturalWidth || 1
  const srcH = img.naturalHeight || 1
  const scale = Math.min(1, maxDimension / Math.max(srcW, srcH, 1))
  const w = Math.max(1, Math.round(srcW * scale))
  const h = Math.max(1, Math.round(srcH * scale))
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, w, h)
  ctx.drawImage(img, 0, 0, w, h)
  return canvas.toDataURL('image/jpeg', 0.9)
}
