import {
  AlertTriangle,
  ArrowLeft,
  Camera,
  Check,
  Copy,
  FlipHorizontal2,
  Grid2x2,
  Image as ImageIcon,
  Power,
  RefreshCw,
  Shuffle,
  Users,
  Video,
  Wifi,
} from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useCamera } from '../features/camera/useCamera'
import { useLiveRoom } from '../features/live-webrtc/useLiveRoom'
import { PosePicker } from '../features/meme-pose/PosePicker'
import { PosePromptModal } from '../features/meme-pose/PosePromptModal'
import { MEME_PRESETS } from '../features/meme-pose/presets'
import { WysiwygFrameStage } from '../features/wysiwyg-booth/WysiwygFrameStage'
import { cellCount, getLayout, LAYOUTS } from '../lib/layouts'
import { useBooth } from '../store'

export default function LiveBooth() {
  const { roomId: paramRoomId } = useParams()
  const nav = useNavigate()
  const {
    layoutId,
    memePose,
    updateMemePose,
    setPoseForCell,
    shuffleAllCellPoses,
    setPhotos,
  } = useBooth()

  const { stream: localStream, error: camErr, attachVideo } = useCamera('user')
  const localVideoRef = useRef<HTMLVideoElement | null>(null)

  const [joinCode, setJoinCode] = useState(paramRoomId || '')
  const [copied, setCopied] = useState(false)
  const [promptOpen, setPromptOpen] = useState(true)
  const [pickerOpen, setPickerOpen] = useState(false)
  const autoJoinedRef = useRef(false)

  const handleFinished = useCallback(
    (photos: string[]) => {
      setPhotos(photos)
      nav('/edit')
    },
    [nav, setPhotos],
  )

  const live = useLiveRoom({
    localStream,
    localVideoRef,
    onFinishedPhotos: handleFinished,
  })

  useEffect(() => {
    if (paramRoomId && live.socketConnected && !live.roomId && !autoJoinedRef.current) {
      autoJoinedRef.current = true
      live.joinRoom(paramRoomId)
    }
  }, [live, paramRoomId])

  const layout = getLayout(layoutId)
  const total = cellCount(layout)
  const allIndices = Array.from({ length: total }, (_, i) => i)
  const takenCount = allIndices.filter((i) => Boolean(live.shots[i])).length
  const allDone = takenCount === total

  const editableIndices =
    live.liveStyle === 'split'
      ? allIndices
      : allIndices.filter((i) => (live.role === 'host' ? i % 2 === 0 : i % 2 === 1))

  const inviteUrl = live.roomId ? `${location.origin}/live/${live.roomId}` : ''

  const copyLink = async () => {
    if (!inviteUrl) return
    await navigator.clipboard.writeText(inviteUrl)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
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
            Tạo hoặc vào phòng chụp chung
          </h1>
          <p className="text-sm text-[#f4ccd0]">
            Gửi đường link cho bạn bè để thấy nhau trực tiếp trong khung ảnh và bấm chụp cùng lúc.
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

              <p className="text-xs leading-relaxed text-[#4a433d]">
                Hai bạn sẽ tự động chụp xen kẽ từng ô theo nhịp đồng bộ. Gửi đường link sau khi tạo
                phòng để bắt đầu.
              </p>
            </div>

            <button
              type="button"
              disabled={!live.socketConnected}
              onClick={() => live.createRoom('alternating')}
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
                Nhập mã phòng từ bạn bè để vào chụp chung.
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

  // Connected Live Studio View
  return (
    <section className="mx-auto flex max-w-4xl flex-col items-center gap-5 pb-28 md:pb-10">
      <PosePromptModal
        open={promptOpen}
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

      {/* Brushed Silver Room Header Strip */}
      <div className="silver-panel flex w-full flex-wrap items-center justify-between gap-2.5 rounded-2xl p-3.5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full bg-[#171514] px-3 py-1 font-mono text-xs font-bold tracking-wider text-white">
            {live.roomId}
          </span>
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${
              live.remoteStream
                ? 'bg-emerald-100 text-emerald-950'
                : live.peerConnected
                  ? 'bg-amber-100 text-amber-950'
                  : 'bg-white/80 text-[#4a433d]'
            }`}
          >
            <Wifi className="h-3.5 w-3.5" />
            {live.remoteStream
              ? 'Đã kết nối bạn bè'
              : live.peerConnected
                ? 'Đang kết nối hình ảnh...'
                : 'Đang chờ bạn vào link...'}
          </span>

          <div className="inline-flex max-w-full gap-0.5 overflow-x-auto rounded-full bg-[#c4bdb4] p-0.5">
            {LAYOUTS.map((l) => (
              <button
                key={l.id}
                type="button"
                onClick={() => live.updateRoomSettings({ layoutId: l.id })}
                className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-bold tabular-nums transition ${
                  layoutId === l.id
                    ? 'bg-white text-[#171514] shadow-xs'
                    : 'text-[#332e2a] hover:text-[#171514]'
                }`}
              >
                {l.id}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={togglePoseGuide}
            className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
              memePose.enabled
                ? 'bg-[#9e1a22] text-white'
                : 'bg-white/80 text-[#171514] ring-1 ring-black/10 hover:bg-white'
            }`}
          >
            <ImageIcon className="h-3.5 w-3.5" />
            {memePose.enabled ? 'Đang bật gợi ý Pose' : 'Bật gợi ý Pose'}
          </button>

          {memePose.enabled && (
            <button
              type="button"
              onClick={() => setPickerOpen((o) => !o)}
              className="inline-flex items-center gap-1 rounded-full bg-white/80 px-3 py-1.5 text-xs font-semibold text-[#171514] ring-1 ring-black/10 hover:bg-white"
            >
              <Grid2x2 className="h-3.5 w-3.5" /> Chọn ảnh
            </button>
          )}

          <button
            type="button"
            onClick={copyLink}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#171514] px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-[#9e1a22]"
          >
            {copied ? (
              <Check className="h-3.5 w-3.5 text-emerald-400" />
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )}
            {copied ? 'Đã copy link' : 'Copy link mời'}
          </button>
        </div>
      </div>

      {memePose.enabled && pickerOpen && (
        <div className="w-full max-w-2xl">
          <PosePicker activeCell={currentActiveCell} onClose={() => setPickerOpen(false)} />
        </div>
      )}

      {/* Main Capture Stage inside Brushed Steel Frame Bay + Sticky Side Control Column */}
      <div className="flex w-full flex-col items-center justify-center gap-6 md:flex-row md:items-start">
        {memePose.enabled && activeMeme && (
          <div className="silver-panel flex items-center gap-2.5 rounded-2xl p-2 md:hidden">
            <img
              src={activeMeme.url}
              alt=""
              className="h-20 w-20 rounded-xl object-cover ring-1 ring-black/15"
              style={{ transform: memePose.flipped ? 'scaleX(-1)' : undefined }}
            />
            <div className="flex flex-col gap-1.5">
              <button
                type="button"
                onClick={shuffleMeme}
                className="inline-flex items-center gap-1 rounded-full bg-[#171514] px-3 py-1.5 text-xs font-semibold text-white"
              >
                <Shuffle className="h-3 w-3" /> Đổi ảnh
              </button>
              <button
                type="button"
                onClick={() => setPickerOpen((o) => !o)}
                className="inline-flex items-center gap-1 rounded-full bg-white/80 px-3 py-1 text-xs font-semibold text-[#171514]"
              >
                <Grid2x2 className="h-3 w-3" /> Chọn ảnh
              </button>
            </div>
          </div>
        )}

        <div
          className="silver-bezel w-full rounded-2xl p-3"
          style={{ maxWidth: layout.width <= 630 ? '390px' : '500px' }}
        >
          <div className="rounded-xl bg-[#1b1817] p-2.5 shadow-[inset_0_8px_22px_rgba(0,0,0,0.75)]">
            <WysiwygFrameStage
              layout={layout}
              frameId="classic-white"
              filterId="none"
              editableIndices={editableIndices}
              activeCell={currentActiveCell}
              peerActiveCell={
                live.liveStyle === 'alternating' &&
                live.activeCell !== null &&
                !editableIndices.includes(live.activeCell)
                  ? live.activeCell
                  : null
              }
              shots={live.shots}
              countdownValue={live.countVal}
              flash={live.flash}
              localVideoRef={localVideoRef}
              attachLocalVideo={attachVideo}
              remoteStream={live.remoteStream}
              liveStyle={live.liveStyle}
              onRetakeCell={(idx) => live.retakeCell(idx)}
              otherOwnerLabel="Ô của bạn kia"
            />
          </div>
        </div>

        {/* Right Sticky Column on Desktop; Docked Capsule on Mobile */}
        <div className="flex w-full max-w-[390px] flex-col gap-4 md:sticky md:top-20 md:w-64 md:shrink-0">
          <div className="silver-panel fixed inset-x-4 bottom-3 z-30 mx-auto flex max-w-md flex-col gap-2 rounded-2xl p-3 shadow-[0_14px_34px_rgba(0,0,0,0.45)] md:static md:mx-0 md:max-w-none md:gap-2.5 md:p-3.5 md:shadow-none">
            {!live.shooting && !allDone && (
              <button
                type="button"
                disabled={Boolean(camErr)}
                onClick={() => live.triggerSyncCapture(null)}
                className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#9e1a22] px-5 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-[#171514] disabled:cursor-not-allowed disabled:bg-[#b8b0a7] disabled:text-[#2e2925]"
              >
                <Camera className="h-4 w-4" />
                Chụp cùng nhau ({total} tấm)
              </button>
            )}

            {!live.shooting && allDone && (
              <>
                <button
                  type="button"
                  onClick={live.finishRoom}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#9e1a22] px-5 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-[#171514]"
                >
                  <Check className="h-4 w-4" /> Tiếp tục chỉnh sửa
                </button>
                <button
                  type="button"
                  onClick={() => live.retakeCell()}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-white/85 px-4 py-2.5 text-xs font-bold text-[#171514] ring-1 ring-black/12 transition hover:bg-white"
                >
                  <RefreshCw className="h-3.5 w-3.5" /> Chụp lại tất cả
                </button>
              </>
            )}
          </div>

          {memePose.enabled && activeMeme && (
            <div className="silver-panel hidden flex-col gap-2.5 rounded-2xl p-2.5 md:flex">
              <img
                src={activeMeme.url}
                alt=""
                className="aspect-square w-full rounded-xl object-cover ring-1 ring-black/15"
                style={{ transform: memePose.flipped ? 'scaleX(-1)' : undefined }}
              />
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={shuffleMeme}
                  className="inline-flex items-center justify-center gap-1 rounded-xl bg-[#171514] py-1.5 text-xs font-semibold text-white transition hover:bg-[#9e1a22]"
                >
                  <Shuffle className="h-3 w-3" /> Đổi
                </button>
                <button
                  type="button"
                  onClick={() => setPickerOpen((o) => !o)}
                  className="inline-flex items-center justify-center gap-1 rounded-xl bg-white/80 py-1.5 text-xs font-semibold text-[#171514] ring-1 ring-black/10 transition hover:bg-white"
                >
                  <Grid2x2 className="h-3 w-3" /> Kho ảnh
                </button>
                <button
                  type="button"
                  onClick={() => updateMemePose({ flipped: !memePose.flipped })}
                  className={`inline-flex items-center justify-center gap-1 rounded-xl py-1.5 text-xs font-semibold ring-1 ring-black/10 transition ${
                    memePose.flipped
                      ? 'bg-[#171514] text-white'
                      : 'bg-white/80 text-[#171514] hover:bg-white'
                  }`}
                >
                  <FlipHorizontal2 className="h-3 w-3" /> Lật
                </button>
                <button
                  type="button"
                  onClick={() => updateMemePose({ enabled: false })}
                  className="inline-flex items-center justify-center gap-1 rounded-xl bg-white/80 py-1.5 text-xs font-semibold text-[#9e1a22] ring-1 ring-black/10 transition hover:bg-white"
                >
                  <Power className="h-3 w-3" /> Tắt
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  )
}
