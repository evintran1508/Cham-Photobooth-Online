import {
  AlertTriangle,
  ArrowLeft,
  Check,
  Copy,
  Grid2x2,
  Image as ImageIcon,
  RefreshCw,
  Shuffle,
  UserCheck,
  Users,
  Video,
  Wifi,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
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
    memePose,
    updateMemePose,
    setPoseForCell,
    shuffleAllCellPoses,
  } = useBooth()

  const [facing, setFacing] = useState<FacingMode>('user')
  const {
    stream: localStream,
    error: camErr,
    ready: camReady,
    attachVideo,
    hasAudio,
    micEnabled,
    toggleMic,
  } = useCamera(facing, { audio: true })
  const localVideoRef = useRef<HTMLVideoElement | null>(null)

  const [joinCode, setJoinCode] = useState(paramRoomId || '')
  const [lobbyEditorRole, setLobbyEditorRole] = useState<EditorRole>('host')
  const [copied, setCopied] = useState(false)
  const [promptOpen, setPromptOpen] = useState(true)
  const [pickerOpen, setPickerOpen] = useState(false)
  const isMobile = useIsMobile()
  const autoJoinedRef = useRef(false)

  const live = useLiveRoom({
    localStream,
    localVideoRef,
  })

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
    const nextEnabled = !micEnabled
    toggleMic()
    live.sendMediaState(nextEnabled)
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
                    ? 'Chỉ chủ phòng được trang trí khung và xuất ảnh cho cả hai.'
                    : lobbyEditorRole === 'guest'
                      ? 'Bạn mời sẽ trang trí khung và xuất ảnh cho cả hai.'
                      : 'Cả hai người có thể tự trang trí và xuất bản riêng.'}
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

      {/* Top Room Header Bar */}
      <div className="silver-panel flex w-full flex-nowrap items-center gap-2 overflow-x-auto rounded-2xl px-3 py-2 md:flex-wrap md:justify-between md:p-3.5">
        <div className="flex shrink-0 items-center gap-2">
          {/* Single Location for Room Code + Copy Invite Link */}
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
              live.webrtcState === 'connected'
                ? 'bg-emerald-100 text-emerald-950'
                : live.peerConnected && live.remoteFallbackFrame
                  ? 'bg-emerald-100 text-emerald-950'
                  : live.peerConnected
                    ? 'bg-amber-100 text-amber-950'
                    : 'bg-white/85 text-[#4a433d]'
            }`}
          >
            <Wifi className="h-3.5 w-3.5" />
            {live.webrtcState === 'connected'
              ? '2/2 · Đang gọi trực tiếp'
              : live.peerConnected && live.remoteFallbackFrame
                ? '2/2 · Đã vào phòng (Dự phòng)'
                : live.peerConnected && live.webrtcState === 'failed'
                  ? '2/2 · Mạng chặn P2P'
                  : live.peerConnected
                    ? '2/2 · Đang kết nối video...'
                    : '1/2 · Chờ bạn'}
          </span>

          {live.peerConnected && live.webrtcState !== 'connected' && (
            <button
              type="button"
              onClick={live.reconnectPeer}
              className="inline-flex shrink-0 items-center gap-1 rounded-full bg-white/90 px-2.5 py-1 text-[11px] font-bold text-[#9e1a22] ring-1 ring-black/10 transition hover:bg-white"
            >
              <RefreshCw className="h-3 w-3" /> Kết nối lại
            </button>
          )}

          <span className="shrink-0 rounded-full bg-white/75 px-3 py-1 text-[11px] font-bold text-[#171514] ring-1 ring-black/10">
            {layout.label}
          </span>

          {live.phase === 'calling' && (
            <div className="inline-flex shrink-0 rounded-full bg-[#c4bdb4] p-0.5">
              {[3, 5, 10].map((sec) => (
                <button
                  key={sec}
                  type="button"
                  disabled={live.shooting}
                  onClick={() => live.updateRoomSettings({ countdown: sec })}
                  className={`rounded-full px-2 py-1 text-[11px] font-bold tabular-nums transition ${
                    countdown === sec
                      ? 'bg-white text-[#171514] shadow-xs'
                      : 'text-[#332e2a] hover:text-[#171514]'
                  }`}
                >
                  {sec}s
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {/* Editor Permission Control */}
          {live.role === 'host' ? (
            <div className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#c4bdb4] p-0.5 pl-2.5">
              <UserCheck className="h-3 w-3 text-[#171514]" />
              <span className="text-[11px] font-bold text-[#171514]">Chỉnh:</span>
              {EDITOR_ROLE_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => live.updateRoomSettings({ editorRole: opt.id })}
                  className={`rounded-full px-2.5 py-1 text-[11px] font-bold transition ${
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
            <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-white/85 px-3 py-1.5 text-[11px] font-bold text-[#171514] ring-1 ring-black/10">
              <UserCheck className="h-3 w-3 text-[#9e1a22]" />
              Chỉnh:{' '}
              {EDITOR_ROLE_OPTIONS.find((o) => o.id === live.editorRole)?.label || 'Chủ phòng'}
            </span>
          )}

          {live.phase === 'calling' && (
            <>
              <button
                type="button"
                onClick={togglePoseGuide}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold transition ${
                  memePose.enabled
                    ? 'bg-[#9e1a22] text-white'
                    : 'bg-white/80 text-[#171514] ring-1 ring-black/10 hover:bg-white'
                }`}
              >
                <ImageIcon className="h-3.5 w-3.5" />
                {memePose.enabled ? 'Tắt Pose' : 'Gợi ý Pose'}
              </button>

              {memePose.enabled && (
                <>
                  <button
                    type="button"
                    onClick={shuffleMeme}
                    className="inline-flex shrink-0 items-center gap-1 rounded-full bg-white/85 px-3 py-1.5 text-xs font-semibold text-[#171514] ring-1 ring-black/10 hover:bg-white"
                  >
                    <Shuffle className="h-3.5 w-3.5" /> Đổi ảnh
                  </button>

                  <button
                    type="button"
                    onClick={() => setPickerOpen((o) => !o)}
                    className="inline-flex shrink-0 items-center gap-1 rounded-full bg-white/85 px-3 py-1.5 text-xs font-semibold text-[#171514] ring-1 ring-black/10 hover:bg-white"
                  >
                    <Grid2x2 className="h-3.5 w-3.5" /> {pickerOpen ? 'Ẩn kho' : 'Chọn ảnh'}
                  </button>
                </>
              )}
            </>
          )}
        </div>
      </div>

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

      {/* Peer Retake Request Action Banner */}
      {live.incomingRetakeCell !== null && live.phase === 'calling' && (
        <div className="silver-panel flex w-full flex-wrap items-center justify-between gap-3 rounded-2xl px-4 py-3 ring-2 ring-[#ff4655]">
          <div className="flex items-center gap-2 text-xs font-bold text-[#171514] sm:text-sm">
            <RefreshCw className="h-4 w-4 text-[#9e1a22]" />
            <span>
              Bạn của bạn yêu cầu chụp lại ô #{live.incomingRetakeCell + 1}. Bạn có muốn chụp lại
              không?
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={live.shooting}
              onClick={() => {
                unlockAudio()
                live.acceptRetakeRequest()
              }}
              className="rounded-full bg-[#9e1a22] px-4 py-1.5 text-xs font-bold text-white transition hover:bg-[#171514] disabled:opacity-50"
            >
              Chụp lại ngay
            </button>
            <button
              type="button"
              onClick={live.declineRetakeRequest}
              className="rounded-full bg-white px-4 py-1.5 text-xs font-bold text-[#171514] ring-1 ring-black/15 transition hover:bg-white/80"
            >
              Giữ ảnh cũ
            </button>
          </div>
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
          outgoingRetakeCell={live.outgoingRetakeCell}
          onCaptureCell={(cellIdx) => {
            unlockAudio()
            live.triggerSyncCapture(cellIdx)
          }}
          onCaptureRemaining={() => {
            unlockAudio()
            live.triggerSyncCapture(null)
          }}
          onRetakeOwnCell={(idx) => live.retakeCell(idx)}
          onRequestPeerRetake={(idx) => live.requestPeerRetake(idx)}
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
