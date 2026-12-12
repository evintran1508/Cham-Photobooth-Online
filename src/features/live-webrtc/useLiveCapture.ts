import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import type { Socket } from 'socket.io-client'
import type { Layout } from '../../lib/layouts'
import { playBeep, playShutter } from '../../lib/sound'
import { captureVideoFrame, composeSplitImages } from '../camera/useCamera'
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

const emptyState: CaptureUpdate = {
  roomId: '', revision: -1, step: null, preferredCell: null, photos: {},
}

function readFrame(video: HTMLVideoElement | null, aspect: number, width: number, mirror: boolean) {
  if (!video || video.readyState < 2 || !video.videoWidth || !video.videoHeight) return null
  try {
    const frame = captureVideoFrame(video, aspect, width, mirror)
    return frame.startsWith('data:image/jpeg;base64,') ? frame : null
  } catch {
    return null
  }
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
  const [busy, setBusy] = useState(false)
  const actionRef = useRef<symbol | null>(null)
  const flashTimer = useRef<number>(0)
  const [composed, setComposed] = useState<Record<number, { photo: Photo; url: string }>>({})
  const compositionCache = useRef(new WeakMap<Record<LiveRole, string>, Map<number, Promise<string>>>())

  const reset = useCallback(() => {
    stateRef.current = emptyState
    actionRef.current = null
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
    const stepKey = key
    const shutterAt = stepStart + countdown * 1000
    const code = room.current
    const photographer = role.current
    let lastCount = 0
    let shutter = false
    let sending = false
    let lastSend = 0
    let dataUrl: string | null = null
    let stopped = false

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
      if (elapsed < 0) return

      if (!shutter) {
        shutter = true
        if (elapsed < 500) {
          setFlashCell(step.cellIndex)
          window.clearTimeout(flashTimer.current)
          flashTimer.current = window.setTimeout(() => setFlashCell(null), 150)
          playShutter(sound.current)
          const relay = fallback.current
          const peer = readFrame(remoteVideo.current, aspect, 360, mirrorPeer.current) ??
            (relay && Date.now() - relay.receivedAt < 2000 ? relay.frame : null)
          if (split && peer) {
            const self = readFrame(localVideo.current, aspect, 360, mirrorLocal.current)
            if (self) {
              const [host, guest] = photographer === 'host' ? [self, peer] : [peer, self]
              void composeSplitImages(host, guest, aspect, 480).then((url) => {
                if (!stopped) setPreview({ key: stepKey, url })
              }).catch(() => {})
            }
          } else if (!ownsStep && peer) setPreview({ key: stepKey, url: peer })
        }
        setStatus('Đang nhận ảnh…')
      }

      if (elapsed > 8000) {
        setStatus(ownsStep && !dataUrl && photographer && !step.received.includes(photographer)
          ? 'Camera chưa có ảnh. Hãy hủy lượt và thử lại.'
          : 'Đang chờ đồng bộ ảnh…')
      }

      if (!ownsStep || !photographer || step.received.includes(photographer)) return
      if (!dataUrl && elapsed < 2000) {
        dataUrl = readFrame(localVideo.current, aspect, split ? 900 : 1080, mirrorLocal.current)
        if (dataUrl && !split) setPreview({ key: stepKey, url: dataUrl })
      }
      const client = socket.current
      if (!dataUrl || sending || !client?.connected || now - lastSend < 1000) return
      sending = true
      lastSend = now
      client.volatile.timeout(2000).emit('live:shot-ready', { roomId: code, captureId: id, cellIndex, dataUrl },
        () => { sending = false })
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
    mirrorPeer, ownsStep, remoteVideo, role, room, socket, sound, split, startAt, sync])

  useEffect(() => () => window.clearTimeout(flashTimer.current), [])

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
    reset, applyUpdate, receive, sync, shots, shooting: Boolean(state.step), busy, countVal, flashCell, status,
    revision: state.revision,
    activeCell: activeCell < 0 ? null : activeCell,
    preview: preview && preview.key === key ? preview.url : null,
    triggerCapture, cancelCapture, retakeCell,
  }
}
