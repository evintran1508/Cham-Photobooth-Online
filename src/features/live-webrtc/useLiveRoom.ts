import { buildPoseRounds, type PoseRound } from '../meme-pose/presets'
import { useCallback, useEffect, useRef, useState } from 'react'
import { type Socket } from 'socket.io-client'
import { toast } from 'sonner'
import { cellCount, getLayout } from '../../lib/layouts'
import { createSocket } from '../../lib/socket'
import { playRoomJoin, playRoomLeave, unlockAudio } from '../../lib/sound'
import type { DoodleStroke } from '../../lib/doodle'
import { useBooth } from '../../store'
import { decodeCaptureJPEG, useLiveCapture, type CaptureUpdate } from './useLiveCapture'
import { createIceConfigLoader, hasTurnServer, parseDefaultIceServers } from './iceConfig'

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

export interface EditorDraft {
  frameId: string
  filterId: string
  filterIntensity?: number
  caption: string
  photoTitle?: string
  order: number[]
  decorSeed?: number
  strokes?: DoodleStroke[]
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

export function useLiveRoom({
  localStream,
  localVideoRef,
  mirrorLocal,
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
  const iceLoaderRef = useRef(
    createIceConfigLoader({
      fallbackServers: parseDefaultIceServers(import.meta.env.VITE_ICE_SERVERS),
    }),
  )
  const [hasTurn, setHasTurn] = useState(() => hasTurnServer(parseDefaultIceServers(import.meta.env.VITE_ICE_SERVERS)))
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null)
  const [remoteTrackCount, setRemoteTrackCount] = useState(0)
  const [remoteFallbackFrame, setRemoteFallbackFrame] = useState<string | null>(null)
  const [peerMicEnabled, setPeerMicEnabled] = useState(true)
  const [mirrorPeer, setMirrorPeer] = useState(true)
  const [roomError, setRoomError] = useState('')
  const [pendingSwap, setPendingSwap] = useState<{ revision: number; roomId: string; from: number; to: number; owners: LiveRole[] } | null>(null)

  const mountedRef = useRef(true)

  const ensureIceConfig = useCallback(async (force = false) => {
    const cfg = await iceLoaderRef.current.load(force)
    if (mountedRef.current) setHasTurn(cfg.hasTurn)
    return cfg
  }, [])

  useEffect(() => {
    mountedRef.current = true
    void ensureIceConfig(false)
    return () => {
      mountedRef.current = false
    }
  }, [ensureIceConfig])

  const [editorDraft, setEditorDraft] = useState<EditorDraft | null>(null)
  const [finalExport, setFinalExport] = useState<FinalExportPayload | null>(null)

  const socketRef = useRef<Socket | null>(null)
  const pcRef = useRef<RTCPeerConnection | null>(null)
  const inboundStreamRef = useRef<MediaStream | null>(null)
  const pendingCandidatesRef = useRef<RTCIceCandidateInit[]>([])
  const makingOfferRef = useRef(false)
  const ignoreOfferRef = useRef(false)
  const disconnectTimerRef = useRef<number | null>(null)
  const peerQueueRef = useRef<Promise<void>>(Promise.resolve())
  const lastIceRestartReqRef = useRef(0)
  const fallbackSendingRef = useRef(false)

  const enqueuePeerTask = useCallback((task: () => Promise<void> | void) => {
    peerQueueRef.current = peerQueueRef.current.then(() => task()).catch(() => {})
  }, [])

  const localStreamRef = useRef<MediaStream | null>(localStream)
  const remoteStreamRef = useRef<MediaStream | null>(null)
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null)
  const remoteFallbackFrameRef = useRef<{ frame: string; receivedAt: number } | null>(null)
  const mirrorLocalRef = useRef(mirrorLocal)
  const mirrorPeerRef = useRef(mirrorPeer)
  const clockOffsetRef = useRef(0)

  const roleRef = useRef(role)
  const roomIdRef = useRef(roomId)
  const resumeTokenRef = useRef<string | null>(null)
  const peerMediaSession = useRef<string | undefined>(undefined)
  const joinAttempt = useRef(0)
  const retryTimer = useRef<number>(0)
  const presenceTimer = useRef(0)
  const cancelJoin = useCallback(() => {
    joinAttempt.current++
    window.clearTimeout(retryTimer.current)
  }, [])
  const editorRoleRef = useRef(editorRole)
  const liveStyleRef = useRef(liveStyle)
  const cellOwnersRef = useRef(cellOwners)
  const soundRef = useRef(soundEnabled)
  const layoutRef = useRef(getLayout(layoutId))

  const {
    reset: resetCapture, applyUpdate: applyCapture, receive: receiveCapture, receiveOwn, sync: syncCapture, shots, motionClips, shooting,
    busy: captureBusy, status: captureStatus, preview: capturePreview, showFrame,
    revision: captureRevision, activeCell, flashCell, countVal,
    cancelCapture, retakeCell, triggerCapture: triggerSyncCapture,
  } = useLiveCapture({
    socket: socketRef, room: roomIdRef, role: roleRef, clockOffset: clockOffsetRef,
    localVideo: localVideoRef, remoteVideo: remoteVideoRef, fallback: remoteFallbackFrameRef,
    mirrorLocal: mirrorLocalRef, mirrorPeer: mirrorPeerRef, sound: soundRef, layout: getLayout(layoutId),
  })
  const showPreviewRef = useRef(showFrame)
  useEffect(() => { showPreviewRef.current = showFrame }, [showFrame])

  useEffect(() => {
    localStreamRef.current = localStream
    remoteStreamRef.current = remoteStream
    mirrorLocalRef.current = mirrorLocal
    mirrorPeerRef.current = mirrorPeer
    roleRef.current = role
    roomIdRef.current = roomId
    editorRoleRef.current = editorRole
    liveStyleRef.current = liveStyle
    cellOwnersRef.current = cellOwners
    soundRef.current = soundEnabled
    layoutRef.current = getLayout(layoutId)
  }, [
    editorRole,
    liveStyle,
    cellOwners,
    layoutId,
    localStream,
    mirrorLocal,
    mirrorPeer,
    remoteStream,
    role,
    roomId,
    soundEnabled,
  ])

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
    remoteFallbackFrameRef.current = null
    setRemoteFallbackFrame(null)
    setWebrtcState('idle')
  }, [])

  const ensurePeerConnection = useCallback((code: string) => {
    if (pcRef.current) return pcRef.current
    const pc = new RTCPeerConnection({
      iceServers: iceLoaderRef.current.getCurrent().iceServers,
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
      if (pcRef.current !== pc) return
      if (roleRef.current !== 'host' && !pc.remoteDescription) return
      if (makingOfferRef.current || pc.signalingState !== 'stable') return
      try {
        makingOfferRef.current = true
        const offer = await pc.createOffer()
        if (pcRef.current !== pc || pc.signalingState !== 'stable') return
        await pc.setLocalDescription(offer)
        if (pcRef.current !== pc) return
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
        if (pcRef.current === pc) {
          makingOfferRef.current = false
        }
      }
    }

    pc.onicecandidate = (ev) => {
      if (ev.candidate && pcRef.current === pc && socketRef.current?.connected) {
        socketRef.current?.emit('live:signal', {
          roomId: code,
          payload: {
            type: 'candidate',
            candidate: ev.candidate.toJSON?.() ?? ev.candidate,
          },
        })
      }
    }

    const triggerIceRecovery = () => {
      const now = Date.now()
      if (now - lastIceRestartReqRef.current < 8000) return
      lastIceRestartReqRef.current = now
      if (roleRef.current === 'host' && typeof pc.restartIce === 'function') {
        pc.restartIce()
      } else if (roleRef.current === 'guest' && socketRef.current?.connected) {
        socketRef.current.emit('live:signal', {
          roomId: code,
          payload: { type: 'ice-restart-request' },
        })
      }
    }

    const syncConnectionState = () => {
      if (pcRef.current !== pc) return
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
        if (cs !== 'closed') {
          triggerIceRecovery()
        }
      } else if (ic === 'disconnected') {
        setWebrtcState('connecting')
        if (!disconnectTimerRef.current) {
          disconnectTimerRef.current = window.setTimeout(() => {
            disconnectTimerRef.current = null
            if (pcRef.current === pc && pc.iceConnectionState === 'disconnected') {
              setWebrtcState('failed')
              triggerIceRecovery()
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
    if (!peerConnected || !roomId || webrtcState === 'connected') {
      fallbackSendingRef.current = false
      return
    }
    let intervalId: number | null = null
    const graceMs = fallbackSendingRef.current ? 0 : webrtcState === 'failed' ? 2000 : 8000
    const graceId = window.setTimeout(() => {
      fallbackSendingRef.current = true
      intervalId = window.setInterval(() => {
        const vid = localVideoRef.current
        const socket = socketRef.current
        if (!vid || !socket?.connected) return
        const frame = captureTinyPreview(vid, mirrorLocalRef.current)
        if (frame) {
          socket.volatile.emit('live:preview-frame', { roomId, frame })
        }
      }, 450)
    }, graceMs)

    return () => {
      window.clearTimeout(graceId)
      if (intervalId !== null) window.clearInterval(intervalId)
    }
  }, [localVideoRef, peerConnected, roomId, webrtcState])

  const joinRoom = useCallback(
    (input: string) => {
      const socket = socketRef.current
      if (!socket?.connected) return
      cancelJoin()
      const attempt = joinAttempt.current
      const code = input.trim().toUpperCase()
      const continuing = roomIdRef.current === code
      const resumeToken = continuing ? resumeTokenRef.current : storedRoomToken(code)
      unlockAudio()
      setRoomError('')
      let backoff = 500
      const sendJoin = () => socket.timeout(6000).emit(
        'live:join',
        { roomId: code, resumeToken },
        (timeout: Error | null, res?: {
          ok: boolean
          retryable?: boolean
          error?: string
          roomId?: string
          role?: LiveRole
          settings?: LiveSettings
          resumeToken?: string
          hasPeer?: boolean
          peerMediaSession?: string
          capture?: CaptureUpdate
        }) => {
          if (joinAttempt.current !== attempt || !socket.connected) return
          if (timeout || res?.retryable) {
            retryTimer.current = window.setTimeout(sendJoin, backoff)
            backoff = Math.min(backoff * 2, 4000)
            return
          }
          setSocketConnected(true)
          window.clearTimeout(presenceTimer.current)
          if (!res?.ok) {
            storedRoomToken(code, null)
            if (continuing && roomIdRef.current === code) {
              cleanupPeer()
              peerMediaSession.current = undefined
              roomIdRef.current = ''
              roleRef.current = null
              resetCapture()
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
            }
            if (res.capture) applyCapture(res.capture, true)
            syncCapture()
            if (!continuing) playRoomJoin(soundRef.current)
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
              const joinedCode = res.roomId
              const changedPeer = Boolean(peerMediaSession.current && peerMediaSession.current !== res.peerMediaSession)
              peerMediaSession.current = res.peerMediaSession
              enqueuePeerTask(async () => {
                if (!mountedRef.current || roomIdRef.current !== joinedCode) return
                if (changedPeer) cleanupPeer()
                await ensureIceConfig(false)
                if (!mountedRef.current || roomIdRef.current !== joinedCode) return
                ensurePeerConnection(joinedCode)
              })
            }
          }
        },
      )
      sendJoin()
    },
    [applyCapture, cancelJoin, cleanupPeer, enqueuePeerTask, ensureIceConfig, ensurePeerConnection, resetCapture, setCountdown, setFilter, setFrameId, setLayout, syncCapture],
  )

  // Setup Socket.io connection
  useEffect(() => {
    const socket = createSocket()
    socketRef.current = socket
    let connectRetry = 0
    let connectDelay = 1000

    socket.on('connect', () => {
      window.clearTimeout(connectRetry)
      connectDelay = 1000
      setSocketConnected(!roomIdRef.current)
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

    socket.on('connect_error', (err: Error) => {
      setSocketConnected(false)
      // A temporary failure in the server's room-store middleware stops Socket.IO's automatic retries.
      if (!socket.active) {
        window.clearTimeout(connectRetry)
        connectRetry = window.setTimeout(() => socket.connect(), connectDelay)
        connectDelay = Math.min(connectDelay * 2, 8000)
      }
      if (roomIdRef.current) return
      const serverMessage = err?.message || ''
      if (/(Redis|Máy chủ phòng Live)/i.test(serverMessage)) {
        setRoomError(serverMessage)
        return
      }
      setRoomError(
        'Không kết nối được máy chủ phòng. Nếu đang chạy máy cá nhân, hãy khởi chạy bằng npm run dev.',
      )
    })

    socket.on('disconnect', (reason) => {
      window.clearTimeout(presenceTimer.current)
      cancelJoin()
      setSocketConnected(false)
      if (reason === 'io server disconnect' && roomIdRef.current) {
        cleanupPeer()
        setPeerConnected(false)
        peerMediaSession.current = undefined
        storedRoomToken(roomIdRef.current, null)
        resumeTokenRef.current = null
        roomIdRef.current = ''
        roleRef.current = null
        resetCapture()
        setRoomId('')
        setRole(null)
        setRoomError('Phiên Live này đang mở ở tab khác.')
      }
    })

    socket.on('live:peer-joined', ({ mediaSession }: { mediaSession?: string }) => {
      window.clearTimeout(presenceTimer.current)
      setPeerConnected(true)
      const samePeer = Boolean(mediaSession && mediaSession === peerMediaSession.current)
      peerMediaSession.current = mediaSession
      const code = roomIdRef.current
      if (!code) return
      if (samePeer && pcRef.current?.connectionState === 'connected') return
      if (!samePeer) {
        setPeerMicEnabled(true)
        setMirrorPeer(true)
        playRoomJoin(soundRef.current)
        toast.success('Bạn của bạn vừa vào phòng.', { id: 'live-presence' })
      }
      enqueuePeerTask(async () => {
        if (!mountedRef.current || roomIdRef.current !== code) return
        if (samePeer && pcRef.current?.connectionState === 'connected') return
        cleanupPeer()
        await ensureIceConfig(false)
        if (!mountedRef.current || roomIdRef.current !== code) return
        if (samePeer) socket.emit('live:signal', { roomId: code, payload: { type: 'reset-peer' } })
        ensurePeerConnection(code)
      })
    })

    socket.on('live:signal', ({ roomId: msgRoomId, payload }) => {
      const code = roomIdRef.current || msgRoomId
      if (!code || code !== msgRoomId || !payload) return

      enqueuePeerTask(async () => {
        if (!mountedRef.current || roomIdRef.current !== code) return

        if (payload.type === 'reset-peer') {
          cleanupPeer()
          await ensureIceConfig(!iceLoaderRef.current.getCurrent().hasTurn)
          if (!mountedRef.current || roomIdRef.current !== code) return
          ensurePeerConnection(code)
          return
        }

        if (payload.type === 'ice-restart-request') {
          if (
            roleRef.current === 'host' &&
            pcRef.current &&
            pcRef.current.signalingState !== 'closed' &&
            typeof pcRef.current.restartIce === 'function'
          ) {
            pcRef.current.restartIce()
          }
          return
        }

        await ensureIceConfig(false)
        if (!mountedRef.current || roomIdRef.current !== code) return
        const pc = ensurePeerConnection(code)

        try {
          if (payload.type === 'offer' || payload.type === 'answer') {
            if (payload.type === 'answer' && pc.signalingState !== 'have-local-offer') return
            const polite = roleRef.current === 'guest'
            const offerCollision =
              payload.type === 'offer' && (makingOfferRef.current || pc.signalingState !== 'stable')
            ignoreOfferRef.current = !polite && offerCollision
            if (ignoreOfferRef.current) return

            await pc.setRemoteDescription(new RTCSessionDescription(payload.sdp))
            if (pcRef.current !== pc) return
            await flushPendingCandidates(pc)
            if (pcRef.current !== pc) return

            if (payload.type === 'offer') {
              const answer = await pc.createAnswer()
              if (pcRef.current !== pc) return
              await pc.setLocalDescription(answer)
              if (pcRef.current !== pc) return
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
    })

    socket.on('live:peer-preview-frame', ({ frame }: { frame: string }) => {
      if (!frame) return
      remoteFallbackFrameRef.current = { frame, receivedAt: Date.now() }
      setRemoteFallbackFrame(frame)
    })

    socket.on('live:settings-updated', (settings: Partial<LiveSettings>) => {
      const layoutChanged = Boolean(settings.layoutId && settings.layoutId !== layoutRef.current.id)
      if (layoutChanged && settings.layoutId) {
        const nextLayout = getLayout(settings.layoutId)
        const nextTotal = cellCount(nextLayout)
        layoutRef.current = nextLayout
        setLayout(nextLayout.id)
        setPendingSwap(null)
        setEditorDraft(null)
        setFinalExport(null)
        const nextOwners =
          Array.isArray(settings.cellOwners) && settings.cellOwners.length === nextTotal
            ? settings.cellOwners
            : buildDefaultCellOwners(nextTotal)
        cellOwnersRef.current = nextOwners
        setCellOwners(nextOwners)
        const nextPose =
          settings.posePlan ??
          buildPoseRounds(
            nextTotal,
            liveStyleRef.current === 'alternating'
              ? nextOwners.flatMap((owner, i) => (owner === 'host' ? [i] : []))
              : undefined,
          )
        setPosePlan(nextPose)
        toast.info(`Khung ảnh đã đổi sang ${nextLayout.label} (${nextLayout.tag}).`, { id: 'live-layout' })
      } else {
        if (settings.posePlan) setPosePlan(settings.posePlan)
        if (Array.isArray(settings.cellOwners)) {
          cellOwnersRef.current = settings.cellOwners
          setCellOwners(settings.cellOwners)
        }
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
        toast.info(`Quyền chỉnh sửa & xuất ảnh: ${label}.`, { id: 'live-editor-role' })
      }
    })

    socket.on('live:capture-state', receiveCapture)
    socket.on('live:capture-jpeg', packet => receiveCapture(decodeCaptureJPEG(packet)))
    socket.on('live:capture-own', receiveOwn)
    socket.on('live:shot-preview', (packet) => showPreviewRef.current(packet))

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
      },
    )

    socket.on('live:peer-left', ({ temporary }: { temporary?: boolean }) => {
      window.clearTimeout(presenceTimer.current)
      if (temporary) {
        presenceTimer.current = window.setTimeout(() => {
          setPeerConnected(false)
        }, 2500)
        return
      }
      peerMediaSession.current = undefined
      setPeerConnected(false)
      cleanupPeer()
      playRoomLeave(soundRef.current)
      toast.warning('Bạn của bạn vừa rời phòng.', { id: 'live-presence' })
    })

    return () => {
      window.clearTimeout(connectRetry)
      window.clearTimeout(presenceTimer.current)
      cancelJoin()
      socket.removeAllListeners()
      cleanupPeer()
      socket.disconnect()
    }
  }, [
    cancelJoin,
    cleanupPeer,
    enqueuePeerTask,
    ensureIceConfig,
    ensurePeerConnection,
    flushPendingCandidates,
    joinRoom,
    receiveCapture,
    receiveOwn,
    resetCapture,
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
        (res: { ok: boolean; roomId: string; role: LiveRole; resumeToken: string; capture: CaptureUpdate }) => {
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
            applyCapture(res.capture, true)
          }
        },
      )
    },
    [applyCapture, countdown, filterId, frameId, layoutId],
  )

  const leaveRoom = useCallback(() => {
    cancelJoin()
    setSocketConnected(Boolean(socketRef.current?.connected))
    window.clearTimeout(presenceTimer.current)
    peerMediaSession.current = undefined
    playRoomLeave(soundRef.current)
    storedRoomToken(roomIdRef.current, null)
    resumeTokenRef.current = null
    socketRef.current?.emit('live:leave')
    cleanupPeer()
    roomIdRef.current = ''
    roleRef.current = null
    resetCapture()
    setRoomId('')
    setRole(null)
    setPeerConnected(false)
    setPeerMicEnabled(true)
    setMirrorPeer(true)
    setPhase('calling')
    setEditorDraft(null)
    setFinalExport(null)
    setPendingSwap(null)
    toast.dismiss('live-presence')
    toast.dismiss('live-editor-role')
    toast.dismiss('live-layout')
    setRoomError('')
  }, [cancelJoin, cleanupPeer, resetCapture])

  const reconnectPeer = useCallback(() => {
    const code = roomIdRef.current
    if (!code) return
    enqueuePeerTask(async () => {
      if (!mountedRef.current || roomIdRef.current !== code) return
      cleanupPeer()
      await ensureIceConfig(true)
      if (!mountedRef.current || roomIdRef.current !== code) return
      socketRef.current?.emit('live:signal', {
        roomId: code,
        payload: { type: 'reset-peer' },
      })
      ensurePeerConnection(code)
    })
  }, [cleanupPeer, enqueuePeerTask, ensureIceConfig, ensurePeerConnection])

  const updateRoomSettings = useCallback(
    (patch: Partial<LiveSettings>) => {
      if (patch.posePlan) setPosePlan(patch.posePlan)
      if (patch.layoutId && patch.layoutId !== layoutRef.current.id) {
        setLayout(patch.layoutId)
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

  const changeLayout = useCallback(
    (nextLayoutId: string) => {
      const socket = socketRef.current
      const code = roomIdRef.current
      if (shooting || captureBusy || !socket?.connected || !code) return
      const nextLayout = getLayout(nextLayoutId)
      if (nextLayout.id === layoutRef.current.id) return
      const nextTotal = cellCount(nextLayout)
      const nextOwners = buildDefaultCellOwners(nextTotal)
      const nextPosePlan = buildPoseRounds(
        nextTotal,
        liveStyleRef.current === 'alternating'
          ? nextOwners.flatMap((owner, i) => (owner === 'host' ? [i] : []))
          : undefined,
      )
      layoutRef.current = nextLayout
      setLayout(nextLayout.id)
      cellOwnersRef.current = nextOwners
      setCellOwners(nextOwners)
      setPosePlan(nextPosePlan)
      setPendingSwap(null)
      setEditorDraft(null)
      setFinalExport(null)
      socket.timeout(3000).emit(
        'live:update-settings',
        {
          roomId: code,
          settings: {
            layoutId: nextLayout.id,
            cellOwners: nextOwners,
            posePlan: nextPosePlan,
          },
        },
        (err: Error | null, res?: { ok: boolean }) => {
          if (roomIdRef.current === code && (err || !res?.ok)) {
            toast.error('Chưa đổi được khung ảnh. Hãy thử lại.', { id: 'live-layout' })
            syncCapture()
          }
        },
      )
    },
    [captureBusy, setLayout, shooting, syncCapture],
  )

  const sendMediaState = useCallback(
    (micEnabled: boolean, mirrorVideo: boolean) => {
      if (!roomId) return
      socketRef.current?.emit('live:media-state', { roomId, micEnabled, camEnabled: true, mirrorVideo })
    },
    [roomId],
  )

  const swapCells = useCallback(
    (from: number, to: number) => {
      const socket = socketRef.current
      const code = roomIdRef.current
      if (shooting || captureBusy || pendingSwap || !socket?.connected || !code || from === to) return
      const total = cellCount(layoutRef.current)
      if (from < 0 || from >= total || to < 0 || to >= total) return
      const base =
        cellOwnersRef.current.length === total
          ? [...cellOwnersRef.current]
          : buildDefaultCellOwners(total)
      ;[base[from], base[to]] = [base[to], base[from]]
      const swap = { roomId: code, from, to, revision: captureRevision, owners: base }
      setPendingSwap(swap)
      socket.timeout(3000).emit('live:swap-cells', { roomId: code, from, to, revision: captureRevision, cellOwners: base },
        (error: Error | null, result?: { ok: boolean }) => {
          setPendingSwap(current => current === swap ? null : current)
          if (roomIdRef.current === code && (error || !result?.ok)) {
            toast.error('Chưa đổi được vị trí. Hãy thử lại.', { id: 'live-swap-error' })
            syncCapture()
          }
        })
    },
    [captureBusy, captureRevision, pendingSwap, shooting, syncCapture],
  )

  const startEditing = useCallback(() => {
    if (!roomId) return
    if (socketRef.current?.connected) {
      socketRef.current.emit('live:editor-start', { roomId })
    } else {
      setPhase('editing')
    }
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
    if (roomId && socketRef.current?.connected) {
      socketRef.current.emit('live:return-to-booth', { roomId })
    }
  }, [roomId])

  const optimisticSwap = pendingSwap?.roomId === roomId && pendingSwap.revision === captureRevision ? pendingSwap : null
  const visibleShots = optimisticSwap
    ? { ...shots, [optimisticSwap.from]: shots[optimisticSwap.to], [optimisticSwap.to]: shots[optimisticSwap.from] }
    : shots

  return {
    socketConnected,
    roomId,
    role,
    liveStyle,
    editorRole,
    cellOwners: optimisticSwap?.owners ?? cellOwners,
    phase,
    peerConnected,
    webrtcState,
    hasTurn,
    remoteStream,
    remoteTrackCount,
    remoteFallbackFrame,
    remoteVideoRef,
    peerMicEnabled,
    mirrorPeer,
    roomError,
    shots: visibleShots,
    motionClips,
    activeCell,
    shooting,
    captureBusy: captureBusy || Boolean(optimisticSwap),
    capturePreview,
    captureStatus,
    countVal,
    flashCell,
    editorDraft,
    finalExport,
    createRoom,
    joinRoom,
    leaveRoom,
    reconnectPeer,
    posePlan,
    updateRoomSettings,
    changeLayout,
    sendMediaState,
    triggerSyncCapture,
    cancelCapture,
    retakeCell,
    swapCells,
    startEditing,
    syncEditorDraft,
    completeLiveEdit,
    clearFinalExport,
    returnToBooth,
  }
}
