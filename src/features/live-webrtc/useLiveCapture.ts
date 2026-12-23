import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import type { Socket } from 'socket.io-client'
import type { Layout } from '../../lib/layouts'
import { playBeep, playShutter } from '../../lib/sound'
import { captureVideoCanvas, composeSplitImages } from '../camera/useCamera'
import type { LiveRole } from './useLiveRoom'

type Photo = string | Record<LiveRole, string>

interface CaptureStep {
  id: string
  cellIndex: number
  startAt: number
  countdown: number
  split: boolean
  roles: LiveRole[]
  received: LiveRole[]
}

export interface CaptureUpdate {
  roomId: string
  revision: number
  step: CaptureStep | null
  preferredCell: number | null
  photos: Record<number, Photo | null>
  reset?: boolean
}

type BinaryPhoto = ArrayBuffer | Record<LiveRole, ArrayBuffer>

export function decodeCaptureJPEG(update: Omit<CaptureUpdate, 'photos'> & { photos: Record<number, BinaryPhoto> }): CaptureUpdate {
  function dataURL(buffer: ArrayBuffer) {
    const bytes = new Uint8Array(buffer)
    // Chunk boundaries must be divisible by three for concatenated base64.
    let url = 'data:image/jpeg;base64,'
    for (let offset = 0; offset < bytes.length; offset += 24576) {
      url += btoa(String.fromCharCode(...bytes.subarray(offset, offset + 24576)))
    }
    return url
  }
  const photos = Object.fromEntries(Object.entries(update.photos).map(([cell, photo]) =>
    [cell, photo instanceof ArrayBuffer ? dataURL(photo) : { host: dataURL(photo.host), guest: dataURL(photo.guest) }]))
  return { ...update, photos }
}

const emptyState: CaptureUpdate = {
  roomId: '', revision: -1, step: null, preferredCell: null, photos: {},
}

function readCanvas(video: HTMLVideoElement | null, aspect: number, width: number, mirror: boolean) {
  if (!video || video.readyState < 2 || !video.videoWidth || !video.videoHeight) return null
  try {
    return captureVideoCanvas(video, aspect, width, mirror)
  } catch {
    return null
  }
}

interface ShotPreview {
  roomId: string
  captureId: string
  cellIndex: number
  role: LiveRole
  frame: string
}

function captureLiveBtsFrame(
  localVideo: HTMLVideoElement | null,
  remoteVideo: HTMLVideoElement | null,
  aspect: number,
  split: boolean,
  ownsStep: boolean,
  isHost: boolean,
  mirrorLocal: boolean,
  mirrorPeer: boolean,
): string | null {
  if (!split) {
    const src = ownsStep ? localVideo : remoteVideo
    const mirror = ownsStep ? mirrorLocal : mirrorPeer
    const c = readCanvas(src, aspect, 720, mirror)
    return c ? c.toDataURL('image/jpeg', 0.84) : null
  }
  const halfAspect = Math.max(0.25, aspect / 2)
  const hostVid = isHost ? localVideo : remoteVideo
  const guestVid = isHost ? remoteVideo : localVideo
  const hostMirror = isHost ? mirrorLocal : mirrorPeer
  const guestMirror = isHost ? mirrorPeer : mirrorLocal
  const left = readCanvas(hostVid, halfAspect, 360, hostMirror)
  const right = readCanvas(guestVid, halfAspect, 360, guestMirror)
  if (!left || !right) return null
  const out = document.createElement('canvas')
  out.width = 720
  out.height = Math.max(1, Math.round(720 / aspect))
  const ctx = out.getContext('2d')
  if (!ctx) return null
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(left, 0, 0, out.width / 2, out.height)
  ctx.drawImage(right, out.width / 2, 0, out.width / 2, out.height)
  return out.toDataURL('image/jpeg', 0.84)
}

function thumbnail(canvas: HTMLCanvasElement) {
  const small = document.createElement('canvas')
  small.width = 320
  small.height = Math.max(1, Math.round(canvas.height * small.width / canvas.width))
  small.getContext('2d')!.drawImage(canvas, 0, 0, small.width, small.height)
  return small.toDataURL('image/jpeg', 0.7)
}

interface CaptureOptions {
  socket: RefObject<Socket | null>
  room: RefObject<string>
  role: RefObject<LiveRole | null>
  clockOffset: RefObject<number>
  localVideo: RefObject<HTMLVideoElement | null>
  remoteVideo: RefObject<HTMLVideoElement | null>
  fallback: RefObject<{ frame: string; receivedAt: number } | null>
  mirrorLocal: RefObject<boolean>
  mirrorPeer: RefObject<boolean>
  sound: RefObject<boolean>
  layout: Layout
}

export function useLiveCapture({
  socket, room, role, clockOffset, localVideo, remoteVideo, fallback, mirrorLocal, mirrorPeer, sound, layout,
}: CaptureOptions) {
  const [state, setState] = useState(emptyState)
  const stateRef = useRef(state)
  const [countVal, setCountVal] = useState(0)
  const [flashCell, setFlashCell] = useState<number | null>(null)
  const [status, setStatus] = useState('')
  const [preview, setPreview] = useState<{ key: string; url: string } | null>(null)
  const frames = useRef<{ key: string; parts: Partial<Record<LiveRole, { url: string; exact: boolean }>> }>({ key: '', parts: {} })
  const [busy, setBusy] = useState(false)
  const actionRef = useRef<symbol | null>(null)
  const flashTimer = useRef<number>(0)
  const localShot = useRef<{ roomId: string; captureId: string; cellIndex: number; jpeg: ArrayBuffer } | null>(null)
  const [composed, setComposed] = useState<Record<number, { photo: Photo; url: string }>>({})
  const compositionCache = useRef(new WeakMap<Record<LiveRole, string>, Map<number, Promise<string>>>())
  const motionClipsRef = useRef<Record<number, string[]>>({})
  const [motionClips, setMotionClips] = useState<Record<number, string[]>>({})

  const showFrame = useCallback((packet: ShotPreview, exact = true) => {
    const step = stateRef.current.step
    if (packet.roomId !== room.current || !step || step.id !== packet.captureId ||
        step.cellIndex !== packet.cellIndex || !step.roles.includes(packet.role)) return
    const key = `${step.id}:${step.cellIndex}`
    const previous = frames.current.key === key ? frames.current.parts : {}
    if (!exact && previous[packet.role]?.exact) return
    const parts = { ...previous, [packet.role]: { url: packet.frame, exact } }
    frames.current = { key, parts }
    if (!step.split) {
      setPreview({ key, url: packet.frame })
    } else if (parts.host && parts.guest) {
      const aspect = layout.cells[step.cellIndex]?.aspect ?? 4 / 3
      void composeSplitImages(parts.host.url, parts.guest.url, aspect, 480).then(url => {
        if (frames.current.parts === parts) setPreview({ key, url })
      }).catch(() => {})
    }
  }, [layout, room])

  const reset = useCallback(() => {
    stateRef.current = emptyState
    actionRef.current = null
    localShot.current = null
    motionClipsRef.current = {}
    setMotionClips({})
    window.clearTimeout(flashTimer.current)
    setState(emptyState)
    setCountVal(0)
    setBusy(false)
    setFlashCell(null)
    setStatus('')
  }, [])

  const applyUpdate = useCallback((update: CaptureUpdate, snapshot = false) => {
    const previous = stateRef.current
    if (update.roomId !== room.current || (previous.roomId === update.roomId && update.revision <= previous.revision)) return
    let photos = previous.photos
    if (update.reset) {
      motionClipsRef.current = {}
      setMotionClips({})
      frames.current = { key: '', parts: {} }
      setPreview(null)
      localShot.current = null
    }
    if (snapshot || update.reset) photos = update.photos
    else if (Object.keys(update.photos).length) photos = { ...photos, ...update.photos }
    const next = { ...update, photos }
    if (update.reset || (previous.step && !next.photos[previous.step.cellIndex] &&
        previous.step.id !== next.step?.id)) {
      window.clearTimeout(flashTimer.current)
      setFlashCell(null)
    }
    if (!next.step) {
      setCountVal(0)
      setStatus('')
    }
    stateRef.current = next
    setState(next)
  }, [room])

  const sync = useCallback(() => {
    const code = room.current
    const client = socket.current
    if (!code || !client?.connected) return
    client.volatile.timeout(2500).emit('live:get-capture', { roomId: code, revision: stateRef.current.revision },
      (error: Error | null, snapshot: CaptureUpdate | null) => {
        if (!error && snapshot) applyUpdate(snapshot, true)
      })
  }, [applyUpdate, room, socket])

  const receive = useCallback((update: CaptureUpdate) => {
    if (update.revision > stateRef.current.revision + 1) sync()
    else applyUpdate(update)
  }, [applyUpdate, sync])

  const receiveOwn = useCallback((update: CaptureUpdate & { captureId: string; cellIndex: number }) => {
    const shot = localShot.current
    if (!shot || shot.roomId !== update.roomId || shot.captureId !== update.captureId || shot.cellIndex !== update.cellIndex) {
      sync()
      return
    }
    receive(decodeCaptureJPEG({ ...update, photos: { [shot.cellIndex]: shot.jpeg } }))
  }, [receive, sync])

  const request = useCallback((event: string, payload: object) => {
    const client = socket.current
    if (!client?.connected || !room.current || actionRef.current) return
    const action = Symbol(event)
    actionRef.current = action
    setBusy(true)
    setStatus('')
    client.timeout(2500).emit(event, { roomId: room.current, ...payload },
      (error: Error | null, result?: { ok: boolean; error?: string }) => {
        if (actionRef.current !== action) return
        actionRef.current = null
        setBusy(false)
        if (error || !result?.ok) {
          setStatus(result?.error ?? 'Thao tác chưa hoàn tất. Hãy thử lại.')
          sync()
        }
      })
  }, [room, socket, sync])

  const triggerCapture = useCallback((cellIndex: number | null = null) => {
    if (stateRef.current.step) return
    request('live:start-capture', { cellIndex, revision: stateRef.current.revision })
  }, [request])

  const cancelCapture = useCallback(() => {
    const step = stateRef.current.step
    if (step) request('live:cancel-capture', { captureId: step.id })
  }, [request])

  const retakeCell = useCallback((cellIndex?: number) => {
    if (!stateRef.current.step) request('live:retake', { cellIndex, revision: stateRef.current.revision })
  }, [request])

  const { id, cellIndex, startAt, countdown, split } = state.step ?? {}
  const ownsStep = Boolean(role.current && state.step?.roles.includes(role.current))
  const aspect = cellIndex === undefined ? 4 / 3 : layout.cells[cellIndex]?.aspect ?? 4 / 3
  const key = id ? `${id}:${cellIndex}` : null

  useEffect(() => {
    if (!key || cellIndex === undefined || startAt === undefined || countdown === undefined) return

    const stepStart = startAt
    const shutterAt = stepStart + countdown * 1000
    const code = room.current
    const photographer = role.current
    let lastCount = 0
    let shutter = false
    let sending = false
    let lastSend = 0
    let jpeg: ArrayBuffer | null = null
    let encoding = false
    let accepted = false
    let stopped = false
    const stepRing: string[] = []
    let lastSample = 0

    function sampleBts(nowMs: number, force = false) {
      if (!force && nowMs - lastSample < 100) return
      lastSample = nowMs
      const frame = captureLiveBtsFrame(
        localVideo.current,
        remoteVideo.current,
        aspect,
        Boolean(split),
        ownsStep,
        photographer === 'host',
        mirrorLocal.current,
        mirrorPeer.current,
      )
      if (!frame) return
      stepRing.push(frame)
      if (stepRing.length > 16) stepRing.shift()
    }

    function tick() {
      const step = stateRef.current.step
      if (!step || step.id !== id || step.cellIndex !== cellIndex) return
      const now = Date.now() + clockOffset.current
      if (now < stepStart) return
      const elapsed = now - shutterAt
      const count = Math.max(0, Math.ceil(-elapsed / 1000))
      if (count !== lastCount) {
        lastCount = count
        setCountVal(count)
        if (count) playBeep(count === 1, sound.current)
      }
      if (elapsed < 0) {
        sampleBts(now)
        return
      }

      if (!shutter) {
        shutter = true
        sampleBts(now, true)
        if (stepRing.length > 0) {
          const nextClips = { ...motionClipsRef.current, [step.cellIndex]: [...stepRing] }
          motionClipsRef.current = nextClips
          setMotionClips(nextClips)
        }
        if (elapsed < 500) {
          setFlashCell(step.cellIndex)
          window.clearTimeout(flashTimer.current)
          flashTimer.current = window.setTimeout(() => setFlashCell(null), 150)
          playShutter(sound.current)
        }
        if (elapsed < 2000 && (split || !ownsStep)) {
          const relay = fallback.current
          const frame = readCanvas(remoteVideo.current, aspect, 360, mirrorPeer.current)?.toDataURL('image/jpeg', 0.7) ??
            (relay && Date.now() - relay.receivedAt < 2000 ? relay.frame : null)
          if (frame) showFrame({ roomId: code, captureId: step.id, cellIndex: step.cellIndex,
            role: photographer === 'host' ? 'guest' : 'host', frame }, false)
        }
      }

      if (elapsed > 8000 && ownsStep && !jpeg && photographer && !step.received.includes(photographer)) {
        setStatus('Camera chưa có ảnh. Hãy hủy lượt và thử lại.')
      }

      if (!ownsStep || !photographer || accepted || step.received.includes(photographer)) return
      if (!jpeg && !encoding && elapsed < 2000) {
        const canvas = readCanvas(localVideo.current, aspect, split ? 900 : 1080, mirrorLocal.current)
        if (!canvas) return
        encoding = true
        const packet = { roomId: code, captureId: step.id, cellIndex: step.cellIndex,
          role: photographer, frame: thumbnail(canvas) }
        showFrame(packet)
        if (socket.current?.connected) socket.current.emit('live:shot-preview', packet)
        canvas.toBlob(async blob => {
          try {
            if (!blob || stopped) return
            const buffer = await blob.arrayBuffer()
            if (stopped) return
            jpeg = buffer
            localShot.current = { roomId: code, captureId: step.id, cellIndex: step.cellIndex, jpeg }
            tick()
          } catch {
            if (!stopped) setStatus('Không đọc được ảnh. Hãy hủy lượt và thử lại.')
          } finally {
            encoding = false
          }
        }, 'image/jpeg', 0.84)
      }
      const client = socket.current
      if (!jpeg || sending || !client?.connected || now - lastSend < 1000) return
      sending = true
      lastSend = now
      client.timeout(6000).emit('live:shot-ready', { roomId: code, captureId: id, cellIndex, jpeg },
        (error: Error | null, result?: { ok: boolean }) => {
          sending = false
          accepted = !error && Boolean(result?.ok)
        })
    }

    tick()
    const timer = window.setInterval(tick, 50)
    const syncTimer = window.setInterval(sync, 2500)
    return () => {
      stopped = true
      window.clearInterval(timer)
      window.clearInterval(syncTimer)
      setCountVal(0)
      setStatus('')
    }
  }, [aspect, cellIndex, clockOffset, countdown, fallback, id, key, localVideo, mirrorLocal,
    mirrorPeer, ownsStep, remoteVideo, role, room, showFrame, socket, sound, split, startAt, sync])

  useEffect(() => () => {
    window.clearTimeout(flashTimer.current)
  }, [])

  useEffect(() => {
    let stopped = false
    const cache = compositionCache.current
    const pending = Object.entries(state.photos).map(async ([index, photo]) => {
      if (!photo || typeof photo === 'string') return null
      const aspect = layout.cells[Number(index)]?.aspect ?? 4 / 3
      let variants = cache.get(photo)
      if (!variants) {
        variants = new Map()
        cache.set(photo, variants)
      }
      let image = variants.get(aspect)
      if (!image) {
        image = composeSplitImages(photo.host, photo.guest, aspect)
        variants.set(aspect, image)
      }
      return [index, { photo, url: await image }] as const
    })
    void Promise.all(pending).then((entries) => {
      if (!stopped) setComposed(Object.fromEntries(entries.filter((entry) => entry !== null)))
    }).catch(() => {
      if (!stopped) setStatus('Không ghép được ảnh. Hãy chụp lại ô này.')
    })
    return () => { stopped = true }
  }, [layout, state.photos])

  const shots = useMemo(() => {
    const ready: Record<number, string> = {}
    for (const [index, photo] of Object.entries(state.photos)) {
      const cell = Number(index)
      if (typeof photo === 'string') ready[cell] = photo
      else if (photo && composed[cell]?.photo === photo) ready[cell] = composed[cell].url
    }
    return ready
  }, [composed, state.photos])
  const activeCell = cellIndex ?? state.preferredCell ?? layout.cells.findIndex((_, index) => !state.photos[index])

  return {
    reset, applyUpdate, receive, sync, shots, motionClips, shooting: Boolean(state.step), busy, countVal, flashCell, status,
    showFrame, receiveOwn,
    revision: state.revision,
    activeCell: activeCell < 0 ? null : activeCell,
    preview: preview && preview.key === key ? preview.url : null,
    triggerCapture, cancelCapture, retakeCell,
  }
}
