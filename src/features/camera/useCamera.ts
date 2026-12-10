import { useCallback, useEffect, useState } from 'react'

export type FacingMode = 'user' | 'environment'

export function useCamera(facingMode: FacingMode = 'user') {
  const supported = typeof navigator !== 'undefined' && Boolean(navigator.mediaDevices?.getUserMedia)
  const [stream, setStream] = useState<MediaStream | null>(null)
  const [error, setError] = useState<string>(() =>
    supported ? '' : 'Trình duyệt không hỗ trợ camera.',
  )
  const [ready, setReady] = useState(false)

  useEffect(() => {
    if (!supported) return
    let active = true
    let localStream: MediaStream | null = null

    const openCamera = async () => {
      try {
        return await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: facingMode },
            width: { ideal: 1280 },
            height: { ideal: 960 },
          },
          audio: false,
        })
      } catch {
        return navigator.mediaDevices.getUserMedia({ video: true, audio: false })
      }
    }

    openCamera()
      .then((s) => {
        if (!active) {
          s.getTracks().forEach((t) => t.stop())
          return
        }
        localStream = s
        setStream(s)
        setError('')
        setReady(true)
      })
      .catch(() => {
        if (!active) return
        setError('Không mở được camera. Hãy cấp quyền truy cập camera cho trình duyệt.')
        setReady(false)
      })

    return () => {
      active = false
      localStream?.getTracks().forEach((t) => t.stop())
    }
  }, [facingMode, supported])

  const attachVideo = useCallback(
    (el: HTMLVideoElement | null) => {
      if (!el) return
      el.playsInline = true
      el.setAttribute('playsinline', 'true')
      el.muted = true
      if (stream && el.srcObject !== stream) {
        el.srcObject = stream
        el.play().catch(() => {})
      }
    },
    [stream],
  )

  return { stream, error, ready, attachVideo }
}

/**
 * Crops the current video frame to targetAspect (width / height), mirrored horizontally
 * for front camera consistency, and outputs a JPEG data URL.
 */
export function captureVideoFrame(
  video: HTMLVideoElement,
  targetAspect: number,
  outWidth = 1080,
  mirror = true,
): string {
  const vw = video.videoWidth || 1280
  const vh = video.videoHeight || 720
  let sw = vw
  let sh = sw / targetAspect
  if (sh > vh) {
    sh = vh
    sw = sh * targetAspect
  }
  const sx = (vw - sw) / 2
  const sy = (vh - sh) / 2

  const c = document.createElement('canvas')
  c.width = outWidth
  c.height = Math.round(outWidth / targetAspect)
  const ctx = c.getContext('2d')!

  if (mirror) {
    ctx.translate(c.width, 0)
    ctx.scale(-1, 1)
  }
  ctx.drawImage(video, sx, sy, sw, sh, 0, 0, c.width, c.height)
  return c.toDataURL('image/jpeg', 0.9)
}

/**
 * Combines two half-width frames (left = host, right = guest) into one crisp cell image.
 */
export async function composeSplitImages(
  leftSrc: string,
  rightSrc: string,
  targetAspect: number,
  outWidth = 1080,
): Promise<string> {
  const load = (src: string) =>
    new Promise<HTMLImageElement>((res, rej) => {
      const im = new window.Image()
      im.onload = () => res(im)
      im.onerror = rej
      im.src = src
    })

  const [leftImg, rightImg] = await Promise.all([load(leftSrc), load(rightSrc)])
  const outH = Math.round(outWidth / targetAspect)
  const halfW = Math.floor(outWidth / 2)
  const halfAspect = halfW / outH

  const c = document.createElement('canvas')
  c.width = outWidth
  c.height = outH
  const ctx = c.getContext('2d')!

  const drawHalf = (img: HTMLImageElement, dx: number) => {
    let sw = img.naturalWidth
    let sh = sw / halfAspect
    if (sh > img.naturalHeight) {
      sh = img.naturalHeight
      sw = sh * halfAspect
    }
    const sx = (img.naturalWidth - sw) / 2
    const sy = (img.naturalHeight - sh) / 2
    ctx.drawImage(img, sx, sy, sw, sh, dx, 0, halfW, outH)
  }

  drawHalf(leftImg, 0)
  drawHalf(rightImg, halfW)
  // Crisp thin center divider
  ctx.fillStyle = 'rgba(255,255,255,0.65)'
  ctx.fillRect(halfW - 1, 0, 2, outH)

  return c.toDataURL('image/jpeg', 0.92)
}
