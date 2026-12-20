import * as THREE from 'three'
import type { Gallery3DItem } from './types'

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')!
  return [canvas, ctx]
}

function finalizeTexture(canvas: HTMLCanvasElement, maxAnisotropy = 1): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = Math.min(Math.max(1, maxAnisotropy), 8)
  tex.needsUpdate = true
  return tex
}

export function createOuterWallTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(4, 256)
  const grad = ctx.createLinearGradient(0, 0, 0, 256)
  grad.addColorStop(0, '#160C08')
  grad.addColorStop(0.2, '#2B1810')
  grad.addColorStop(0.6, '#2B1810')
  grad.addColorStop(0.86, '#23130D')
  grad.addColorStop(1, '#130A07')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, 4, 256)
  return finalizeTexture(canvas)
}

export function createInnerPillarTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(4, 256)
  const grad = ctx.createLinearGradient(0, 0, 0, 256)
  grad.addColorStop(0, '#180D09')
  grad.addColorStop(0.3, '#331D14')
  grad.addColorStop(0.8, '#2B1810')
  grad.addColorStop(1, '#150B07')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, 4, 256)
  return finalizeTexture(canvas)
}

export function createFloorTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(1024, 1024)
  ctx.fillStyle = '#140B07'
  ctx.fillRect(0, 0, 1024, 1024)
  const grad = ctx.createRadialGradient(512, 512, (512 * 12.2) / 18, 512, 512, 512)
  grad.addColorStop(0, '#140B07')
  grad.addColorStop(0.55, '#22130D')
  grad.addColorStop(1, '#160C08')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, 1024, 1024)
  return finalizeTexture(canvas)
}

export function createGlowTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 512)
  ctx.clearRect(0, 0, 256, 512)

  // Elliptical top-down picture-light glow centered above frame top edge
  ctx.save()
  ctx.translate(128, 186)
  ctx.scale(1, 1.3)
  const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, 128)
  grad.addColorStop(0, 'rgba(255, 200, 110, 0.94)')
  grad.addColorStop(0.32, 'rgba(255, 200, 110, 0.58)')
  grad.addColorStop(0.66, 'rgba(255, 200, 110, 0.18)')
  grad.addColorStop(1, 'rgba(255, 200, 110, 0)')
  ctx.fillStyle = grad
  ctx.beginPath()
  ctx.arc(0, 0, 128, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()

  // Vertical mask so light pours downward and never rings sides/bottom
  ctx.save()
  ctx.globalCompositeOperation = 'destination-in'
  const mask = ctx.createLinearGradient(0, 0, 0, 512)
  mask.addColorStop(0, 'rgba(255,255,255,1)')
  mask.addColorStop(0.4, 'rgba(255,255,255,1)')
  mask.addColorStop(0.7, 'rgba(255,255,255,0.16)')
  mask.addColorStop(0.9, 'rgba(255,255,255,0)')
  mask.addColorStop(1, 'rgba(255,255,255,0)')
  ctx.fillStyle = mask
  ctx.fillRect(0, 0, 256, 512)
  ctx.restore()

  return finalizeTexture(canvas)
}

export function createShadowTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256)
  const grad = ctx.createRadialGradient(128, 128, 0, 128, 128, 128)
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.52)')
  grad.addColorStop(0.25, 'rgba(0, 0, 0, 0.52)')
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, 256, 256)
  return finalizeTexture(canvas)
}

export function createFramedStripTexture(
  source: HTMLImageElement | HTMLCanvasElement,
  maxAnisotropy: number,
): THREE.CanvasTexture {
  const W = 768
  const H = 1034
  const [canvas, ctx] = makeCanvas(W, H)

  // Archival museum cream mat backing
  const bg = ctx.createLinearGradient(0, 0, 0, H)
  bg.addColorStop(0, '#F7EFE3')
  bg.addColorStop(1, '#EFE3D0')
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, W, H)

  // Subtle recessed inner bevel
  ctx.strokeStyle = 'rgba(59, 34, 24, 0.14)'
  ctx.lineWidth = 3
  ctx.strokeRect(20, 20, W - 40, H - 40)

  const srcW =
    source instanceof HTMLImageElement ? source.naturalWidth : source.width
  const srcH =
    source instanceof HTMLImageElement ? source.naturalHeight : source.height

  if (srcW > 0 && srcH > 0) {
    const padX = 48
    const padY = 52
    const availW = W - padX * 2
    const availH = H - padY * 2
    const scale = Math.min(availW / srcW, availH / srcH)
    const drawW = srcW * scale
    const drawH = srcH * scale
    const dx = (W - drawW) / 2
    const dy = (H - drawH) / 2

    ctx.save()
    ctx.shadowColor = 'rgba(24, 12, 6, 0.28)'
    ctx.shadowBlur = 24
    ctx.shadowOffsetY = 10
    ctx.drawImage(source, dx, dy, drawW, drawH)
    ctx.restore()

    ctx.strokeStyle = 'rgba(59, 34, 24, 0.12)'
    ctx.lineWidth = 1.5
    ctx.strokeRect(dx, dy, drawW, drawH)
  }

  return finalizeTexture(canvas, maxAnisotropy)
}

function truncateText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string {
  if (ctx.measureText(text).width <= maxWidth) return text
  const ellipsis = '…'
  let out = text.trim()
  while (out.length > 0 && ctx.measureText(out + ellipsis).width > maxWidth) {
    out = out.slice(0, -1).trimEnd()
  }
  return out + ellipsis
}

export function createBlankCanvasTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const W = 512
  const H = 688
  const [canvas, ctx] = makeCanvas(W, H)

  ctx.fillStyle = '#FFFFFF'
  ctx.fillRect(0, 0, W, H)

  ctx.strokeStyle = 'rgba(59, 34, 24, 0.06)'
  ctx.lineWidth = 2
  ctx.strokeRect(18, 18, W - 36, H - 36)

  return finalizeTexture(canvas, maxAnisotropy)
}

export function createPlaqueLabelTexture(item: Gallery3DItem): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(640, 260)
  ctx.clearRect(0, 0, 640, 260)
  const maxW = 590

  ctx.textAlign = 'center'
  ctx.textBaseline = 'alphabetic'

  ctx.fillStyle = '#F1E6D6'
  ctx.font = '700 54px "Cormorant Garamond", Georgia, serif'
  ctx.fillText(truncateText(ctx, item.title, maxW), 320, 98)

  const line2 =
    item.cellBlobs.length > 0 ? `${item.shortDate} · ${item.cellBlobs.length} ảnh nhỏ` : item.shortDate
  ctx.fillStyle = 'rgba(216, 196, 174, 0.82)'
  ctx.font = '600 28px "Be Vietnam Pro", system-ui, sans-serif'
  ctx.fillText(truncateText(ctx, line2, maxW), 320, 168)

  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.needsUpdate = true
  return tex
}

export function loadImageElement(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error(`Không tải được ảnh: ${url}`))
    img.src = url
  })
}
