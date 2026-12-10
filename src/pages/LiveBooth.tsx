import {
  AlertTriangle,
  ArrowLeft,
  Check,
  Copy,
  Grid2x2,
  LogOut,
  Mic,
  MicOff,
  RefreshCw,
  Settings,
  Shuffle,
  SwitchCamera,
  Users,
  Video,
  Volume2,
  VolumeX,
  Wifi,
  X,
} from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useCamera, type FacingMode } from '../features/camera/useCamera'
import { LiveCallStage } from '../features/live-webrtc/LiveCallStage'
import { LiveEditorStage } from '../features/live-webrtc/LiveEditorStage'
import { useLiveRoom, type EditorRole } from '../features/live-webrtc/useLiveRoom'
import { PosePicker } from '../features/meme-pose/PosePicker'
import { PosePromptModal } from '../features/meme-pose/PosePromptModal'
import { MEME_PRESETS } from '../features/meme-pose/presets'
import { cellCount, getLayout } from '../lib/layouts'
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
    caption,
    soundEnabled,
    setSoundEnabled,
    memePose,
    updateMemePose,
    setPoseForCell,
    shuffleAllCellPoses,
  } = useBooth()

  const [facing, setFacing] = useState<FacingMode>('user')
  const {
    stream: localStream,
    error: camErr,
    audioWarning,
    ready: camReady,
    attachVideo,
    hasAudio,
    micEnabled,
    toggleMic,
    micVolume,
    setMicVolume,
  } = useCamera(facing, { audio: true, idealWidth: 960, idealHeight: 720, idealFps: 24 })
  const localVideoRef = useRef<HTMLVideoElement | null>(null)
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null)

  const [joinCode, setJoinCode] = useState(paramRoomId || '')
  const [lobbyEditorRole, setLobbyEditorRole] = useState<EditorRole>('host')
  const [copied, setCopied] = useState(false)
  const [promptOpen, setPromptOpen] = useState(true)
  const [pickerOpen, setPickerOpen] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [remoteVolume, setRemoteVolume] = useState(1)
  const [speakerBlocked, setSpeakerBlocked] = useState(false)
  const isMobile = useIsMobile()
  const autoJoinedRef = useRef(false)

  const live = useLiveRoom({
    localStream,
    localVideoRef,
  })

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
    if (
      paramRoomId &&
      live.socketConnected &&
      !live.roomId &&
      !autoJoinedRef.current &&
      (camReady || Boolean(camErr))
    ) {
      autoJoinedRef.current = true
      live.joinRoom(paramRoomId)
    }
  }, [camErr, camReady, live, paramRoomId])

  const layout = getLayout(layoutId)
  const total = cellCount(layout)
  const allIndices = Array.from({ length: total }, (_, i) => i)

  const canArrangeTurns = live.editorRole === 'both' || live.editorRole === live.role

  const editableIndices =
    live.liveStyle === 'split'
      ? allIndices
      : allIndices.filter(
          (i) => (live.cellOwners[i] ?? (i % 2 === 0 ? 'host' : 'guest')) === live.role,
        )

  const inviteUrl = live.roomId ? `${location.origin}/live/${live.roomId}` : ''

  const copyLink = async () => {
    if (!inviteUrl) return
    await navigator.clipboard.writeText(inviteUrl)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  const handleToggleMic = () => {
    unlockSpeakerAudio()
    const nextEnabled = !micEnabled
    toggleMic()
    live.sendMediaState(nextEnabled && micVolume > 0)
  }

  const handleMicVolumeChange = (vol: number) => {
    setMicVolume(vol)
    live.sendMediaState(micEnabled && vol > 0)
  }

  const handleLeaveRoom = () => {
    live.leaveRoom()
    autoJoinedRef.current = false
    setJoinCode('')
    setSettingsOpen(false)
    setPickerOpen(false)
    setSpeakerBlocked(false)
    nav('/live', { replace: true })
  }

  const currentActiveCell =
    live.activeCell !== null
      ? live.liveStyle === 'split' || editableIndices.includes(live.activeCell)
        ? live.activeCell
        : null
      : 0

  const allMemes = [...MEME_PRESETS, ...memePose.customMemes]
  const activePoseId =
    currentActiveCell !== null
      ? (memePose.cellPoses[currentActiveCell] ?? memePose.selectedId)
      : memePose.selectedId
  const activeMeme = allMemes.find((m) => m.id === activePoseId) ?? allMemes[0]

  const shuffleMeme = () => {
    if (allMemes.length <= 1) return
    const others = allMemes.filter((m) => m.id !== activeMeme?.id)
    const next = others[Math.floor(Math.random() * others.length)]
    if (next) {
      if (currentActiveCell !== null) setPoseForCell(currentActiveCell, next.id)
      else updateMemePose({ selectedId: next.id })
    }
  }

  const togglePoseGuide = () => {
    if (memePose.enabled) {
      updateMemePose({ enabled: false })
      setPickerOpen(false)
    } else {
      shuffleAllCellPoses(total)
      updateMemePose({ enabled: true })
    }
  }

  // Lobby View
  if (!live.roomId) {
    return (
      <section className="mx-auto max-w-3xl space-y-6 pb-10">
        <div className="space-y-1.5">
          <button
            type="button"
            onClick={() => nav('/setup')}
            className="inline-flex items-center gap-1.5 rounded-md text-xs font-semibold text-[#f4ccd0] transition hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Đổi khung ảnh
          </button>
          <h1 className="text-2xl font-bold tracking-[-0.025em] text-white sm:text-3xl">
            Gọi video & chụp chung trực tuyến
          </h1>
          <p className="text-sm text-[#f4ccd0]">
            Thấy nhau và nói chuyện trực tiếp như gọi video, chụp từng ô in ngay vào khung chung.
          </p>
        </div>

        {camErr && (
          <div className="silver-panel flex items-center gap-3 rounded-2xl p-4 text-sm font-semibold text-[#9e1a22]">
            <AlertTriangle className="h-4.5 w-4.5 shrink-0" />
            <span>{camErr}</span>
          </div>
        )}

        {audioWarning && !camErr && (
          <div className="silver-panel flex items-center gap-3 rounded-2xl p-4 text-xs font-semibold text-amber-950 sm:text-sm">
            <MicOff className="h-4.5 w-4.5 shrink-0 text-[#9e1a22]" />
            <span>{audioWarning}</span>
          </div>
        )}

        {live.roomError && (
          <div className="silver-panel flex items-center gap-3 rounded-2xl p-4 text-sm font-semibold text-[#9e1a22]">
            <AlertTriangle className="h-4.5 w-4.5 shrink-0" />
            <span>{live.roomError}</span>
          </div>
        )}

        <div className="grid gap-5 md:grid-cols-2">
          <div className="silver-panel flex flex-col justify-between space-y-5 rounded-2xl p-6">
            <div className="space-y-4">
              <div className="flex items-center gap-2 text-base font-bold text-[#171514]">
                <Video className="h-4.5 w-4.5 text-[#9e1a22]" />
                Tạo phòng mới
              </div>

              <div className="space-y-2">
                <p className="text-xs font-semibold text-[#4a433d]">
                  Người chỉnh sửa & xuất ảnh cuối cùng
                </p>
                <div className="grid grid-cols-3 rounded-full bg-[#c4bdb4] p-1">
                  {EDITOR_ROLE_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setLobbyEditorRole(opt.id)}
                      className={`rounded-full py-1.5 text-xs font-bold transition ${
                        lobbyEditorRole === opt.id
                          ? 'bg-white text-[#171514] shadow-xs'
                          : 'text-[#332e2a] hover:text-[#171514]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
                <p className="text-[11px] leading-relaxed text-[#4a433d]">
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
              onClick={() => live.createRoom('alternating', lobbyEditorRole)}
              className="w-full rounded-full bg-[#9e1a22] py-3 text-sm font-bold text-white transition hover:bg-[#171514] disabled:cursor-not-allowed disabled:bg-[#b8b0a7] disabled:text-[#2e2925]"
            >
              {live.socketConnected ? 'Tạo phòng chụp ngay' : 'Đang kết nối phòng...'}
            </button>
          </div>

          <div className="silver-panel flex flex-col justify-between space-y-5 rounded-2xl p-6">
            <div className="space-y-3">
              <div className="flex items-center gap-2 text-base font-bold text-[#171514]">
                <Users className="h-4.5 w-4.5 text-[#4a433d]" />
                Tham gia bằng mã phòng
              </div>
              <p className="text-xs leading-relaxed text-[#4a433d]">
                Nhập mã phòng từ bạn bè để vào gọi video và chụp chung.
              </p>
              <input
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                placeholder="VD: A7K9P2"
                maxLength={8}
                className="w-full rounded-xl bg-white px-4 py-3 text-center font-mono text-lg font-bold tracking-widest text-[#171514] uppercase ring-1 ring-black/15 placeholder:text-[#575049]"
              />
            </div>

            <button
              type="button"
              disabled={!live.socketConnected || joinCode.trim().length < 4}
              onClick={() => live.joinRoom(joinCode.trim())}
              className="w-full rounded-full bg-[#171514] py-3 text-sm font-bold text-white transition hover:bg-[#9e1a22] disabled:cursor-not-allowed disabled:bg-[#b8b0a7] disabled:text-[#2e2925]"
            >
              Vào phòng
            </button>
          </div>
        </div>
      </section>
    )
  }

  const orderedPhotos = allIndices.map((i) => live.shots[i]).filter(Boolean)

  // Connected Live Call & Editor View
  return (
    <section className="mx-auto flex max-w-5xl flex-col items-center gap-3 pb-24 md:gap-4 md:pb-10">
      <audio ref={remoteAudioRef} autoPlay playsInline className="hidden" />
      <PosePromptModal
        open={promptOpen && live.phase === 'calling'}
        onAccept={() => {
          shuffleAllCellPoses(total)
          updateMemePose({ enabled: true })
          setPromptOpen(false)
        }}
        onDecline={() => {
          updateMemePose({ enabled: false })
          setPromptOpen(false)
        }}
      />

      {/* Compact Single-Row Top Room Bar */}
      <div className="silver-panel flex w-full items-center justify-between gap-2 rounded-2xl px-3 py-2 sm:px-4 sm:py-2.5">
        <div className="flex min-w-0 items-center gap-2">
          <div className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[#171514] p-0.5 pl-3">
            <span className="font-mono text-xs font-bold tracking-wider text-white">
              {live.roomId}
            </span>
            <button
              type="button"
              onClick={copyLink}
              className="inline-flex items-center gap-1 rounded-full bg-[#9e1a22] px-3 py-1 text-[11px] font-bold text-white transition hover:bg-white hover:text-[#171514]"
            >
              {copied ? (
                <Check className="h-3 w-3 text-emerald-300" />
              ) : (
                <Copy className="h-3 w-3" />
              )}
              {copied ? 'Đã copy' : 'Copy link mời'}
            </button>
          </div>

          <span
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ${
              live.peerConnected
                ? 'bg-emerald-100 text-emerald-950'
                : 'bg-white/85 text-[#4a433d]'
            }`}
          >
            <Wifi className="h-3.5 w-3.5" />
            {live.peerConnected ? '2/2 · Đã vào phòng' : '1/2 · Chờ bạn'}
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {speakerBlocked && live.remoteStream && (
            <button
              type="button"
              onClick={unlockSpeakerAudio}
              className="inline-flex items-center gap-1 rounded-full bg-[#9e1a22] px-3 py-1.5 text-xs font-bold text-white shadow-xs transition hover:bg-[#171514]"
            >
              <Volume2 className="h-3.5 w-3.5" />
              <span>Bật loa</span>
            </button>
          )}

          {live.phase === 'calling' && memePose.enabled && (
            <>
              <button
                type="button"
                onClick={shuffleMeme}
                className="inline-flex items-center gap-1 rounded-full bg-white/85 px-3 py-1.5 text-xs font-semibold text-[#171514] ring-1 ring-black/10 hover:bg-white"
              >
                <Shuffle className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Đổi ảnh</span>
              </button>

              <button
                type="button"
                onClick={() => setPickerOpen((o) => !o)}
                className="inline-flex items-center gap-1 rounded-full bg-white/85 px-3 py-1.5 text-xs font-semibold text-[#171514] ring-1 ring-black/10 hover:bg-white"
              >
                <Grid2x2 className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">{pickerOpen ? 'Ẩn kho' : 'Chọn ảnh'}</span>
              </button>
            </>
          )}

          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            aria-label="Cài đặt phòng"
            className="inline-flex items-center gap-1.5 rounded-full bg-[#171514] px-3 py-1.5 text-xs font-bold text-white transition hover:bg-[#9e1a22]"
          >
            <Settings className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Cài đặt</span>
          </button>

          <button
            type="button"
            onClick={handleLeaveRoom}
            aria-label="Thoát phòng"
            className="inline-flex items-center gap-1.5 rounded-full bg-white/90 px-3 py-1.5 text-xs font-bold text-[#9e1a22] ring-1 ring-[#9e1a22]/25 transition hover:bg-[#9e1a22] hover:text-white"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Thoát phòng</span>
          </button>
        </div>
      </div>

      {/* Settings Gear Modal */}
      {settingsOpen && (
        <div
          className="fixed inset-0 z-50 grid place-items-center bg-black/60 p-4 backdrop-blur-xs"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSettingsOpen(false)
          }}
        >
          <div className="silver-panel max-h-[90dvh] w-full max-w-md space-y-5 overflow-y-auto rounded-2xl p-5 shadow-2xl">
            <div className="flex items-center justify-between border-b border-black/10 pb-3">
              <div className="flex items-center gap-2 text-base font-bold text-[#171514]">
                <Settings className="h-4.5 w-4.5 text-[#9e1a22]" />
                Cài đặt phòng
              </div>
              <button
                type="button"
                onClick={() => setSettingsOpen(false)}
                aria-label="Đóng cài đặt"
                className="grid h-8 w-8 place-items-center rounded-full bg-white/80 text-[#171514] ring-1 ring-black/10 hover:bg-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Editor Role Setting */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[#171514]">
                  Người chỉnh sửa & đổi lượt chụp
                </span>
                {live.role !== 'host' && (
                  <span className="text-[11px] font-semibold text-[#4a433d]">
                    Do chủ phòng chọn
                  </span>
                )}
              </div>
              {live.role === 'host' ? (
                <div className="grid grid-cols-3 rounded-full bg-[#c4bdb4] p-1">
                  {EDITOR_ROLE_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => live.updateRoomSettings({ editorRole: opt.id })}
                      className={`rounded-full py-1.5 text-xs font-bold transition ${
                        live.editorRole === opt.id
                          ? 'bg-white text-[#171514] shadow-xs'
                          : 'text-[#332e2a] hover:text-[#171514]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              ) : (
                <div className="rounded-xl bg-white/80 px-3.5 py-2 text-xs font-bold text-[#171514] ring-1 ring-black/10">
                  {EDITOR_ROLE_OPTIONS.find((o) => o.id === live.editorRole)?.label || 'Chủ phòng'}
                </div>
              )}
            </div>

            {/* Pose Suggestion Toggle */}
            <div className="flex items-center justify-between gap-3 border-t border-black/10 pt-4">
              <div>
                <div className="text-xs font-bold text-[#171514]">Gợi ý tạo dáng</div>
                <div className="text-[11px] text-[#4a433d]">
                  Hiển thị ảnh mẫu gợi ý pose cho mỗi ô
                </div>
              </div>
              <button
                type="button"
                onClick={togglePoseGuide}
                className={`rounded-full px-4 py-1.5 text-xs font-bold transition ${
                  memePose.enabled
                    ? 'bg-[#9e1a22] text-white'
                    : 'bg-white text-[#171514] ring-1 ring-black/12'
                }`}
              >
                {memePose.enabled ? 'Đang bật' : 'Đang tắt'}
              </button>
            </div>

            {/* Countdown Timer */}
            <div className="space-y-2 border-t border-black/10 pt-4">
              <span className="block text-xs font-bold text-[#171514]">Đếm ngược mỗi tấm</span>
              <div className="grid grid-cols-3 rounded-full bg-[#c4bdb4] p-1">
                {[3, 5, 10].map((sec) => (
                  <button
                    key={sec}
                    type="button"
                    disabled={live.shooting}
                    onClick={() => live.updateRoomSettings({ countdown: sec })}
                    className={`rounded-full py-1.5 text-xs font-bold tabular-nums transition ${
                      countdown === sec
                        ? 'bg-white text-[#171514] shadow-xs'
                        : 'text-[#332e2a] hover:text-[#171514]'
                    }`}
                  >
                    {sec} giây
                  </button>
                ))}
              </div>
            </div>

            {/* Microphone Volume */}
            <div className="space-y-2 border-t border-black/10 pt-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[#171514]">Âm lượng micro của bạn</span>
                <button
                  type="button"
                  disabled={!hasAudio}
                  onClick={handleToggleMic}
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold ring-1 ring-black/10 disabled:opacity-45 ${
                    micEnabled && micVolume > 0
                      ? 'bg-white text-[#171514]'
                      : 'bg-[#9e1a22] text-white'
                  }`}
                >
                  {micEnabled && micVolume > 0 ? (
                    <Mic className="h-3 w-3 text-[#9e1a22]" />
                  ) : (
                    <MicOff className="h-3 w-3" />
                  )}
                  {!hasAudio
                    ? 'Không có mic'
                    : micEnabled && micVolume > 0
                      ? `${Math.round(micVolume * 100)}%`
                      : 'Đã tắt'}
                </button>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                disabled={!hasAudio}
                value={micEnabled ? Math.round(micVolume * 100) : 0}
                onChange={(e) => handleMicVolumeChange(Number(e.target.value) / 100)}
                className="w-full accent-[#9e1a22] disabled:opacity-40"
              />
            </div>

            {/* Friend Speaker Volume */}
            <div className="space-y-2 border-t border-black/10 pt-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[#171514]">Âm lượng loa bạn bè</span>
                <span className="inline-flex items-center gap-1 text-xs font-bold tabular-nums text-[#171514]">
                  {remoteVolume > 0 ? (
                    <Volume2 className="h-3.5 w-3.5 text-[#9e1a22]" />
                  ) : (
                    <VolumeX className="h-3.5 w-3.5 text-[#4a433d]" />
                  )}
                  {Math.round(remoteVolume * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={Math.round(remoteVolume * 100)}
                onChange={(e) => setRemoteVolume(Number(e.target.value) / 100)}
                className="w-full accent-[#9e1a22]"
              />
            </div>

            {/* Shutter Sound + Utilities */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-black/10 pt-4">
              <button
                type="button"
                onClick={() => setSoundEnabled(!soundEnabled)}
                className="inline-flex items-center gap-1.5 rounded-full bg-white px-3.5 py-2 text-xs font-bold text-[#171514] ring-1 ring-black/12 hover:bg-white/80"
              >
                {soundEnabled ? (
                  <Volume2 className="h-3.5 w-3.5 text-[#9e1a22]" />
                ) : (
                  <VolumeX className="h-3.5 w-3.5 text-[#4a433d]" />
                )}
                Âm thanh chụp: {soundEnabled ? 'Bật' : 'Tắt'}
              </button>

              <button
                type="button"
                onClick={() => setFacing((f) => (f === 'user' ? 'environment' : 'user'))}
                className="inline-flex items-center gap-1.5 rounded-full bg-white px-3.5 py-2 text-xs font-bold text-[#171514] ring-1 ring-black/12 hover:bg-white/80"
              >
                <SwitchCamera className="h-3.5 w-3.5" /> Đổi cam
              </button>

              {live.peerConnected && (
                <button
                  type="button"
                  onClick={() => {
                    live.reconnectPeer()
                    setSettingsOpen(false)
                  }}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-full bg-[#171514] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#9e1a22]"
                >
                  <RefreshCw className="h-3.5 w-3.5" /> Kết nối lại video trực tiếp
                </button>
              )}

              <button
                type="button"
                onClick={handleLeaveRoom}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-full bg-[#9e1a22]/12 px-4 py-2 text-xs font-bold text-[#9e1a22] ring-1 ring-[#9e1a22]/25 transition hover:bg-[#9e1a22] hover:text-white"
              >
                <LogOut className="h-3.5 w-3.5" /> Thoát phòng hiện tại
              </button>
            </div>
          </div>
        </div>
      )}

      {live.peerConnected &&
        live.webrtcState !== 'connected' &&
        Boolean(live.remoteFallbackFrame) &&
        !live.hasTurn && (
          <div className="silver-panel flex w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-center text-xs font-semibold text-amber-950">
            <AlertTriangle className="h-4 w-4 shrink-0 text-[#9e1a22]" />
            <span>
              Đang dùng chế độ ảnh dự phòng không có tiếng do khác mạng NAT và chưa cấu hình máy chủ
              TURN trên Vercel.
            </span>
          </div>
        )}

      {/* Live Presence / Activity Notice Banner */}
      {live.presenceNotice && (
        <div
          className={`w-full rounded-xl px-4 py-2.5 text-center text-xs font-bold shadow-sm ${
            live.presenceNotice.tone === 'success'
              ? 'bg-emerald-100 text-emerald-950 ring-1 ring-emerald-700/20'
              : live.presenceNotice.tone === 'warn'
                ? 'bg-amber-100 text-amber-950 ring-1 ring-amber-700/20'
                : 'silver-panel text-[#171514]'
          }`}
        >
          {live.presenceNotice.text}
        </div>
      )}

      {memePose.enabled && pickerOpen && live.phase === 'calling' && (
        <div className="w-full max-w-2xl">
          <PosePicker activeCell={currentActiveCell} onClose={() => setPickerOpen(false)} />
        </div>
      )}

      {live.phase === 'calling' ? (
        <LiveCallStage
          layout={layout}
          role={live.role}
          peerConnected={live.peerConnected}
          webrtcState={live.webrtcState}
          localVideoRef={localVideoRef}
          attachLocalVideo={attachVideo}
          mirrorLocal={facing === 'user'}
          remoteStream={live.remoteStream}
          remoteFallbackFrame={live.remoteFallbackFrame}
          onReconnectPeer={live.reconnectPeer}
          hasAudio={hasAudio}
          micEnabled={micEnabled}
          peerMicEnabled={live.peerMicEnabled}
          activeCell={live.activeCell}
          shots={live.shots}
          shooting={live.shooting}
          countVal={live.countVal}
          flash={live.flash}
          editableIndices={editableIndices}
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
          onSwapCells={live.swapCells}
          onToggleMic={handleToggleMic}
          onSwitchCamera={() => setFacing((f) => (f === 'user' ? 'environment' : 'user'))}
          onStartEditing={live.startEditing}
          poseUrl={memePose.enabled && activeMeme ? activeMeme.url : null}
          isMobile={isMobile}
          caption={caption}
        />
      ) : (
        <LiveEditorStage
          layout={layout}
          photos={orderedPhotos}
          role={live.role}
          editorRole={live.editorRole}
          localVideoRef={localVideoRef}
          attachLocalVideo={attachVideo}
          mirrorLocal={facing === 'user'}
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
