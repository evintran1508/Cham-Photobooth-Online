import { buildPoseRounds, type PoseRound } from '../meme-pose/presets'
import { useCallback, useEffect, useRef, useState } from 'react'
import { type Socket } from 'socket.io-client'
import { cellCount, getLayout } from '../../lib/layouts'
import { createSocket } from '../../lib/socket'
import { playBeep, playRoomJoin, playRoomLeave, playShutter, unlockAudio } from '../../lib/sound'
import { useBooth } from '../../store'
import { captureVideoFrame, composeSplitImages } from '../camera/useCamera'

export type LiveStyle = 'split' | 'alternating'
export type LiveRole = 'host' | 'guest'
export type EditorRole = 'host' | 'guest' | 'both'
export type LivePhase = 'calling' | 'editing'

export interface LiveSettings {
  posePlan?: PoseRound[]
  layoutId: string
  frameId: string
  filterId: string
  countdown: number
  liveStyle: LiveStyle
  editorRole: EditorRole
  cellOwners?: LiveRole[]
}

export interface PresenceNotice {
  text: string
  tone: 'success' | 'info' | 'warn'
}

export interface EditorDraft {
  frameId: string
  filterId: string
  caption: string
  order: number[]
  decorSeed?: number
}

export interface FinalExportPayload extends EditorDraft {
  dateText: string
}

function storedRoomToken(code: string, token?: string | null) {
  const key = `cham-live-seat:${code}`
  try {
    if (token === null) sessionStorage.removeItem(key)
    else if (token) sessionStorage.setItem(key, token)
    else return sessionStorage.getItem(key)
  } catch {
    // The active connection can still resume when browser storage is unavailable.
  }
  return null
}

interface UseLiveRoomOptions {
  localStream: MediaStream | null
  localVideoRef: React.RefObject<HTMLVideoElement | null>
  mirrorLocal: boolean
  onFinishedPhotos?: (photos: string[]) => void
}

function hasTurnServer(servers: RTCIceServer[]): boolean {
  return servers.some((entry) => {
    const urls = Array.isArray(entry.urls) ? entry.urls : [entry.urls]
    return urls.some((u) => typeof u === 'string' && /^turns?:/i.test(u))
  })
}

function getDefaultIceServers(): RTCIceServer[] {
  const raw = import.meta.env.VITE_ICE_SERVERS
  if (raw) {
    try {
      const parsed = JSON.parse(raw)
      if (Array.isArray(parsed) && parsed.length > 0) return parsed
    } catch {
      // fall back to default STUN servers
    }
  }
  return [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun2.l.google.com:19302' },
    { urls: 'stun:stun.cloudflare.com:3478' },
  ]
}

let fallbackCanvas: HTMLCanvasElement | null = null

function captureTinyPreview(video: HTMLVideoElement, mirror: boolean): string | null {
  if (!video || video.videoWidth === 0 || video.videoHeight === 0) return null
  const width = 240
  const aspect = video.videoWidth / video.videoHeight
  const height = Math.max(1, Math.round(width / aspect))
  if (!fallbackCanvas) {
    fallbackCanvas = document.createElement('canvas')
  }
  if (fallbackCanvas.width !== width || fallbackCanvas.height !== height) {
    fallbackCanvas.width = width
    fallbackCanvas.height = height
  }
  const ctx = fallbackCanvas.getContext('2d')
  if (!ctx) return null
  ctx.save()
  if (mirror) {
    ctx.translate(width, 0)
    ctx.scale(-1, 1)
  }
  ctx.drawImage(video, 0, 0, width, height)
  ctx.restore()
  return fallbackCanvas.toDataURL('image/jpeg', 0.45)
}

async function applyVideoSenderQuality(pc: RTCPeerConnection) {
  for (const sender of pc.getSenders()) {
    if (sender.track?.kind !== 'video') continue
    try {
      const params = sender.getParameters()
      if (!params.encodings || params.encodings.length === 0) {
        params.encodings = [{}]
      }
      params.encodings[0].maxBitrate = 900_000
      params.encodings[0].maxFramerate = 24
      params.degradationPreference = 'maintain-framerate'
      await sender.setParameters(params)
    } catch {
      try {
        const params = sender.getParameters()
        if (params.encodings?.[0]) {
          params.encodings[0].maxBitrate = 900_000
          await sender.setParameters(params)
        }
      } catch {
        // ignore unsupported sender parameters
      }
    }
  }
}

function buildDefaultCellOwners(total: number): LiveRole[] {
  return Array.from({ length: total }, (_, i) => (i % 2 === 0 ? 'host' : 'guest'))
}

function swapShotRecord(
  prev: Record<number, string>,
  from: number,
  to: number,
): Record<number, string> {
  const next = { ...prev }
  const a = prev[from]
  const b = prev[to]
  if (b !== undefined) next[from] = b
  else delete next[from]
  if (a !== undefined) next[to] = a
  else delete next[to]
  return next
}

export function useLiveRoom({
  localStream,
  localVideoRef,
  mirrorLocal,
  onFinishedPhotos,
}: UseLiveRoomOptions) {
  const {
    layoutId,
    frameId,
    filterId,
    countdown,
    soundEnabled,
    setLayout,
    setFrameId,
    setFilter,
    setCountdown,
  } = useBooth()

  const [socketConnected, setSocketConnected] = useState(false)
  const [roomId, setRoomId] = useState('')
  const [role, setRole] = useState<LiveRole | null>(null)
  const [posePlan, setPosePlan] = useState<PoseRound[]>([])
  const [liveStyle, setLiveStyle] = useState<LiveStyle>('alternating')
  const [editorRole, setEditorRole] = useState<EditorRole>('host')
  const [cellOwners, setCellOwners] = useState<LiveRole[]>(() =>
    buildDefaultCellOwners(cellCount(getLayout(layoutId))),
  )
  const [phase, setPhase] = useState<LivePhase>('calling')

  const [peerConnected, setPeerConnected] = useState(false)
  const [webrtcState, setWebrtcState] = useState<'idle' | 'connecting' | 'connected' | 'failed'>('idle')
  const [hasTurn, setHasTurn] = useState(() => hasTurnServer(getDefaultIceServers()))
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null)
  const [remoteTrackCount, setRemoteTrackCount] = useState(0)
  const [remoteFallbackFrame, setRemoteFallbackFrame] = useState<string | null>(null)
  const [peerMicEnabled, setPeerMicEnabled] = useState(true)
  const [mirrorPeer, setMirrorPeer] = useState(true)
  const [roomError, setRoomError] = useState('')
  const [presenceNotice, setPresenceNotice] = useState<PresenceNotice | null>(null)

  const iceServersRef = useRef<RTCIceServer[]>(getDefaultIceServers())

  useEffect(() => {
    let active = true
    fetch('/api/ice-servers')
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { iceServers?: RTCIceServer[]; hasTurn?: boolean } | null) => {
        if (!active || !data || !Array.isArray(data.iceServers) || data.iceServers.length === 0) return
        iceServersRef.current = data.iceServers
        setHasTurn(Boolean(data.hasTurn) || hasTurnServer(data.iceServers))
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [])

  const [shots, setShots] = useState<Record<number, string>>({})
  const [activeCell, setActiveCell] = useState<number | null>(0)
  const [shooting, setShooting] = useState(false)
  const [countVal, setCountVal] = useState(0)
  const [flash, setFlash] = useState(false)

  const [editorDraft, setEditorDraft] = useState<EditorDraft | null>(null)
  const [finalExport, setFinalExport] = useState<FinalExportPayload | null>(null)

  const socketRef = useRef<Socket | null>(null)
  const pcRef = useRef<RTCPeerConnection | null>(null)
  const inboundStreamRef = useRef<MediaStream | null>(null)
  const pendingCandidatesRef = useRef<RTCIceCandidateInit[]>([])
  const makingOfferRef = useRef(false)
  const ignoreOfferRef = useRef(false)
  const disconnectTimerRef = useRef<number | null>(null)

  const localStreamRef = useRef<MediaStream | null>(localStream)
  const remoteStreamRef = useRef<MediaStream | null>(null)
  const remoteFallbackFrameRef = useRef<string | null>(null)
  const mirrorLocalRef = useRef(mirrorLocal)
  const mirrorPeerRef = useRef(mirrorPeer)
  const clockOffsetRef = useRef(0)
  const peerShotsRef = useRef<Record<string, string>>({})
  const peerWaitersRef = useRef<Record<string, (dataUrl: string) => void>>({})
  const noticeTimerRef = useRef<number | null>(null)

  const roleRef = useRef(role)
  const roomIdRef = useRef(roomId)
  const resumeTokenRef = useRef<string | null>(null)
  const liveStyleRef = useRef(liveStyle)
  const editorRoleRef = useRef(editorRole)
  const cellOwnersRef = useRef(cellOwners)
  const soundRef = useRef(soundEnabled)
  const layoutRef = useRef(getLayout(layoutId))
  const countdownRef = useRef(countdown)
  const shotsRef = useRef(shots)
  const onFinishedRef = useRef(onFinishedPhotos)

  useEffect(() => {
    localStreamRef.current = localStream
    remoteStreamRef.current = remoteStream
    remoteFallbackFrameRef.current = remoteFallbackFrame
    mirrorLocalRef.current = mirrorLocal
    mirrorPeerRef.current = mirrorPeer
    roleRef.current = role
    roomIdRef.current = roomId
    liveStyleRef.current = liveStyle
    editorRoleRef.current = editorRole
    cellOwnersRef.current = cellOwners
    soundRef.current = soundEnabled
    layoutRef.current = getLayout(layoutId)
    countdownRef.current = countdown
    shotsRef.current = shots
    onFinishedRef.current = onFinishedPhotos
  }, [
    countdown,
    editorRole,
    cellOwners,
    layoutId,
    liveStyle,
    localStream,
    onFinishedPhotos,
    remoteFallbackFrame,
    mirrorLocal,
    mirrorPeer,
    remoteStream,
    role,
    roomId,
    shots,
    soundEnabled,
  ])

  const pushNotice = useCallback((text: string, tone: PresenceNotice['tone'] = 'info') => {
    setPresenceNotice({ text, tone })
    if (noticeTimerRef.current) window.clearTimeout(noticeTimerRef.current)
    noticeTimerRef.current = window.setTimeout(() => {
      setPresenceNotice(null)
    }, 5000)
  }, [])

  const flushPendingCandidates = useCallback(async (pc: RTCPeerConnection) => {
    if (!pc.remoteDescription || pendingCandidatesRef.current.length === 0) return
    const queued = [...pendingCandidatesRef.current]
    pendingCandidatesRef.current = []
    for (const candidate of queued) {
      await pc.addIceCandidate(new RTCIceCandidate(candidate)).catch(() => {})
    }
  }, [])

  const cleanupPeer = useCallback(() => {
    if (disconnectTimerRef.current) {
      window.clearTimeout(disconnectTimerRef.current)
      disconnectTimerRef.current = null
    }
    pcRef.current?.close()
    pcRef.current = null
    inboundStreamRef.current = null
    remoteStreamRef.current = null
    pendingCandidatesRef.current = []
    makingOfferRef.current = false
    ignoreOfferRef.current = false
    setRemoteStream(null)
    setRemoteTrackCount(0)
    setRemoteFallbackFrame(null)
    setWebrtcState('idle')
  }, [])

  const ensurePeerConnection = useCallback((code: string) => {
    if (pcRef.current) return pcRef.current
    const pc = new RTCPeerConnection({
      iceServers: iceServersRef.current,
      iceCandidatePoolSize: 4,
    })
    setWebrtcState('connecting')

    const inbound = new MediaStream()
    inboundStreamRef.current = inbound

    pc.ontrack = (ev) => {
      const target = inboundStreamRef.current || inbound
      const incomingTracks = ev.streams[0]?.getTracks() ?? [ev.track]
      let changed = false
      incomingTracks.forEach((t) => {
        t.enabled = true
        if (!target.getTracks().some((existing) => existing.id === t.id)) {
          target.addTrack(t)
          changed = true
        }
      })
      if (remoteStreamRef.current !== target) {
        remoteStreamRef.current = target
        setRemoteStream(target)
      }
      if (changed || remoteStreamRef.current !== target) {
        setRemoteTrackCount(target.getTracks().length)
      }
    }

    pc.onnegotiationneeded = async () => {
      if (roleRef.current !== 'host' && !pc.remoteDescription) return
      if (makingOfferRef.current || pc.signalingState !== 'stable') return
      try {
        makingOfferRef.current = true
        const offer = await pc.createOffer()
        if (pc.signalingState !== 'stable') return
        await pc.setLocalDescription(offer)
        socketRef.current?.emit('live:signal', {
          roomId: code,
          payload: {
            type: 'offer',
            sdp: pc.localDescription?.toJSON?.() ?? pc.localDescription,
          },
        })
      } catch {
        // ignore negotiation errors
      } finally {
        makingOfferRef.current = false
      }
    }

    pc.onicecandidate = (ev) => {
      if (ev.candidate) {
        socketRef.current?.emit('live:signal', {
          roomId: code,
          payload: {
            type: 'candidate',
            candidate: ev.candidate.toJSON?.() ?? ev.candidate,
          },
        })
      }
    }

    const syncConnectionState = () => {
      const ic = pc.iceConnectionState
      const cs = pc.connectionState
      if (ic === 'connected' || ic === 'completed' || cs === 'connected') {
        if (disconnectTimerRef.current) {
          window.clearTimeout(disconnectTimerRef.current)
          disconnectTimerRef.current = null
        }
        setWebrtcState('connected')
        setRemoteFallbackFrame(null)
      } else if (ic === 'failed' || cs === 'failed' || cs === 'closed') {
        if (disconnectTimerRef.current) {
          window.clearTimeout(disconnectTimerRef.current)
          disconnectTimerRef.current = null
        }
        setWebrtcState('failed')
        if (roleRef.current === 'host' && cs !== 'closed' && typeof pc.restartIce === 'function') {
          pc.restartIce()
        }
      } else if (ic === 'disconnected') {
        setWebrtcState('connecting')
        if (!disconnectTimerRef.current) {
          disconnectTimerRef.current = window.setTimeout(() => {
            disconnectTimerRef.current = null
            if (pcRef.current === pc && pc.iceConnectionState === 'disconnected') {
              setWebrtcState('failed')
              if (roleRef.current === 'host' && typeof pc.restartIce === 'function') {
                pc.restartIce()
              }
            }
          }, 4000)
        }
      } else if (ic === 'checking') {
        setWebrtcState('connecting')
      }
    }

    pc.oniceconnectionstatechange = syncConnectionState
    pc.onconnectionstatechange = syncConnectionState

    const stream = localStreamRef.current
    if (stream && stream.getTracks().length > 0) {
      stream.getTracks().forEach((track) => pc.addTrack(track, stream))
      applyVideoSenderQuality(pc)
    } else {
      pc.addTransceiver('video', { direction: 'recvonly' })
      pc.addTransceiver('audio', { direction: 'recvonly' })
    }

    pcRef.current = pc
    return pc
  }, [])

  // Attach/replace local tracks seamlessly without duplicate offer creation
  useEffect(() => {
    const pc = pcRef.current
    if (!pc || !localStream || !peerConnected || !roomId) return
    const transceivers = pc.getTransceivers()

    localStream.getTracks().forEach((track) => {
      const match = transceivers.find(
        (t) => t.sender.track?.kind === track.kind || t.receiver.track?.kind === track.kind,
      )
      if (match) {
        match.sender.replaceTrack(track).catch(() => {})
        if (match.direction === 'recvonly' || match.direction === 'inactive') {
          match.direction = 'sendrecv'
        }
      } else {
        pc.addTrack(track, localStream)
      }
    })
    applyVideoSenderQuality(pc)
  }, [localStream, peerConnected, roomId])

  // Socket.IO low-overhead preview fallback only when direct WebRTC cannot establish
  useEffect(() => {
    if (!peerConnected || !roomId || webrtcState === 'connected') return
    let intervalId: number | null = null
    const graceMs = webrtcState === 'failed' ? 2500 : 8000
    const graceId = window.setTimeout(() => {
      intervalId = window.setInterval(() => {
        const vid = localVideoRef.current
        if (!vid) return
        const frame = captureTinyPreview(vid, mirrorLocalRef.current)
        if (frame) {
          socketRef.current?.emit('live:preview-frame', { roomId, frame })
        }
      }, 450)
    }, graceMs)

    return () => {
      window.clearTimeout(graceId)
      if (intervalId !== null) window.clearInterval(intervalId)
    }
  }, [localVideoRef, peerConnected, roomId, webrtcState])

  const waitForPeerShot = useCallback((key: string, timeoutMs = 5000): Promise<string | null> => {
    const existing = peerShotsRef.current[key]
    if (existing) {
      delete peerShotsRef.current[key]
      return Promise.resolve(existing)
    }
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
    if (stream && stream.getVideoTracks().length > 0) {
      const temp = document.createElement('video')
      temp.srcObject = stream
      temp.muted = true
      if (temp.videoWidth > 0) {
        return captureVideoFrame(temp, aspect, 900, mirrorPeerRef.current)
      }
    }
    return remoteFallbackFrameRef.current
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

      const allIndices = Array.from({ length: total }, (_, i) => i)
      const remainingEmpty = allIndices.filter((i) => !shotsRef.current[i])
      const targetCells =
        singleCellIndex !== null
          ? [singleCellIndex]
          : remainingEmpty.length > 0
            ? remainingEmpty
            : allIndices

      const steps: Array<{ cell: number; mine: boolean; peerRole: LiveRole }> =
        style === 'split'
          ? targetCells.map((c) => ({
              cell: c,
              mine: true,
              peerRole: currentRole === 'host' ? 'guest' : 'host',
            }))
          : targetCells.map((c) => {
              const owner = cellOwnersRef.current[c] ?? (c % 2 === 0 ? 'host' : 'guest')
              const mine = owner === currentRole
              return { cell: c, mine, peerRole: currentRole === 'host' ? 'guest' : 'host' }
            })

      const nextShots = { ...shotsRef.current }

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
          const myShot = myVid ? captureVideoFrame(myVid, cellAspect, 900, mirrorLocalRef.current) : ''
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
            (await waitForPeerShot(peerKey, 5000)) ||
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
          if (step.mine && myVid) {
            const myShot = captureVideoFrame(myVid, cellAspect, 1080, mirrorLocalRef.current)
            nextShots[step.cell] = myShot
            socketRef.current?.emit('live:shot-ready', {
              roomId: code,
              cellIndex: step.cell,
              role: currentRole,
              dataUrl: myShot,
            })
          } else {
            const peerKey = `${step.cell}:${step.peerRole}`
            const peerShot =
              (await waitForPeerShot(peerKey, 5000)) || captureFromRemoteVideoFallback(cellAspect)
            if (peerShot) nextShots[step.cell] = peerShot
          }
        }

        shotsRef.current = { ...nextShots }
        setShots({ ...nextShots })
        await new Promise((r) => setTimeout(r, 240))
        setFlash(false)
        await new Promise((r) => setTimeout(r, 380))
      }

      const nextPending = allIndices.find((i) => !nextShots[i]) ?? null
      setShooting(false)
      setActiveCell(nextPending)
    },
    [captureFromRemoteVideoFallback, localVideoRef, waitForPeerShot],
  )

  const execCaptureRef = useRef(executeSynchronizedCapture)
  useEffect(() => {
    execCaptureRef.current = executeSynchronizedCapture
  }, [executeSynchronizedCapture])

  const joinRoom = useCallback(
    (input: string) => {
      const code = input.trim().toUpperCase()
      const continuing = roomIdRef.current === code
      const resumeToken = continuing ? resumeTokenRef.current : storedRoomToken(code)
      unlockAudio()
      setRoomError('')
      socketRef.current?.emit(
        'live:join',
        { roomId: code, resumeToken },
        (res: {
          ok: boolean
          error?: string
          roomId?: string
          role?: LiveRole
          settings?: LiveSettings
          resumeToken?: string
          hasPeer?: boolean
        }) => {
          if (!res?.ok) {
            storedRoomToken(code, null)
            if (continuing && roomIdRef.current === code) {
              cleanupPeer()
              roomIdRef.current = ''
              roleRef.current = null
              resumeTokenRef.current = null
              setRoomId('')
              setRole(null)
              setPeerConnected(false)
            }
            setRoomError(res?.error || 'Không vào được phòng.')
            return
          }
          if (res.roomId && res.role) {
            if (continuing && roomIdRef.current !== code) return
            resumeTokenRef.current = res.resumeToken ?? null
            storedRoomToken(code, res.resumeToken)
            roomIdRef.current = res.roomId
            roleRef.current = res.role
            setRoomId(res.roomId)
            setRole(res.role)
            setPeerConnected(Boolean(res.hasPeer))
            if (!continuing) {
              setPhase('calling')
              shotsRef.current = {}
              setShots({})
              setActiveCell(0)
            }
            if (resumeToken) pushNotice('Đã kết nối lại phòng Live.', 'success')
            playRoomJoin(soundRef.current)
            if (res.settings) {
              setPosePlan(res.settings.posePlan ?? buildPoseRounds(cellCount(getLayout(res.settings.layoutId))))
              setLayout(res.settings.layoutId)
              setFrameId(res.settings.frameId)
              setFilter(res.settings.filterId)
              setCountdown(res.settings.countdown)
              setLiveStyle(res.settings.liveStyle)
              setEditorRole(res.settings.editorRole || 'host')
              const nextOwners = Array.isArray(res.settings.cellOwners)
                ? res.settings.cellOwners
                : buildDefaultCellOwners(cellCount(getLayout(res.settings.layoutId)))
              cellOwnersRef.current = nextOwners
              setCellOwners(nextOwners)
            }
            if (res.hasPeer) {
              ensurePeerConnection(res.roomId)
            }
          }
        },
      )
    },
    [cleanupPeer, ensurePeerConnection, pushNotice, setCountdown, setFilter, setFrameId, setLayout],
  )

  // Setup Socket.io connection
  useEffect(() => {
    const socket = createSocket()
    socketRef.current = socket

    socket.on('connect', () => {
      setSocketConnected(true)
      setRoomError('')
      if (roomIdRef.current) joinRoom(roomIdRef.current)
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

    socket.on('disconnect', (reason) => {
      setSocketConnected(false)
      setPeerConnected(false)
      cleanupPeer()
      if (reason === 'io server disconnect' && roomIdRef.current) {
        storedRoomToken(roomIdRef.current, null)
        resumeTokenRef.current = null
        roomIdRef.current = ''
        roleRef.current = null
        setRoomId('')
        setRole(null)
        setRoomError('Phiên Live này đang mở ở tab khác.')
      }
    })

    socket.on('live:peer-joined', () => {
      setPeerConnected(true)
      setPeerMicEnabled(true)
      setMirrorPeer(true)
      playRoomJoin(soundRef.current)
      pushNotice('Bạn của bạn vừa vào phòng! Có thể trò chuyện và bắt đầu chụp.', 'success')
      const code = roomIdRef.current
      if (!code) return
      cleanupPeer()
      ensurePeerConnection(code)
    })

    socket.on('live:signal', async ({ roomId: msgRoomId, payload }) => {
      const code = roomIdRef.current || msgRoomId
      if (!code || !payload) return

      if (payload.type === 'reset-peer') {
        cleanupPeer()
        ensurePeerConnection(code)
        return
      }

      const pc = ensurePeerConnection(code)

      try {
        if (payload.type === 'offer' || payload.type === 'answer') {
          const polite = roleRef.current === 'guest'
          const offerCollision =
            payload.type === 'offer' && (makingOfferRef.current || pc.signalingState !== 'stable')
          ignoreOfferRef.current = !polite && offerCollision
          if (ignoreOfferRef.current) return

          await pc.setRemoteDescription(new RTCSessionDescription(payload.sdp))
          await flushPendingCandidates(pc)

          if (payload.type === 'offer') {
            const answer = await pc.createAnswer()
            await pc.setLocalDescription(answer)
            socket.emit('live:signal', {
              roomId: code,
              payload: {
                type: 'answer',
                sdp: pc.localDescription?.toJSON?.() ?? pc.localDescription,
              },
            })
          }
        } else if (payload.type === 'candidate' && payload.candidate) {
          if (ignoreOfferRef.current) return
          if (!pc.remoteDescription) {
            pendingCandidatesRef.current.push(payload.candidate)
          } else {
            await pc.addIceCandidate(new RTCIceCandidate(payload.candidate)).catch(() => {})
          }
        }
      } catch {
        // ignore transient WebRTC negotiation mismatch
      }
    })

    socket.on('live:peer-preview-frame', ({ frame }: { frame: string }) => {
      if (frame) setRemoteFallbackFrame(frame)
    })

    socket.on('live:settings-updated', (settings: Partial<LiveSettings>) => {
      if (settings.posePlan) setPosePlan(settings.posePlan)
      if (settings.layoutId && settings.layoutId !== layoutRef.current.id) {
        setLayout(settings.layoutId)
        shotsRef.current = {}
        setShots({})
        setActiveCell(0)
      }
      if (settings.frameId) setFrameId(settings.frameId)
      if (settings.filterId) setFilter(settings.filterId)
      if (settings.countdown !== undefined) setCountdown(settings.countdown)
      if (settings.liveStyle) setLiveStyle(settings.liveStyle)
      if (settings.editorRole && settings.editorRole !== editorRoleRef.current) {
        setEditorRole(settings.editorRole)
        const label =
          settings.editorRole === 'host'
            ? 'Chủ phòng'
            : settings.editorRole === 'guest'
              ? 'Bạn mời'
              : 'Cả hai người'
        pushNotice(`Quyền chỉnh sửa & xuất ảnh: ${label}.`, 'info')
      }
    })

    socket.on(
      'live:capture-triggered',
      ({ startAt, cellIndex }: { startAt: number; cellIndex: number | null }) => {
        execCaptureRef.current(startAt, cellIndex)
      },
    )

    socket.on(
      'live:peer-shot-ready',
      ({ cellIndex, role: peerRole, dataUrl }: { cellIndex: number; role: string; dataUrl: string }) => {
        const key = `${cellIndex}:${peerRole}`
        if (peerWaitersRef.current[key]) {
          peerWaitersRef.current[key](dataUrl)
          delete peerWaitersRef.current[key]
        } else {
          peerShotsRef.current[key] = dataUrl
        }
      },
    )

    socket.on('live:peer-retake', ({ cellIndex }: { cellIndex?: number }) => {
      if (typeof cellIndex === 'number') {
        const next = { ...shotsRef.current }
        delete next[cellIndex]
        shotsRef.current = next
        setShots(next)
        setActiveCell(cellIndex)
      } else {
        shotsRef.current = {}
        setShots({})
        setActiveCell(0)
      }
    })

    socket.on('live:peer-media-state', ({ micEnabled, mirrorVideo }: { micEnabled: boolean; mirrorVideo?: boolean }) => {
      setPeerMicEnabled(Boolean(micEnabled))
      setMirrorPeer(mirrorVideo !== false)
    })

    socket.on('live:editor-started', ({ editorRole: assigned }: { editorRole?: EditorRole }) => {
      if (assigned) setEditorRole(assigned)
      setPhase('editing')
    })

    socket.on('live:editor-synced', (draft: EditorDraft) => {
      setEditorDraft(draft)
    })

    socket.on('live:editor-completed', (payload: FinalExportPayload) => {
      setFinalExport(payload)
    })

    socket.on('live:returned-to-booth', () => {
      setFinalExport(null)
      setPhase('calling')
    })

    socket.on(
      'live:cells-swapped',
      ({ from, to, cellOwners: incomingOwners }: { from: number; to: number; cellOwners?: LiveRole[] }) => {
        const nextOwners = Array.isArray(incomingOwners)
          ? incomingOwners
          : (() => {
              const copy = [...cellOwnersRef.current]
              if (copy[from] && copy[to]) {
                ;[copy[from], copy[to]] = [copy[to], copy[from]]
              }
              return copy
            })()
        cellOwnersRef.current = nextOwners
        setCellOwners(nextOwners)
        const swappedShots = swapShotRecord(shotsRef.current, from, to)
        shotsRef.current = swappedShots
        setShots(swappedShots)
        pushNotice(`Đã đổi vị trí lượt chụp giữa ô #${from + 1} và ô #${to + 1}.`, 'info')
      },
    )

    socket.on('live:peer-left', ({ temporary }: { temporary?: boolean }) => {
      setPeerConnected(false)
      cleanupPeer()
      if (!temporary) playRoomLeave(soundRef.current)
      pushNotice(temporary ? 'Bạn của bạn tạm mất kết nối.' : 'Bạn của bạn vừa rời phòng.', 'warn')
    })

    return () => {
      if (noticeTimerRef.current) window.clearTimeout(noticeTimerRef.current)
      cleanupPeer()
      socket.disconnect()
    }
  }, [
    cleanupPeer,
    ensurePeerConnection,
    flushPendingCandidates,
    joinRoom,
    pushNotice,
    setCountdown,
    setFilter,
    setFrameId,
    setLayout,
  ])

  const createRoom = useCallback(
    (style: LiveStyle = 'alternating', initialEditorRole: EditorRole = 'host') => {
      unlockAudio()
      setRoomError('')
      setLiveStyle(style)
      setEditorRole(initialEditorRole)
      const defaultOwners = buildDefaultCellOwners(cellCount(getLayout(layoutId)))
      const rounds = buildPoseRounds(defaultOwners.length, style === 'alternating' ? defaultOwners.flatMap((owner, i) => owner === 'host' ? [i] : []) : undefined)
      cellOwnersRef.current = defaultOwners
      setCellOwners(defaultOwners)
      socketRef.current?.emit(
        'live:create',
        {
          layoutId,
          frameId,
          filterId,
          countdown,
          liveStyle: style,
          editorRole: initialEditorRole,
          cellOwners: defaultOwners,
          posePlan: rounds,
        },
        (res: { ok: boolean; roomId: string; role: LiveRole; resumeToken: string; settings: LiveSettings }) => {
          if (res?.ok) {
            resumeTokenRef.current = res.resumeToken
            storedRoomToken(res.roomId, res.resumeToken)
            roomIdRef.current = res.roomId
            roleRef.current = res.role
            setRoomId(res.roomId)
            setRole(res.role)
            setPosePlan(rounds)
            setPeerConnected(false)
            setPhase('calling')
            shotsRef.current = {}
            setShots({})
            setActiveCell(0)
          }
        },
      )
    },
    [countdown, filterId, frameId, layoutId],
  )

  const leaveRoom = useCallback(() => {
    playRoomLeave(soundRef.current)
    storedRoomToken(roomIdRef.current, null)
    resumeTokenRef.current = null
    socketRef.current?.emit('live:leave')
    cleanupPeer()
    roomIdRef.current = ''
    roleRef.current = null
    shotsRef.current = {}
    peerShotsRef.current = {}
    peerWaitersRef.current = {}
    setRoomId('')
    setRole(null)
    setPeerConnected(false)
    setPeerMicEnabled(true)
    setMirrorPeer(true)
    setPhase('calling')
    setShots({})
    setActiveCell(0)
    setShooting(false)
    setCountVal(0)
    setFlash(false)
    setEditorDraft(null)
    setFinalExport(null)
    setPresenceNotice(null)
    setRoomError('')
  }, [cleanupPeer])

  const reconnectPeer = useCallback(() => {
    const code = roomIdRef.current
    if (!code) return
    socketRef.current?.emit('live:signal', {
      roomId: code,
      payload: { type: 'reset-peer' },
    })
    cleanupPeer()
    ensurePeerConnection(code)
  }, [cleanupPeer, ensurePeerConnection])

  const updateRoomSettings = useCallback(
    (patch: Partial<LiveSettings>) => {
      if (patch.posePlan) setPosePlan(patch.posePlan)
      if (patch.layoutId && patch.layoutId !== layoutRef.current.id) {
        setLayout(patch.layoutId)
        shotsRef.current = {}
        setShots({})
        setActiveCell(0)
      }
      if (patch.frameId) setFrameId(patch.frameId)
      if (patch.filterId) setFilter(patch.filterId)
      if (patch.countdown !== undefined) setCountdown(patch.countdown)
      if (patch.liveStyle) setLiveStyle(patch.liveStyle)
      if (patch.editorRole) setEditorRole(patch.editorRole)
      if (roomId) {
        socketRef.current?.emit('live:update-settings', { roomId, settings: patch })
      }
    },
    [roomId, setCountdown, setFilter, setFrameId, setLayout],
  )

  const sendMediaState = useCallback(
    (micEnabled: boolean, mirrorVideo: boolean) => {
      if (!roomId) return
      socketRef.current?.emit('live:media-state', { roomId, micEnabled, camEnabled: true, mirrorVideo })
    },
    [roomId],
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
        const next = { ...shotsRef.current }
        delete next[cellIndex]
        shotsRef.current = next
        setShots(next)
        setActiveCell(cellIndex)
      } else {
        shotsRef.current = {}
        setShots({})
        setActiveCell(0)
      }
      if (roomId) socketRef.current?.emit('live:retake', { roomId, cellIndex })
    },
    [roomId, shooting],
  )

  const swapCells = useCallback(
    (from: number, to: number) => {
      if (shooting || from === to) return
      const total = cellCount(layoutRef.current)
      if (from < 0 || from >= total || to < 0 || to >= total) return
      const base =
        cellOwnersRef.current.length === total
          ? [...cellOwnersRef.current]
          : buildDefaultCellOwners(total)
      ;[base[from], base[to]] = [base[to], base[from]]
      cellOwnersRef.current = base
      setCellOwners(base)

      const swappedShots = swapShotRecord(shotsRef.current, from, to)
      shotsRef.current = swappedShots
      setShots(swappedShots)

      if (roomIdRef.current) {
        socketRef.current?.emit('live:swap-cells', {
          roomId: roomIdRef.current,
          from,
          to,
          cellOwners: base,
        })
      }
    },
    [shooting],
  )

  const startEditing = useCallback(() => {
    if (!roomId) return
    if (editorRoleRef.current === 'both') {
      setPhase('editing')
      return
    }
    socketRef.current?.emit('live:editor-start', { roomId })
  }, [roomId])

  const syncEditorDraft = useCallback(
    (draft: EditorDraft) => {
      if (!roomId || editorRoleRef.current === 'both') return
      socketRef.current?.emit('live:editor-sync', { roomId, ...draft })
    },
    [roomId],
  )

  const completeLiveEdit = useCallback(
    (payload: FinalExportPayload) => {
      if (!roomId || editorRoleRef.current === 'both') {
        setFinalExport(payload)
        return
      }
      socketRef.current?.emit('live:editor-complete', { roomId, ...payload })
    },
    [roomId],
  )

  const clearFinalExport = useCallback(() => {
    setFinalExport(null)
  }, [])

  const returnToBooth = useCallback(() => {
    setFinalExport(null)
    setPhase('calling')
    if (roomId && editorRoleRef.current !== 'both') {
      socketRef.current?.emit('live:return-to-booth', { roomId })
    }
  }, [roomId])

  const finishRoom = useCallback(() => {
    const layout = getLayout(layoutId)
    const total = cellCount(layout)
    const ordered = Array.from({ length: total }, (_, i) => shots[i]).filter(Boolean)
    if (ordered.length === total) {
      onFinishedRef.current?.(ordered)
    }
  }, [layoutId, shots])

  return {
    socketConnected,
    roomId,
    role,
    liveStyle,
    editorRole,
    cellOwners,
    phase,
    peerConnected,
    webrtcState,
    hasTurn,
    remoteStream,
    remoteTrackCount,
    remoteFallbackFrame,
    peerMicEnabled,
    mirrorPeer,
    roomError,
    presenceNotice,
    shots,
    activeCell,
    shooting,
    countVal,
    flash,
    editorDraft,
    finalExport,
    createRoom,
    joinRoom,
    leaveRoom,
    reconnectPeer,
    posePlan,
    updateRoomSettings,
    sendMediaState,
    triggerSyncCapture,
    retakeCell,
    swapCells,
    startEditing,
    syncEditorDraft,
    completeLiveEdit,
    clearFinalExport,
    returnToBooth,
    finishRoom,
  }
}
