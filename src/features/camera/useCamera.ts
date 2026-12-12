import { useCallback, useEffect, useRef, useState } from 'react'

export type FacingMode = 'user' | 'environment'

export interface UseCameraOptions {
  audio?: boolean
  idealWidth?: number
  idealHeight?: number
  idealFps?: number
}

export function useCamera(facingMode: FacingMode = 'user', options: UseCameraOptions = {}) {
  const wantAudio = Boolean(options.audio)
  const idealWidth = options.idealWidth ?? 1280
  const idealHeight = options.idealHeight ?? 960
  const idealFps = options.idealFps ?? 30
  const supported = typeof navigator !== 'undefined' && Boolean(navigator.mediaDevices?.getUserMedia)
  const [stream, setStream] = useState<MediaStream | null>(null)
  const [error, setError] = useState<string>(() =>
    supported ? '' : 'Trình duyệt không hỗ trợ camera.',
  )
  const [audioWarning, setAudioWarning] = useState('')
  const [ready, setReady] = useState(false)
  const [hasAudio, setHasAudio] = useState(false)
  const [micEnabled, setMicEnabled] = useState(true)
  const [micVolume, setMicVolumeState] = useState(1)
  const micEnabledRef = useRef(true)
  const micVolumeRef = useRef(1)
  const micAudioCtxRef = useRef<AudioContext | null>(null)
  const gainNodeRef = useRef<GainNode | null>(null)
  const gainedStreamRef = useRef<MediaStream | null>(null)
  const rawStreamRef = useRef<MediaStream | null>(null)

  useEffect(() => {
    micEnabledRef.current = micEnabled
    micVolumeRef.current = micVolume
  }, [micEnabled, micVolume])

  useEffect(() => {
    if (!supported) return
    let active = true
    let rawStream: MediaStream | null = null

    const openCamera = async () => {
      const videoConstraint: MediaTrackConstraints = {
        facingMode: { ideal: facingMode },
        width: { ideal: idealWidth },
        height: { ideal: idealHeight },
        frameRate: { ideal: idealFps, max: 30 },
      }
      if (wantAudio) {
        try {
          const s = await navigator.mediaDevices.getUserMedia({
            video: videoConstraint,
            audio: {
              echoCancellation: true,
              noiseSuppression: true,
              autoGainControl: true,
            },
          })
          return { stream: s, audioDenied: false }
        } catch {
          // Fall back to video-only when mic permission is denied or unavailable
          try {
            const s = await navigator.mediaDevices.getUserMedia({
              video: videoConstraint,
              audio: false,
            })
            return { stream: s, audioDenied: true }
          } catch {
            const s = await navigator.mediaDevices.getUserMedia({ video: true, audio: false })
            return { stream: s, audioDenied: true }
          }
        }
      }
      try {
        const s = await navigator.mediaDevices.getUserMedia({
          video: videoConstraint,
          audio: false,
        })
        return { stream: s, audioDenied: false }
      } catch {
        const s = await navigator.mediaDevices.getUserMedia({ video: true, audio: false })
        return { stream: s, audioDenied: false }
      }
    }

    openCamera()
      .then(({ stream: s, audioDenied }) => {
        if (!active) {
          s.getTracks().forEach((t) => t.stop())
          return
        }
        rawStream = s
        rawStreamRef.current = s
        gainedStreamRef.current = null
        gainNodeRef.current = null
        const rawAudioTracks = s.getAudioTracks()

        // Use raw hardware-AEC audio tracks directly so AudioContext autoplay rules never mute the mic
        rawAudioTracks.forEach((t) => {
          t.enabled = micEnabledRef.current && micVolumeRef.current > 0
        })
        setHasAudio(rawAudioTracks.length > 0)
        setAudioWarning(
          audioDenied
            ? 'Không mở được micro. Kiểm tra quyền micro trên trình duyệt nếu muốn nói chuyện.'
            : '',
        )
        setStream(s)
        setError('')
        setReady(true)
      })
      .catch(() => {
        if (!active) return
        setHasAudio(false)
        setAudioWarning('')
        setError('Không mở được camera. Hãy cấp quyền truy cập camera cho trình duyệt.')
        setReady(false)
      })

    return () => {
      active = false
      gainNodeRef.current = null
      gainedStreamRef.current = null
      rawStream?.getTracks().forEach((t) => t.stop())
      rawStreamRef.current = null
      micAudioCtxRef.current?.close().catch(() => {})
      micAudioCtxRef.current = null
    }
  }, [facingMode, idealFps, idealHeight, idealWidth, supported, wantAudio])

  const toggleMic = useCallback(() => {
    setMicEnabled((prev) => {
      const next = !prev
      micEnabledRef.current = next
      stream?.getAudioTracks().forEach((t) => {
        t.enabled = next && micVolumeRef.current > 0
      })
      rawStreamRef.current?.getAudioTracks().forEach((t) => {
        t.enabled = next && micVolumeRef.current > 0
      })
      return next
    })
  }, [stream])

  const setMicVolume = useCallback((vol: number) => {
    const clamped = Math.max(0, Math.min(1, vol))
    micVolumeRef.current = clamped
    setMicVolumeState(clamped)

    const raw = rawStreamRef.current
    const rawAudio = raw?.getAudioTracks()[0]
    if (!raw || !rawAudio) return

    if (clamped >= 0.99 || clamped <= 0) {
      raw.getAudioTracks().forEach((t) => {
        t.enabled = micEnabledRef.current && clamped > 0
      })
      if (gainedStreamRef.current) {
        gainedStreamRef.current = null
        gainNodeRef.current = null
        setStream(raw)
      }
      return
    }

    // Lazily create/resume GainNode inside user slider gesture when attenuating mic below 100%
    if (gainNodeRef.current && micAudioCtxRef.current) {
      micAudioCtxRef.current.resume().catch(() => {})
      gainNodeRef.current.gain.value = clamped
      gainedStreamRef.current?.getAudioTracks().forEach((t) => {
        t.enabled = micEnabledRef.current
      })
      return
    }

    try {
      const Ctor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
      if (!Ctor) return
      const ctx = new Ctor()
      ctx.resume().catch(() => {})
      const src = ctx.createMediaStreamSource(new MediaStream([rawAudio]))
      const gain = ctx.createGain()
      gain.gain.value = clamped
      const dest = ctx.createMediaStreamDestination()
      src.connect(gain)
      gain.connect(dest)

      micAudioCtxRef.current = ctx
      gainNodeRef.current = gain
      const nextStream = new MediaStream([...raw.getVideoTracks(), ...dest.stream.getAudioTracks()])
      nextStream.getAudioTracks().forEach((t) => {
        t.enabled = micEnabledRef.current
      })
      gainedStreamRef.current = nextStream
      setStream(nextStream)
    } catch {
      rawAudio.enabled = micEnabledRef.current && clamped > 0
    }
  }, [])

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

  return {
    stream,
    error,
    audioWarning,
    ready,
    attachVideo,
    hasAudio,
    micEnabled,
    toggleMic,
    micVolume,
    setMicVolume,
  }
}

/**
 * Crops the current video frame to targetAspect (width / height), mirrored horizontally
 * for front camera consistency.
 */
export function captureVideoCanvas(
  video: HTMLVideoElement,
  targetAspect: number,
  outWidth = 1080,
  mirror = true,
): HTMLCanvasElement {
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
  return c
}

export function captureVideoFrame(video: HTMLVideoElement, targetAspect: number, outWidth = 1080, mirror = true) {
  return captureVideoCanvas(video, targetAspect, outWidth, mirror).toDataURL('image/jpeg', 0.9)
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
