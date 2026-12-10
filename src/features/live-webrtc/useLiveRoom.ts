import { useCallback, useEffect, useRef, useState } from 'react'
import { type Socket } from 'socket.io-client'
import { cellCount, getLayout } from '../../lib/layouts'
import { createSocket } from '../../lib/socket'
import { playBeep, playShutter } from '../../lib/sound'
import { useBooth } from '../../store'
import { captureVideoFrame, composeSplitImages } from '../camera/useCamera'

export type LiveStyle = 'split' | 'alternating'
export type LiveRole = 'host' | 'guest'

export interface LiveSettings {
  layoutId: string
  frameId: string
  filterId: string
  countdown: number
  liveStyle: LiveStyle
}

interface UseLiveRoomOptions {
  localStream: MediaStream | null
  localVideoRef: React.RefObject<HTMLVideoElement | null>
  onFinishedPhotos: (photos: string[]) => void
}

function getIceServers(): RTCIceServer[] {
  const raw = import.meta.env.VITE_ICE_SERVERS
  if (raw) {
    try {
      const parsed = JSON.parse(raw)
      if (Array.isArray(parsed)) return parsed
    } catch {
      // fall back to default STUN servers
    }
  }
  return [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ]
}

export function useLiveRoom({
  localStream,
  localVideoRef,
  onFinishedPhotos,
}: UseLiveRoomOptions) {
  const { layoutId, frameId, filterId, countdown, soundEnabled, setLayout, setFrameId, setFilter, setCountdown } =
    useBooth()

  const [socketConnected, setSocketConnected] = useState(false)
  const [roomId, setRoomId] = useState('')
  const [role, setRole] = useState<LiveRole | null>(null)
  const [liveStyle, setLiveStyle] = useState<LiveStyle>('alternating')
  const [peerConnected, setPeerConnected] = useState(false)
  const [webrtcState, setWebrtcState] = useState<'idle' | 'connecting' | 'connected' | 'failed'>('idle')
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null)
  const [roomError, setRoomError] = useState('')

  const [shots, setShots] = useState<Record<number, string>>({})
  const [activeCell, setActiveCell] = useState<number | null>(0)
  const [shooting, setShooting] = useState(false)
  const [countVal, setCountVal] = useState(0)
  const [flash, setFlash] = useState(false)

  const socketRef = useRef<Socket | null>(null)
  const pcRef = useRef<RTCPeerConnection | null>(null)
  const localStreamRef = useRef<MediaStream | null>(localStream)
  const remoteStreamRef = useRef<MediaStream | null>(null)
  const clockOffsetRef = useRef(0)
  const peerShotsRef = useRef<Record<string, string>>({})
  const peerWaitersRef = useRef<Record<string, (dataUrl: string) => void>>({})

  const roleRef = useRef(role)
  const roomIdRef = useRef(roomId)
  const liveStyleRef = useRef(liveStyle)
  const soundRef = useRef(soundEnabled)
  const layoutRef = useRef(getLayout(layoutId))
  const countdownRef = useRef(countdown)
  const onFinishedRef = useRef(onFinishedPhotos)

  useEffect(() => {
    localStreamRef.current = localStream
    remoteStreamRef.current = remoteStream
    roleRef.current = role
    roomIdRef.current = roomId
    liveStyleRef.current = liveStyle
    soundRef.current = soundEnabled
    layoutRef.current = getLayout(layoutId)
    countdownRef.current = countdown
    onFinishedRef.current = onFinishedPhotos
  }, [
    countdown,
    layoutId,
    liveStyle,
    localStream,
    onFinishedPhotos,
    remoteStream,
    role,
    roomId,
    soundEnabled,
  ])

  const cleanupPeer = useCallback(() => {
    pcRef.current?.close()
    pcRef.current = null
    setRemoteStream(null)
    setWebrtcState('idle')
  }, [])

  const ensurePeerConnection = useCallback(
    (code: string) => {
      if (pcRef.current) return pcRef.current
      const pc = new RTCPeerConnection({ iceServers: getIceServers() })
      setWebrtcState('connecting')

      const stream = localStreamRef.current
      if (stream) {
        stream.getTracks().forEach((track) => pc.addTrack(track, stream))
      }

      const inbound = new MediaStream()
      pc.ontrack = (ev) => {
        ev.streams[0]?.getTracks().forEach((t) => inbound.addTrack(t))
        if (!ev.streams[0]) inbound.addTrack(ev.track)
        setRemoteStream(inbound)
      }

      pc.onicecandidate = (ev) => {
        if (ev.candidate) {
          socketRef.current?.emit('live:signal', {
            roomId: code,
            payload: { type: 'candidate', candidate: ev.candidate },
          })
        }
      }

      pc.onconnectionstatechange = () => {
        if (pc.connectionState === 'connected') setWebrtcState('connected')
        else if (pc.connectionState === 'failed' || pc.connectionState === 'disconnected') {
          setWebrtcState('failed')
        }
      }

      pcRef.current = pc
      return pc
    },
    [],
  )

  // Attach local tracks if stream becomes available after joining room
  useEffect(() => {
    const pc = pcRef.current
    if (!pc || !localStream) return
    const senders = pc.getSenders()
    localStream.getTracks().forEach((track) => {
      const existing = senders.find((s) => s.track?.kind === track.kind)
      if (existing) existing.replaceTrack(track).catch(() => {})
      else pc.addTrack(track, localStream)
    })
  }, [localStream])

  const waitForPeerShot = useCallback((key: string, timeoutMs = 3000): Promise<string | null> => {
    const existing = peerShotsRef.current[key]
    if (existing) return Promise.resolve(existing)
    return new Promise((resolve) => {
      const timer = window.setTimeout(() => {
        delete peerWaitersRef.current[key]
        resolve(null)
      }, timeoutMs)
      peerWaitersRef.current[key] = (url) => {
        window.clearTimeout(timer)
        resolve(url)
      }
    })
  }, [])

  const captureFromRemoteVideoFallback = useCallback((aspect: number): string | null => {
    const stream = remoteStreamRef.current
    if (!stream) return null
    const track = stream.getVideoTracks()[0]
    if (!track) return null
    const temp = document.createElement('video')
    temp.srcObject = stream
    temp.muted = true
    if (temp.videoWidth === 0) return null
    return captureVideoFrame(temp, aspect, 900, true)
  }, [])

  const executeSynchronizedCapture = useCallback(
    async (startAt: number, singleCellIndex: number | null) => {
      const layout = layoutRef.current
      const total = cellCount(layout)
      const currentRole = roleRef.current
      const style = liveStyleRef.current
      const code = roomIdRef.current
      if (!currentRole || !code) return

      setShooting(true)
      const delay = Math.max(0, startAt - (Date.now() + clockOffsetRef.current))
      if (delay > 0) await new Promise((r) => setTimeout(r, delay))

      const targetCells =
        singleCellIndex !== null
          ? [singleCellIndex]
          : Array.from({ length: total }, (_, i) => i)

      // In alternating mode, host shoots even cells and guest shoots odd cells simultaneously in pairs
      const steps: Array<{ cell: number; mine: boolean; peerRole: LiveRole }> =
        style === 'split'
          ? targetCells.map((c) => ({
              cell: c,
              mine: true,
              peerRole: currentRole === 'host' ? 'guest' : 'host',
            }))
          : targetCells.map((c) => {
              const isHostCell = c % 2 === 0
              const mine = (currentRole === 'host' && isHostCell) || (currentRole === 'guest' && !isHostCell)
              return { cell: c, mine, peerRole: currentRole === 'host' ? 'guest' : 'host' }
            })

      const nextShots = { ...shots }

      for (const step of steps) {
        setActiveCell(step.cell)
        for (let n = countdownRef.current; n > 0; n--) {
          setCountVal(n)
          playBeep(n === 1, soundRef.current)
          await new Promise((r) => setTimeout(r, 1000))
        }
        setCountVal(0)
        setFlash(true)
        playShutter(soundRef.current)

        const myVid = localVideoRef.current
        const cellAspect = layout.cells[step.cell]?.aspect ?? 4 / 3
        if (style === 'split') {
          const myShot = myVid ? captureVideoFrame(myVid, cellAspect, 900, true) : ''
          if (myShot) {
            socketRef.current?.emit('live:shot-ready', {
              roomId: code,
              cellIndex: step.cell,
              role: currentRole,
              dataUrl: myShot,
            })
          }
          const peerKey = `${step.cell}:${step.peerRole}`
          const peerShot =
            (await waitForPeerShot(peerKey, 3500)) ||
            captureFromRemoteVideoFallback(cellAspect) ||
            myShot
          if (myShot && peerShot) {
            const left = currentRole === 'host' ? myShot : peerShot
            const right = currentRole === 'host' ? peerShot : myShot
            nextShots[step.cell] = await composeSplitImages(left, right, cellAspect, 1080)
          } else if (myShot) {
            nextShots[step.cell] = myShot
          }
        } else {
          // Alternating mode: whoever owns the cell snaps & broadcasts
          if (step.mine && myVid) {
            const myShot = captureVideoFrame(myVid, cellAspect, 1080, true)
            nextShots[step.cell] = myShot
            socketRef.current?.emit('live:shot-ready', {
              roomId: code,
              cellIndex: step.cell,
              role: currentRole,
              dataUrl: myShot,
            })
          } else {
            const peerKey = `${step.cell}:${step.peerRole}`
            const peerShot = await waitForPeerShot(peerKey, 4000)
            if (peerShot) nextShots[step.cell] = peerShot
          }
        }

        setShots({ ...nextShots })
        await new Promise((r) => setTimeout(r, 240))
        setFlash(false)
        await new Promise((r) => setTimeout(r, 450))
      }

      setShooting(false)
      setActiveCell(null)
    },
    [captureFromRemoteVideoFallback, localVideoRef, shots, waitForPeerShot],
  )

  const execCaptureRef = useRef(executeSynchronizedCapture)
  useEffect(() => {
    execCaptureRef.current = executeSynchronizedCapture
  }, [executeSynchronizedCapture])

  // Setup Socket.io connection
  useEffect(() => {
    const socket = createSocket()
    socketRef.current = socket

    socket.on('connect', () => {
      setSocketConnected(true)
      setRoomError('')
      const t0 = Date.now()
      socket.emit('live:sync-time', (res: { serverTime: number }) => {
        if (res?.serverTime) {
          const rtt = Date.now() - t0
          clockOffsetRef.current = res.serverTime + rtt / 2 - Date.now()
        }
      })
    })

    socket.on('connect_error', () => {
      setSocketConnected(false)
      setRoomError(
        'Không kết nối được máy chủ phòng. Nếu đang chạy máy cá nhân, hãy khởi chạy bằng npm run dev.',
      )
    })

    socket.on('disconnect', () => {
      setSocketConnected(false)
    })

    socket.on('live:peer-joined', async () => {
      setPeerConnected(true)
      const code = roomIdRef.current
      if (!code) return
      const pc = ensurePeerConnection(code)
      const offer = await pc.createOffer()
      await pc.setLocalDescription(offer)
      socket.emit('live:signal', { roomId: code, payload: { type: 'offer', sdp: offer } })
    })

    socket.on('live:signal', async ({ payload }) => {
      const code = roomIdRef.current
      if (!code) return
      const pc = ensurePeerConnection(code)
      if (payload.type === 'offer') {
        await pc.setRemoteDescription(new RTCSessionDescription(payload.sdp))
        const answer = await pc.createAnswer()
        await pc.setLocalDescription(answer)
        socket.emit('live:signal', { roomId: code, payload: { type: 'answer', sdp: answer } })
      } else if (payload.type === 'answer') {
        await pc.setRemoteDescription(new RTCSessionDescription(payload.sdp))
      } else if (payload.type === 'candidate' && payload.candidate) {
        await pc.addIceCandidate(new RTCIceCandidate(payload.candidate)).catch(() => {})
      }
    })

    socket.on('live:settings-updated', (settings: Partial<LiveSettings>) => {
      if (settings.layoutId) setLayout(settings.layoutId)
      if (settings.frameId) setFrameId(settings.frameId)
      if (settings.filterId) setFilter(settings.filterId)
      if (settings.countdown) setCountdown(settings.countdown)
      if (settings.liveStyle) setLiveStyle(settings.liveStyle)
    })

    socket.on('live:capture-triggered', ({ startAt, cellIndex }: { startAt: number; cellIndex: number | null }) => {
      execCaptureRef.current(startAt, cellIndex)
    })

    socket.on(
      'live:peer-shot-ready',
      ({ cellIndex, role: peerRole, dataUrl }: { cellIndex: number; role: string; dataUrl: string }) => {
        const key = `${cellIndex}:${peerRole}`
        peerShotsRef.current[key] = dataUrl
        if (peerWaitersRef.current[key]) {
          peerWaitersRef.current[key](dataUrl)
          delete peerWaitersRef.current[key]
        }
      },
    )

    socket.on('live:peer-retake', ({ cellIndex }: { cellIndex?: number }) => {
      if (typeof cellIndex === 'number') {
        setShots((prev) => {
          const next = { ...prev }
          delete next[cellIndex]
          return next
        })
      } else {
        setShots({})
        setActiveCell(0)
      }
    })

    socket.on('live:peer-left', () => {
      setPeerConnected(false)
      cleanupPeer()
    })

    return () => {
      cleanupPeer()
      socket.disconnect()
    }
  }, [cleanupPeer, ensurePeerConnection, setCountdown, setFilter, setFrameId, setLayout])

  const createRoom = useCallback(
    (style: LiveStyle = 'alternating') => {
      setRoomError('')
      setLiveStyle(style)
      socketRef.current?.emit(
        'live:create',
        { layoutId, frameId, filterId, countdown, liveStyle: style },
        (res: { ok: boolean; roomId: string; role: LiveRole; settings: LiveSettings }) => {
          if (res?.ok) {
            setRoomId(res.roomId)
            setRole(res.role)
            setPeerConnected(false)
            ensurePeerConnection(res.roomId)
          }
        },
      )
    },
    [countdown, ensurePeerConnection, filterId, frameId, layoutId],
  )

  const joinRoom = useCallback(
    (code: string) => {
      setRoomError('')
      socketRef.current?.emit(
        'live:join',
        { roomId: code },
        (res: { ok: boolean; error?: string; roomId?: string; role?: LiveRole; settings?: LiveSettings; hasHost?: boolean }) => {
          if (!res?.ok) {
            setRoomError(res?.error || 'Không vào được phòng.')
            return
          }
          if (res.roomId && res.role) {
            setRoomId(res.roomId)
            setRole(res.role)
            setPeerConnected(Boolean(res.hasHost))
            if (res.settings) {
              setLayout(res.settings.layoutId)
              setFrameId(res.settings.frameId)
              setFilter(res.settings.filterId)
              setCountdown(res.settings.countdown)
              setLiveStyle(res.settings.liveStyle)
            }
            ensurePeerConnection(res.roomId)
          }
        },
      )
    },
    [ensurePeerConnection, setCountdown, setFilter, setFrameId, setLayout],
  )

  const updateRoomSettings = useCallback(
    (patch: Partial<LiveSettings>) => {
      if (patch.layoutId) setLayout(patch.layoutId)
      if (patch.frameId) setFrameId(patch.frameId)
      if (patch.filterId) setFilter(patch.filterId)
      if (patch.countdown) setCountdown(patch.countdown)
      if (patch.liveStyle) setLiveStyle(patch.liveStyle)
      if (roomId) {
        socketRef.current?.emit('live:update-settings', { roomId, settings: patch })
      }
    },
    [roomId, setCountdown, setFilter, setFrameId, setLayout],
  )

  const triggerSyncCapture = useCallback(
    (cellIndex: number | null = null) => {
      if (!roomId || shooting) return
      const startAt = Date.now() + clockOffsetRef.current + 350
      socketRef.current?.emit('live:start-capture', { roomId, startAt, cellIndex })
    },
    [roomId, shooting],
  )

  const retakeCell = useCallback(
    (cellIndex?: number) => {
      if (shooting) return
      if (typeof cellIndex === 'number') {
        setShots((prev) => {
          const next = { ...prev }
          delete next[cellIndex]
          return next
        })
        setActiveCell(cellIndex)
      } else {
        setShots({})
        setActiveCell(0)
      }
      if (roomId) socketRef.current?.emit('live:retake', { roomId, cellIndex })
    },
    [roomId, shooting],
  )

  const finishRoom = useCallback(() => {
    const layout = getLayout(layoutId)
    const total = cellCount(layout)
    const ordered = Array.from({ length: total }, (_, i) => shots[i]).filter(Boolean)
    if (ordered.length === total) {
      onFinishedRef.current(ordered)
    }
  }, [layoutId, shots])

  return {
    socketConnected,
    roomId,
    role,
    liveStyle,
    peerConnected,
    webrtcState,
    remoteStream,
    roomError,
    shots,
    activeCell,
    shooting,
    countVal,
    flash,
    createRoom,
    joinRoom,
    updateRoomSettings,
    triggerSyncCapture,
    retakeCell,
    finishRoom,
  }
}
