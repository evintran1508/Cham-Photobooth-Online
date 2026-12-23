import { CountdownPicker } from '../components/CountdownPicker'
import {
  ArrowLeft,
  LayoutGrid,
  LogOut,
  Mic,
  MicOff,
  RefreshCw,
  Users,
  Video,
  Volume2,
  VolumeX,
} from 'lucide-react'
import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { toast } from 'sonner'
import { AutoSaveToggle } from '../components/AutoSaveToggle'
import { CopyTextButton } from '../components/CopyTextButton'
import { InviteQrButton } from '../components/InviteDialog'
import { useCamera, type FacingMode } from '../features/camera/useCamera'
import { LiveCallStage } from '../features/live-webrtc/LiveCallStage'
import { LiveEditorStage } from '../features/live-webrtc/LiveEditorStage'
import { useLiveRoom, type EditorRole } from '../features/live-webrtc/useLiveRoom'
import { CaptureRoomHeader } from '../features/camera/CaptureRoomHeader'
import { CaptureSettingsDialog } from '../features/camera/CaptureSettingsDialog'
import { PoseGuide } from '../features/meme-pose/PoseGuide'
import { cellCount, getLayout, LAYOUTS } from '../lib/layouts'
import { unlockAudio } from '../lib/sound'
import { useIsMobile } from '../lib/useIsMobile'
import { useBooth } from '../store'

const EDITOR_ROLE_OPTIONS: Array<{ id: EditorRole; label: string }> = [
  { id: 'host', label: 'Chủ phòng' },
  { id: 'guest', label: 'Bạn mời' },
  { id: 'both', label: 'Cả hai' },
]

export default function LiveBooth() {
  const { roomId: paramRoomId } = useParams()
  const nav = useNavigate()
  const {
    layoutId,
    countdown,
    soundEnabled,
    setSoundEnabled,
  } = useBooth()

  const [facing, setFacing] = useState<FacingMode>('user')
  const {
    stream: localStream,
    error: camErr,
    audioWarning,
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
  } = useCamera(facing, { audio: true, idealWidth: 960, idealHeight: 720, idealFps: 24 })
  const localVideoRef = useRef<HTMLVideoElement | null>(null)
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null)

  const [joinCode, setJoinCode] = useState(paramRoomId || '')
  const [lobbyEditorRole, setLobbyEditorRole] = useState<EditorRole>('host')
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [layoutDialogOpen, setLayoutDialogOpen] = useState(false)
  const [pendingLayoutId, setPendingLayoutId] = useState<string | null>(null)
  const [remoteVolume, setRemoteVolume] = useState(1)
  const [speakerBlocked, setSpeakerBlocked] = useState(false)
  const isMobile = useIsMobile()
  const attemptedRoomRef = useRef<string | undefined>(undefined)

  const activeDeviceLabel = devices.find((d) => d.deviceId === activeDeviceId)?.label ?? ''
  const mirrorLocal = facing === 'user' && !/\b(back|rear|environment)\b/i.test(activeDeviceLabel)
  const switchCamera = () => {
    if (!isMobile && devices.length > 1) {
      const idx = devices.findIndex((d) => d.deviceId === activeDeviceId)
      const next = devices[(idx + 1) % devices.length]
      if (next) selectDevice(next.deviceId)
      return
    }
    setFacing((f) => (f === 'user' ? 'environment' : 'user'))
  }

  const live = useLiveRoom({
    localStream,
    localVideoRef,
    mirrorLocal,
  })
  const { peerConnected, sendMediaState } = live
  const compactCapture = isMobile && live.phase === 'calling' && Boolean(live.roomId)
  const usingFallback = peerConnected && live.webrtcState !== 'connected' && Boolean(live.remoteFallbackFrame)
  const { roomError, captureStatus } = live
  const joiningFromLink = Boolean(paramRoomId && !live.roomId && !roomError)

  useEffect(() => {
    if (joiningFromLink) toast.loading('Đang kết nối với phòng Live…', { id: 'live-joining' })
    return () => { toast.dismiss('live-joining') }
  }, [joiningFromLink])

  useEffect(() => {
    if (camErr) {
      toast.error(camErr, {
        id: 'live-camera',
        action: { label: 'Thử lại', onClick: retryCamera },
      })
    } else if (audioWarning) toast.warning(audioWarning, { id: 'live-camera' })
    else toast.dismiss('live-camera')
    return () => { toast.dismiss('live-camera') }
  }, [audioWarning, camErr, retryCamera])

  useEffect(() => {
    if (roomError) toast.error(roomError, { id: 'live-room-error' })
    return () => { toast.dismiss('live-room-error') }
  }, [roomError])

  useEffect(() => {
    if (usingFallback) toast.warning('Đang dùng ảnh dự phòng. Mở cài đặt để kết nối lại.', { id: 'live-fallback' })
    return () => { toast.dismiss('live-fallback') }
  }, [usingFallback])

  useEffect(() => {
    if (captureStatus) toast.error(captureStatus, { id: 'live-capture' })
    return () => { toast.dismiss('live-capture') }
  }, [captureStatus])

  useEffect(() => {
    if (peerConnected) sendMediaState(micEnabled && micVolume > 0, mirrorLocal)
  }, [micEnabled, micVolume, mirrorLocal, peerConnected, sendMediaState])

  // Keep a single persistent <audio> element mounted across mobile PiP flips and phase changes
  useEffect(() => {
    const el = remoteAudioRef.current
    if (!el) return
    const stream = live.remoteStream
    if (!stream) {
      el.srcObject = null
      return
    }
    el.volume = Math.max(0, Math.min(1, remoteVolume))
    el.muted = remoteVolume <= 0
    if (el.srcObject !== stream) {
      el.srcObject = stream
    }
    if (stream.getAudioTracks().length > 0 && remoteVolume > 0) {
      el.play()
        .then(() => setSpeakerBlocked(false))
        .catch(() => setSpeakerBlocked(true))
    }
  }, [live.remoteStream, live.remoteTrackCount, remoteVolume])

  const unlockSpeakerAudio = useCallback(() => {
    const el = remoteAudioRef.current
    if (!el || !live.remoteStream) return
    el.volume = Math.max(0, Math.min(1, remoteVolume))
    el.muted = remoteVolume <= 0
    if (remoteVolume > 0) {
      el.play()
        .then(() => setSpeakerBlocked(false))
        .catch(() => {})
    }
  }, [live.remoteStream, remoteVolume])

  useEffect(() => {
    if (live.roomId) {
      attemptedRoomRef.current = live.roomId
      if (paramRoomId !== live.roomId) nav(`/live/${live.roomId}`, { replace: true })
      return
    }
    if (!live.socketConnected) attemptedRoomRef.current = undefined
    if (
      paramRoomId &&
      live.socketConnected &&
      attemptedRoomRef.current !== paramRoomId
    ) {
      attemptedRoomRef.current = paramRoomId
      live.joinRoom(paramRoomId)
    }
  }, [live, nav, paramRoomId])

  const layout = getLayout(layoutId)
  const total = cellCount(layout)
  const allIndices = Array.from({ length: total }, (_, i) => i)
  const takenCount = allIndices.filter((i) => Boolean(live.shots[i])).length
  const showLayoutDialog = layoutDialogOpen && live.phase === 'calling' && !live.shooting
  const pendingLayout = pendingLayoutId ? LAYOUTS.find((l) => l.id === pendingLayoutId) ?? null : null

  const canArrangeTurns = live.editorRole === 'both' || live.editorRole === live.role


  const inviteUrl = live.roomId ? `${location.origin}/live/${live.roomId}` : ''

  const handleToggleMic = () => {
    unlockSpeakerAudio()
    toggleMic()
  }

  const handleMicVolumeChange = (vol: number) => {
    setMicVolume(vol)
  }

  const handleLeaveRoom = () => {
    live.leaveRoom()
    setJoinCode('')
    setSettingsOpen(false)
    setLayoutDialogOpen(false)
    setPendingLayoutId(null)
    setSpeakerBlocked(false)
    nav('/live', { replace: true })
  }

  if (joiningFromLink) return null

  // Lobby View
  if (!live.roomId) {
    return (
      <section className="mx-auto max-w-3xl space-y-6 pb-10">
        <div className="space-y-5">
          {camErr && (
            <div className="silver-panel flex flex-wrap items-center justify-between gap-3 rounded-2xl p-4 text-sm font-semibold text-[#A62C1E]">
              <span className="min-w-0 flex-1">{camErr}</span>
              <button
                type="button"
                onClick={retryCamera}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[#FFC83D] px-4 py-2 text-xs font-bold text-[#3B2218] transition hover:bg-[#FFB703]"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Thử lại
              </button>
            </div>
          )}
          <div>
            <button
              type="button"
              onClick={() => nav('/setup')}
              aria-label="Đổi khung ảnh"
              title="Đổi khung ảnh"
              className="silver-panel inline-flex h-9 w-9 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-full text-xs font-bold transition hover:brightness-105 sm:h-auto sm:w-auto sm:px-4 sm:py-2"
            >
              <ArrowLeft className="h-3.5 w-3.5 shrink-0 text-[#3B2218]" />
              <span className="hidden sm:inline">Đổi khung ảnh</span>
            </button>
          </div>

          <div className="space-y-2">
            <h1 className="font-display text-2xl leading-tight font-extrabold tracking-tight text-[#F1E6D6] sm:text-4xl">
              Gọi video & chụp chung trực tuyến
            </h1>
            <p className="text-sm text-[#D8C4AE]">
              Thấy nhau và nói chuyện trực tiếp như gọi video, chụp từng ô in ngay vào khung chung.
            </p>
          </div>
        </div>

        <div className="grid gap-5 md:grid-cols-2">
          <div className="silver-panel flex flex-col justify-between space-y-5 rounded-2xl p-6">
            <div className="space-y-4">
              <div className="flex items-center gap-2 text-base font-bold text-[#2B1810]">
                <Video className="h-4.5 w-4.5 text-[#3B2218]" />
                Tạo phòng mới
              </div>

              <div className="space-y-2">
                <p className="text-xs font-semibold text-[#63483B]">
                  Người chỉnh sửa & xuất ảnh cuối cùng
                </p>
                <div className="grid grid-cols-3 rounded-full bg-[#DFD0BC] p-1">
                  {EDITOR_ROLE_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setLobbyEditorRole(opt.id)}
                      className={`rounded-full py-1.5 text-xs font-bold transition ${
                        lobbyEditorRole === opt.id
                          ? 'bg-[#FAF5ED] text-[#2B1810] shadow-xs'
                          : 'text-[#4A3327] hover:text-[#2B1810]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
                <p className="text-[11px] leading-relaxed text-[#63483B]">
                  {lobbyEditorRole === 'host'
                    ? 'Chỉ chủ phòng được đổi lượt chụp, trang trí và xuất ảnh cho cả hai.'
                    : lobbyEditorRole === 'guest'
                      ? 'Bạn mời sẽ đổi lượt chụp, trang trí và xuất ảnh cho cả hai.'
                      : 'Cả hai người có thể tự đổi lượt, trang trí và xuất bản riêng.'}
                </p>
              </div>
            </div>

            <button
              type="button"
              disabled={!live.socketConnected}
              onClick={() => {
                unlockAudio()
                live.createRoom('alternating', lobbyEditorRole)
              }}
              className="w-full rounded-full bg-[#FFC83D] py-3 text-sm font-bold text-[#3B2218] shadow-xs transition hover:bg-[#FFB703] hover:shadow-[0_6px_16px_-4px_rgba(245,180,17,0.5)] active:bg-[#E5A300] disabled:cursor-not-allowed disabled:bg-[#DFD0BC] disabled:text-[#63483B] disabled:shadow-none"
            >
              {live.socketConnected ? 'Tạo phòng chụp ngay' : 'Đang kết nối phòng...'}
            </button>
          </div>

          <div className="silver-panel flex flex-col justify-between space-y-5 rounded-2xl p-6">
            <div className="space-y-3">
              <div className="flex items-center gap-2 text-base font-bold text-[#2B1810]">
                <Users className="h-4.5 w-4.5 text-[#63483B]" />
                Tham gia bằng mã phòng
              </div>
              <p className="text-xs leading-relaxed text-[#63483B]">
                Nhập mã phòng từ bạn bè để vào gọi video và chụp chung.
              </p>
              <input
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                placeholder="VD: A7K9P2"
                maxLength={8}
                className="w-full rounded-xl bg-[#FAF5ED] px-4 py-3 text-center font-mono text-lg font-bold tracking-widest text-[#2B1810] uppercase ring-1 ring-[#3B2218]/15 placeholder:text-[#63483B]/75"
              />
            </div>

            <button
              type="button"
              disabled={!live.socketConnected || joinCode.trim().length < 4}
              onClick={() => {
                unlockAudio()
                live.joinRoom(joinCode.trim())
              }}
              className="w-full rounded-full bg-[#FFC83D] py-3 text-sm font-bold text-[#3B2218] shadow-xs transition hover:bg-[#FFB703] hover:shadow-[0_6px_16px_-4px_rgba(245,180,17,0.5)] active:bg-[#E5A300] disabled:cursor-not-allowed disabled:bg-[#DFD0BC] disabled:text-[#63483B] disabled:shadow-none"
            >
              Vào phòng
            </button>
          </div>
        </div>
      </section>
    )
  }

  const orderedPhotos = allIndices.map((i) => live.shots[i]).filter(Boolean)

  const roomCode = (
    <div className="flex w-full flex-wrap items-center gap-1.5 p-1 pl-3 text-white [&>[role=status]]:order-last [&>[role=status]]:basis-full">
      <div className="min-w-0 flex-1">
        <span className="block text-[10px] font-semibold text-white/75">Mã phòng</span>
        <span className={`select-all whitespace-nowrap font-mono text-2xl leading-none font-extrabold tracking-[0.12em] ${compactCapture ? 'sm:text-xl' : ''}`}>
          {live.roomId}
        </span>
      </div>
      <CopyTextButton
        key={live.roomId}
        value={live.roomId}
        subject="mã phòng"
        className="grid size-11 shrink-0 place-items-center rounded-lg bg-[#FFC83D] text-[#3B2218] transition hover:bg-[#FFB703]"
      />
      <InviteQrButton
        key={inviteUrl}
        url={inviteUrl}
        mode="live"
        preview
        className="grid size-11 shrink-0 place-items-center rounded-lg text-white hover:bg-white/15"
      />
    </div>
  )

  const roomSettings = (
    <>
      {live.phase === 'calling' && (
        <div className="flex items-center justify-between gap-2 rounded-xl bg-[#FAF5ED] px-3.5 py-2.5 ring-1 ring-[#3B2218]/12">
          <div className="min-w-0">
            <span className="block text-[11px] font-semibold text-[#63483B]">Khung chụp hiện tại</span>
            <span className="block truncate text-xs font-bold text-[#2B1810]">
              {layout.label} · {layout.tag}
            </span>
          </div>
          <button
            type="button"
            disabled={live.shooting || live.captureBusy || !live.socketConnected}
            onClick={() => {
              setSettingsOpen(false)
              setPendingLayoutId(null)
              setLayoutDialogOpen(true)
            }}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[#FFC83D] px-3.5 py-2 text-xs font-bold text-[#3B2218] transition hover:bg-[#FFB703] disabled:opacity-45"
          >
            <LayoutGrid className="size-3.5" /> Đổi khung
          </button>
        </div>
      )}

      {/* Editor Role Setting */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold text-[#2B1810]">
            Người chỉnh sửa & đổi lượt chụp
          </span>
          {live.role !== 'host' && (
            <span className="text-[11px] font-semibold text-[#63483B]">
              Do chủ phòng chọn
            </span>
          )}
        </div>
        {live.role === 'host' ? (
          <div className="grid grid-cols-3 rounded-full bg-[#DFD0BC] p-1">
            {EDITOR_ROLE_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => live.updateRoomSettings({ editorRole: opt.id })}
                className={`rounded-full py-1.5 text-xs font-bold transition ${
                  live.editorRole === opt.id
                    ? 'bg-[#FAF5ED] text-[#2B1810] shadow-xs'
                    : 'text-[#4A3327] hover:text-[#2B1810]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        ) : (
          <div className="rounded-xl bg-[#FAF5ED] px-3.5 py-2 text-xs font-bold text-[#2B1810] ring-1 ring-[#3B2218]/12">
            {EDITOR_ROLE_OPTIONS.find((o) => o.id === live.editorRole)?.label || 'Chủ phòng'}
          </div>
        )}
      </div>

      {devices.length > 1 && (
        <div className="space-y-2 border-t border-[#3B2218]/12 pt-4">
          <label htmlFor="live-camera-select" className="block text-xs font-bold text-[#2B1810]">
            Chọn camera
          </label>
          <select
            id="live-camera-select"
            value={activeDeviceId}
            disabled={live.shooting}
            onChange={(e) => selectDevice(e.target.value)}
            className="w-full rounded-xl bg-[#FAF5ED] px-3 py-2.5 text-xs font-semibold text-[#2B1810] ring-1 ring-[#3B2218]/15"
          >
            {devices.map((d, i) => (
              <option key={d.deviceId || i} value={d.deviceId}>
                {d.label || `Camera ${i + 1}`}
              </option>
            ))}
          </select>
        </div>
      )}

      {/* Countdown Timer */}
      <div className="space-y-2 border-t border-[#3B2218]/12 pt-4">
        <span className="block text-xs font-bold text-[#2B1810]">Đếm ngược mỗi tấm</span>
        <CountdownPicker value={countdown} onChange={(seconds) => live.updateRoomSettings({ countdown: seconds })} disabled={live.shooting} />
      </div>

      <AutoSaveToggle />

      {/* Microphone Volume */}
      <div className="space-y-2 border-t border-[#3B2218]/12 pt-4">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold text-[#2B1810]">Âm lượng micro của bạn</span>
          {!compactCapture && <button
            type="button"
            disabled={!hasAudio}
            onClick={handleToggleMic}
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold ring-1 ring-[#3B2218]/12 disabled:opacity-45 ${
              micEnabled && micVolume > 0
                ? 'bg-[#FAF5ED] text-[#2B1810]'
                : 'bg-[#3B2218] text-[#F1E6D6]'
            }`}
          >
            {micEnabled && micVolume > 0 ? (
              <Mic className="h-3 w-3 text-[#3B2218]" />
            ) : (
              <MicOff className="h-3 w-3" />
            )}
            {!hasAudio
              ? 'Không có mic'
              : micEnabled && micVolume > 0
                ? `${Math.round(micVolume * 100)}%`
                : 'Đã tắt'}
          </button>}
        </div>
        <input
          aria-label="Âm lượng micro của bạn"
          type="range"
          min={0}
          max={100}
          disabled={!hasAudio}
          value={micEnabled ? Math.round(micVolume * 100) : 0}
          onChange={(e) => handleMicVolumeChange(Number(e.target.value) / 100)}
          className="w-full accent-[#3B2218] disabled:opacity-40"
        />
      </div>

      {/* Friend Speaker Volume */}
      <div className="space-y-2 border-t border-[#3B2218]/12 pt-4">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold text-[#2B1810]">Âm lượng loa bạn bè</span>
          <span className="inline-flex items-center gap-1 text-xs font-bold tabular-nums text-[#2B1810]">
            {remoteVolume > 0 ? (
              <Volume2 className="h-3.5 w-3.5 text-[#3B2218]" />
            ) : (
              <VolumeX className="h-3.5 w-3.5 text-[#63483B]" />
            )}
            {Math.round(remoteVolume * 100)}%
          </span>
        </div>
        <input
          aria-label="Âm lượng loa bạn bè"
          type="range"
          min={0}
          max={100}
          value={Math.round(remoteVolume * 100)}
          onChange={(e) => setRemoteVolume(Number(e.target.value) / 100)}
          className="w-full accent-[#3B2218]"
        />
      </div>

      {/* Shutter Sound + Utilities */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#3B2218]/12 pt-4">
        <button
          type="button"
          onClick={() => setSoundEnabled(!soundEnabled)}
          className="inline-flex items-center gap-1.5 rounded-full bg-[#FAF5ED] px-3.5 py-2 text-xs font-bold text-[#2B1810] ring-1 ring-[#3B2218]/12 hover:bg-white"
        >
          {soundEnabled ? (
            <Volume2 className="h-3.5 w-3.5 text-[#3B2218]" />
          ) : (
            <VolumeX className="h-3.5 w-3.5 text-[#63483B]" />
          )}
          Âm thanh chụp: {soundEnabled ? 'Bật' : 'Tắt'}
        </button>

        {live.peerConnected && (
          <button
            type="button"
            onClick={() => {
              live.reconnectPeer()
              setSettingsOpen(false)
            }}
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-full bg-[#3B2218] px-4 py-2 text-xs font-bold text-[#F1E6D6] transition hover:bg-[#4B2C1F]"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Kết nối lại video trực tiếp
          </button>
        )}

        {!compactCapture && (
          <button
            type="button"
            onClick={handleLeaveRoom}
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-full bg-[#A62C1E] px-4 py-2 text-xs font-bold text-white transition-colors hover:bg-[#892216]"
          >
            <LogOut className="h-3.5 w-3.5" /> Thoát khỏi phòng
          </button>
        )}
      </div>
    </>
  )

  // Connected Live Call & Editor View
  return (
    <section
      className={`mx-auto flex w-full max-w-5xl flex-col items-center md:gap-3.5 md:pb-6 lg:gap-4 lg:pb-8 ${compactCapture ? 'mobile-capture-room' : 'gap-3'} ${!isMobile && live.phase === 'calling' ? 'wide-capture-room live-capture-room' : ''}`}
      style={{ '--capture-result-ratio': layout.width / layout.height } as CSSProperties}
    >
      <audio ref={remoteAudioRef} autoPlay playsInline className="hidden" />
      <CaptureRoomHeader
        mode="Live"
        status={live.peerConnected ? '2/2 · Đã vào phòng' : '1/2 · Chờ bạn'}
        complete={live.peerConnected}
        compact={compactCapture}
        settingsLabel="Cài đặt phòng"
        settingsOpen={settingsOpen}
        onSettings={() => setSettingsOpen(true)}
        onExit={handleLeaveRoom}
        headerActions={
          live.phase === 'calling' && (
            <button
              type="button"
              disabled={live.shooting || live.captureBusy || !live.socketConnected}
              aria-label="Đổi khung ảnh"
              title="Đổi khung ảnh"
              aria-haspopup="dialog"
              aria-expanded={showLayoutDialog}
              onClick={() => {
                setPendingLayoutId(null)
                setLayoutDialogOpen(true)
              }}
              className={
                compactCapture
                  ? 'grid size-11 place-items-center rounded-lg text-[#3B2218] transition hover:bg-white/85 disabled:opacity-45'
                  : 'inline-flex h-11 items-center gap-1.5 rounded-lg px-2.5 text-xs font-bold text-[#3B2218] transition hover:bg-white/85 disabled:opacity-45'
              }
            >
              <LayoutGrid className="size-4 shrink-0" />
              {!compactCapture && <span className="hidden sm:inline">Đổi khung</span>}
            </button>
          )
        }
        detail={roomCode}
        statusAction={speakerBlocked && live.remoteStream && (
          <button type="button" aria-label="Bật loa" title="Bật loa" onClick={unlockSpeakerAudio}
            className="grid size-11 shrink-0 place-items-center rounded-lg text-[#3B2218] hover:bg-white">
            <Volume2 className="size-4" />
          </button>
        )}
      />

      {settingsOpen && (
        <CaptureSettingsDialog title="Cài đặt phòng" onClose={() => setSettingsOpen(false)}>
          {roomSettings}
        </CaptureSettingsDialog>
      )}

      {showLayoutDialog && (
        <CaptureSettingsDialog
          title="Đổi khung ảnh"
          closeLabel="Đóng chọn khung"
          onClose={() => {
            setLayoutDialogOpen(false)
            setPendingLayoutId(null)
          }}
        >
          {takenCount > 0 && (
            <div className="rounded-xl bg-[#FFF4D1] px-3.5 py-2.5 text-xs leading-relaxed font-semibold text-[#6B3E00] ring-1 ring-[#D99A00]/25">
              Phòng đã chụp {takenCount} tấm. Đổi khung sẽ xóa các ảnh đã chụp của cả hai người để chụp lại.
            </div>
          )}

          <div className="grid grid-cols-3 gap-2.5">
            {LAYOUTS.map((l) => {
              const selectedId = pendingLayoutId ?? layoutId
              const active = l.id === selectedId
              const scale = Math.min(54 / l.width, 60 / l.height)
              const boxW = Math.round(l.width * scale)
              const boxH = Math.round(l.height * scale)

              return (
                <button
                  key={l.id}
                  type="button"
                  aria-label={`${l.label} · ${l.tag}`}
                  aria-pressed={active}
                  onClick={() => {
                    if (l.id === layoutId) {
                      setPendingLayoutId(null)
                      if (takenCount === 0) setLayoutDialogOpen(false)
                      return
                    }
                    if (takenCount === 0) {
                      live.changeLayout(l.id)
                      setPendingLayoutId(null)
                      setLayoutDialogOpen(false)
                    } else {
                      setPendingLayoutId(l.id)
                    }
                  }}
                  className={`flex flex-col items-center justify-between gap-2 rounded-xl border-2 p-2.5 text-center transition ${
                    active
                      ? 'border-[#3B2218] bg-[#FFF8E6] ring-2 ring-[#FFC83D] shadow-sm'
                      : 'border-[#3B2218]/12 bg-[#FAF5ED]/80 hover:border-[#3B2218]/45 hover:bg-[#FAF5ED]'
                  }`}
                >
                  <div className="flex h-[64px] w-full items-center justify-center overflow-hidden">
                    <div
                      className="relative shrink-0 overflow-hidden rounded-[2px] bg-[#2B1810] shadow-xs"
                      style={{ width: `${boxW}px`, height: `${boxH}px` }}
                    >
                      {l.cells.map((c, idx) => (
                        <span
                          key={idx}
                          className={`absolute rounded-[1px] ${
                            active ? 'bg-[#FFC83D]/75' : 'bg-[#F1E6D6]/55'
                          }`}
                          style={{
                            left: `${c.x * scale}px`,
                            top: `${c.y * scale}px`,
                            width: `${Math.max(c.w * scale, 2)}px`,
                            height: `${Math.max(c.h * scale, 2)}px`,
                          }}
                        />
                      ))}
                    </div>
                  </div>
                  <div className="w-full space-y-0.5">
                    <div className="text-[11px] leading-tight font-bold text-[#2B1810]">{l.label}</div>
                    <div className="text-[10px] font-semibold tabular-nums text-[#63483B]">{l.tag}</div>
                  </div>
                </button>
              )
            })}
          </div>

          {takenCount > 0 && pendingLayout && pendingLayout.id !== layoutId && (
            <div className="flex items-center justify-end gap-2 border-t border-[#3B2218]/12 pt-3">
              <button
                type="button"
                onClick={() => setPendingLayoutId(null)}
                className="rounded-full bg-[#FAF5ED] px-4 py-2 text-xs font-bold text-[#2B1810] ring-1 ring-[#3B2218]/15 hover:bg-white"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={() => {
                  live.changeLayout(pendingLayout.id)
                  setPendingLayoutId(null)
                  setLayoutDialogOpen(false)
                }}
                className="rounded-full bg-[#FFC83D] px-4 py-2 text-xs font-bold text-[#3B2218] transition hover:bg-[#FFB703]"
              >
                Đổi sang {pendingLayout.label} ({pendingLayout.tag})
              </button>
            </div>
          )}
        </CaptureSettingsDialog>
      )}

      {camErr && (
        <div className="silver-panel flex w-full flex-wrap items-center justify-between gap-3 rounded-2xl p-3.5 text-xs font-semibold text-[#A62C1E]">
          <span className="min-w-0 flex-1">{camErr}</span>
          <button
            type="button"
            onClick={retryCamera}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[#FFC83D] px-3.5 py-1.5 text-xs font-bold text-[#3B2218] transition hover:bg-[#FFB703]"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Thử lại
          </button>
        </div>
      )}

      {live.phase === 'calling' ? (
        <LiveCallStage
          layout={layout}
          role={live.role}
          split={live.liveStyle === 'split'}
          peerConnected={live.peerConnected}
          webrtcState={live.webrtcState}
          localVideoRef={localVideoRef}
          attachLocalVideo={attachVideo}
          mirrorLocal={mirrorLocal}
          mirrorPeer={live.mirrorPeer}
          remoteStream={live.remoteStream}
          remoteVideoRef={live.remoteVideoRef}
          remoteFallbackFrame={live.remoteFallbackFrame}
          onReconnectPeer={live.reconnectPeer}
          hasAudio={hasAudio}
          micEnabled={micEnabled}
          peerMicEnabled={live.peerMicEnabled}
          activeCell={live.activeCell}
          shots={live.shots}
          shooting={live.shooting}
          captureBusy={live.captureBusy}
          captureReady={live.socketConnected}
          capturePreview={live.capturePreview}
          countdown={countdown}
          countVal={live.countVal}
          flashCell={live.flashCell}
          cellOwners={live.cellOwners}
          canArrangeTurns={canArrangeTurns}
          onCaptureCell={(cellIdx) => {
            unlockAudio()
            unlockSpeakerAudio()
            live.triggerSyncCapture(cellIdx)
          }}
          onCaptureRemaining={() => {
            unlockAudio()
            unlockSpeakerAudio()
            live.triggerSyncCapture(null)
          }}
          onRetakeOwnCell={(idx) => live.retakeCell(idx)}
          onRetakeAll={() => live.retakeCell()}
          onCancelCapture={live.cancelCapture}
          onSwapCells={live.swapCells}
          onToggleMic={handleToggleMic}
          onSwitchCamera={switchCamera}
          onStartEditing={live.startEditing}
          poseGuide={
            <PoseGuide
              key={live.roomId}
              rounds={live.posePlan}
              cell={live.activeCell}
              shots={live.shots}
              shooting={live.shooting}
              shared
              embedded
              promptOnMount={false}
              onChange={live.role === 'host' ? (posePlan) => live.updateRoomSettings({ posePlan }) : undefined}
            />
          }
          isMobile={isMobile}
        />
      ) : (
        <LiveEditorStage
          layout={layout}
          photos={orderedPhotos}
          motionClips={live.motionClips}
          role={live.role}
          editorRole={live.editorRole}
          localVideoRef={localVideoRef}
          attachLocalVideo={attachVideo}
          mirrorLocal={mirrorLocal}
          mirrorPeer={live.mirrorPeer}
          remoteStream={live.remoteStream}
          hasAudio={hasAudio}
          micEnabled={micEnabled}
          peerMicEnabled={live.peerMicEnabled}
          onToggleMic={handleToggleMic}
          editorDraft={live.editorDraft}
          finalExport={live.finalExport}
          onSyncDraft={live.syncEditorDraft}
          onCompleteEdit={live.completeLiveEdit}
          onClearFinalExport={live.clearFinalExport}
          onReturnToBooth={live.returnToBooth}
        />
      )}
    </section>
  )
}
