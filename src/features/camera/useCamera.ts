import { useCallback, useEffect, useRef, useState } from 'react'

export type FacingMode = 'user' | 'environment'

export type CameraErrorCode =
  | ''
  | 'unsupported'
  | 'insecure'
  | 'permission-denied'
  | 'not-found'
  | 'in-use'
  | 'overconstrained'
  | 'unknown'

export function classifyCameraError(
  err: unknown,
  isSecureContext = true,
): { code: CameraErrorCode; message: string } {
  if (!isSecureContext) {
    return {
      code: 'insecure',
      message: 'Trình duyệt chặn camera vì trang chưa dùng HTTPS hoặc localhost.',
    }
  }
  const name =
    err && typeof err === 'object' && 'name' in err ? String((err as { name?: unknown }).name || '') : ''

  if (name === 'NotAllowedError' || name === 'PermissionDeniedError' || name === 'SecurityError') {
    return {
      code: 'permission-denied',
      message:
        'Quyền camera đang bị chặn. Hãy bấm biểu tượng ổ khóa hoặc cài đặt trang trên thanh địa chỉ để cho phép, rồi bấm Thử lại.',
    }
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
    return {
      code: 'not-found',
      message: 'Không tìm thấy camera trên thiết bị. Hãy kiểm tra kết nối webcam rồi bấm Thử lại.',
    }
  }
  if (name === 'NotReadableError' || name === 'TrackStartError' || name === 'AbortError') {
    return {
      code: 'in-use',
      message:
        'Camera đang được ứng dụng khác sử dụng (ví dụ Zoom, Meet, OBS). Hãy đóng ứng dụng đó rồi bấm Thử lại.',
    }
  }
  if (name === 'OverconstrainedError' || name === 'ConstraintNotSatisfiedError') {
    return {
      code: 'overconstrained',
      message: 'Camera hiện tại không hỗ trợ độ phân giải yêu cầu. Hãy đổi camera hoặc bấm Thử lại.',
    }
  }
  return {
    code: 'unknown',
    message: 'Không mở được camera. Hãy kiểm tra thiết bị và quyền truy cập rồi bấm Thử lại.',
  }
}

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
  const isSecure = typeof window === 'undefined' ? true : window.isSecureContext !== false
  const supported =
    typeof navigator !== 'undefined' && Boolean(navigator.mediaDevices?.getUserMedia)
  const [stream, setStream] = useState<MediaStream | null>(null)
  const [errorState, setErrorState] = useState<{ code: CameraErrorCode; message: string }>(() => {
    if (!isSecure) return classifyCameraError(null, false)
    if (!supported) return { code: 'unsupported', message: 'Trình duyệt không hỗ trợ camera.' }
    return { code: '', message: '' }
  })
  const error = errorState.message
  const errorCode = errorState.code
  const [audioWarning, setAudioWarning] = useState('')
  const [ready, setReady] = useState(false)
  const [hasAudio, setHasAudio] = useState(false)
  const [micEnabled, setMicEnabled] = useState(true)
  const [micVolume, setMicVolumeState] = useState(1)
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([])
  const [selectedDeviceId, setSelectedDeviceId] = useState('')
  const [activeDeviceId, setActiveDeviceId] = useState('')
  const [retryNonce, setRetryNonce] = useState(0)
  const micEnabledRef = useRef(true)
  const micVolumeRef = useRef(1)
  const micAudioCtxRef = useRef<AudioContext | null>(null)
  const gainNodeRef = useRef<GainNode | null>(null)
  const gainedStreamRef = useRef<MediaStream | null>(null)
  const rawStreamRef = useRef<MediaStream | null>(null)
  const videoElRef = useRef<HTMLVideoElement | null>(null)
  const prevFacingRef = useRef<FacingMode>(facingMode)

  useEffect(() => {
    micEnabledRef.current = micEnabled
    micVolumeRef.current = micVolume
  }, [micEnabled, micVolume])

  useEffect(() => {
    if (!supported || !isSecure) return
    let active = true
    let rawStream: MediaStream | null = null
    let recoverTimer = 0
    let needsRecover = false
    let recoverQueued = false
    let trackEndedCleanups: Array<() => void> = []

    const facingChanged = prevFacingRef.current !== facingMode
    prevFacingRef.current = facingMode
    const requestedDeviceId = facingChanged ? '' : selectedDeviceId
    if (facingChanged && selectedDeviceId) {
      setSelectedDeviceId('')
    }

    const scheduleRecover = () => {
      if (!active || recoverQueued) return
      recoverQueued = true
      recoverTimer = window.setTimeout(() => {
        if (active) setRetryNonce((n) => n + 1)
      }, 350)
    }

    const refreshDevices = async () => {
      if (!navigator.mediaDevices?.enumerateDevices) return
      try {
        const list = await navigator.mediaDevices.enumerateDevices()
        if (!active) return
        setDevices(list.filter((d) => d.kind === 'videoinput'))
      } catch {
        // Ignore enumerateDevices failures cleanly
      }
    }

    const openCamera = async () => {
      const videoConstraint: MediaTrackConstraints = {
        ...(requestedDeviceId
          ? { deviceId: { exact: requestedDeviceId } }
          : { facingMode: { ideal: facingMode } }),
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
        } catch (firstErr) {
          // Only fall back when permission is still allowed or mic failed
          try {
            const s = await navigator.mediaDevices.getUserMedia({
              video: videoConstraint,
              audio: false,
            })
            return { stream: s, audioDenied: true }
          } catch {
            try {
              const s = await navigator.mediaDevices.getUserMedia({ video: true, audio: false })
              return { stream: s, audioDenied: true }
            } catch {
              throw firstErr
            }
          }
        }
      }
      try {
        const s = await navigator.mediaDevices.getUserMedia({
          video: videoConstraint,
          audio: false,
        })
        return { stream: s, audioDenied: false }
      } catch (firstErr) {
        try {
          const s = await navigator.mediaDevices.getUserMedia({ video: true, audio: false })
          return { stream: s, audioDenied: false }
        } catch {
          throw firstErr
        }
      }
    }

    const handleVisibilityOrPageShow = () => {
      if (!active || document.visibilityState !== 'visible') return
      const videoTracks = rawStream?.getVideoTracks() ?? []
      if (needsRecover || videoTracks.some((t) => t.readyState === 'ended')) {
        scheduleRecover()
      } else {
        videoElRef.current?.play().catch(() => {})
      }
    }

    document.addEventListener('visibilitychange', handleVisibilityOrPageShow)
    window.addEventListener('pageshow', handleVisibilityOrPageShow)
    navigator.mediaDevices?.addEventListener?.('devicechange', refreshDevices)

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
        const rawVideoTracks = s.getVideoTracks()

        // Use raw hardware-AEC audio tracks directly so AudioContext autoplay rules never mute the mic
        rawAudioTracks.forEach((t) => {
          t.enabled = micEnabledRef.current && micVolumeRef.current > 0
        })
        trackEndedCleanups = rawVideoTracks.map((t) => {
          const onEnded = () => {
            if (!active) return
            if (document.visibilityState === 'visible') {
              scheduleRecover()
            } else {
              needsRecover = true
            }
          }
          t.addEventListener('ended', onEnded)
          return () => t.removeEventListener('ended', onEnded)
        })

        const currentDeviceId = rawVideoTracks[0]?.getSettings?.().deviceId || requestedDeviceId
        setActiveDeviceId(currentDeviceId)
        setHasAudio(rawAudioTracks.length > 0)
        setAudioWarning(
          audioDenied
            ? 'Không mở được micro. Kiểm tra quyền micro trên trình duyệt nếu muốn nói chuyện.'
            : '',
        )
        setStream(s)
        setErrorState({ code: '', message: '' })
        setReady(true)
        void refreshDevices()
      })
      .catch((err) => {
        if (!active) return
        setHasAudio(false)
        setAudioWarning('')
        setErrorState(classifyCameraError(err, isSecure))
        setReady(false)
        void refreshDevices()
      })

    return () => {
      active = false
      if (recoverTimer) window.clearTimeout(recoverTimer)
      document.removeEventListener('visibilitychange', handleVisibilityOrPageShow)
      window.removeEventListener('pageshow', handleVisibilityOrPageShow)
      navigator.mediaDevices?.removeEventListener?.('devicechange', refreshDevices)
      for (const cleanup of trackEndedCleanups) cleanup()
      gainNodeRef.current = null
      gainedStreamRef.current = null
      rawStream?.getTracks().forEach((t) => t.stop())
      rawStreamRef.current = null
      micAudioCtxRef.current?.close().catch(() => {})
      micAudioCtxRef.current = null
    }
  }, [facingMode, idealFps, idealHeight, idealWidth, isSecure, retryNonce, selectedDeviceId, supported, wantAudio])

  const retryCamera = useCallback(() => {
    setRetryNonce((n) => n + 1)
  }, [])

  const selectDevice = useCallback((deviceId: string) => {
    setSelectedDeviceId(deviceId)
  }, [])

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
      videoElRef.current = el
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
    errorCode,
    audioWarning,
    ready,
    attachVideo,
    hasAudio,
    micEnabled,
    toggleMic,
    micVolume,
    setMicVolume,
    retryCamera,
    devices,
    activeDeviceId,
    selectDevice,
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
