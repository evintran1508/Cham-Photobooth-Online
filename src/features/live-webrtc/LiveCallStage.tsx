import {
  ArrowRight,
  Camera,
  LayoutGrid,
  Mic,
  MicOff,
  Play,
  RefreshCw,
  RotateCcw,
  SwitchCamera,
} from 'lucide-react'
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { ShutterButton } from '../../components/ShutterButton'
import { StripCaption } from '../../components/StripCaption'
import { cellCount, FOOTER, type Layout } from '../../lib/layouts'
import type { LiveRole } from './useLiveRoom'

interface LiveCallStageProps {
  layout: Layout
  role: LiveRole | null
  peerConnected: boolean
  webrtcState: 'idle' | 'connecting' | 'connected' | 'failed'
  localVideoRef: React.RefObject<HTMLVideoElement | null>
  attachLocalVideo: (el: HTMLVideoElement | null) => void
  mirrorLocal: boolean
  remoteStream: MediaStream | null
  remoteFallbackFrame: string | null
  onReconnectPeer: () => void
  hasAudio: boolean
  micEnabled: boolean
  peerMicEnabled: boolean
  activeCell: number | null
  shots: Record<number, string>
  shooting: boolean
  countdown: number
  countVal: number
  flash: boolean
  editableIndices: number[]
  canArrangeTurns: boolean
  onCaptureCell: (cellIndex: number) => void
  onCaptureRemaining: () => void
  onRetakeOwnCell: (cellIndex: number) => void
  onSwapCells: (from: number, to: number) => void
  onToggleMic: () => void
  onSwitchCamera: () => void
  onStartEditing: () => void
  isMobile: boolean
  poseGuide?: ReactNode
  caption: string
}

function RemoteCallVideo({
  stream,
  className = 'h-full w-full object-cover',
}: {
  stream: MediaStream
  className?: string
}) {
  const ref = useRef<HTMLVideoElement>(null)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    el.playsInline = true
    el.setAttribute('playsinline', 'true')
    el.muted = true
    if (el.srcObject !== stream) {
      el.srcObject = stream
    }
    el.play().catch(() => {})
  }, [stream])

  return (
    <video
      ref={ref}
      autoPlay
      playsInline
      muted
      onLoadedMetadata={() => ref.current?.play().catch(() => {})}
      onCanPlay={() => ref.current?.play().catch(() => {})}
      className={className}
      style={{ transform: 'scaleX(-1)' }}
    />
  )
}

function RemotePeerFeed({
  peerConnected,
  webrtcState,
  remoteStream,
  remoteFallbackFrame,
  onReconnectPeer,
  compact = false,
}: {
  peerConnected: boolean
  webrtcState: 'idle' | 'connecting' | 'connected' | 'failed'
  remoteStream: MediaStream | null
  remoteFallbackFrame: string | null
  onReconnectPeer: () => void
  compact?: boolean
}) {
  if (remoteStream && webrtcState === 'connected') {
    return <RemoteCallVideo stream={remoteStream} />
  }

  if (remoteFallbackFrame) {
    return (
      <div className="relative h-full w-full">
        <img src={remoteFallbackFrame} alt="Bạn của bạn" className="h-full w-full object-cover" />
        {!compact && (
          <div className="absolute right-2.5 bottom-2.5 z-20 flex items-center gap-1.5">
            <span className="rounded-full bg-black/75 px-2.5 py-1 text-[10px] font-semibold text-[#f4ccd0]">
              Chế độ dự phòng
            </span>
            <button
              type="button"
              onClick={onReconnectPeer}
              className="inline-flex items-center gap-1 rounded-full bg-[#9e1a22] px-2.5 py-1 text-[10px] font-bold text-white"
            >
              <RefreshCw className="h-2.5 w-2.5" /> Thử P2P
            </button>
          </div>
        )}
      </div>
    )
  }

  if (remoteStream && webrtcState === 'connecting') {
    return (
      <div className="relative h-full w-full">
        <RemoteCallVideo stream={remoteStream} />
        {!compact && (
          <span className="pointer-events-none absolute right-2.5 bottom-2.5 z-20 rounded-full bg-black/75 px-2.5 py-1 text-[10px] font-semibold text-amber-200">
            Đang kết nối video...
          </span>
        )}
      </div>
    )
  }

  if (compact) {
    return (
      <div className="flex h-full w-full items-center justify-center p-1 text-center text-[10px] font-semibold text-white/80">
        {webrtcState === 'failed' ? 'Lỗi P2P' : 'Đang nối...'}
      </div>
    )
  }

  return (
    <div className="flex h-full w-full flex-col items-center justify-center gap-2.5 p-4 text-center">
      <div className="text-sm font-bold text-white">
        {!peerConnected
          ? 'Đang chờ bạn của bạn tham gia...'
          : webrtcState === 'failed'
            ? 'Không kết nối được video trực tiếp (có thể do mạng 4G/NAT).'
            : 'Đang kết nối video & âm thanh...'}
      </div>
      {peerConnected && (
        <button
          type="button"
          onClick={onReconnectPeer}
          className="inline-flex items-center gap-1.5 rounded-full bg-[#9e1a22] px-4 py-1.5 text-xs font-bold text-white transition hover:bg-white hover:text-[#171514]"
        >
          <RefreshCw className="h-3.5 w-3.5" /> Thử kết nối lại
        </button>
      )}
    </div>
  )
}

export function LiveCallStage({
  layout,
  role,
  peerConnected,
  webrtcState,
  localVideoRef,
  attachLocalVideo,
  mirrorLocal,
  remoteStream,
  remoteFallbackFrame,
  onReconnectPeer,
  hasAudio,
  micEnabled,
  peerMicEnabled,
  activeCell,
  shots,
  shooting,
  countdown,
  countVal,
  flash,
  editableIndices,
  canArrangeTurns,
  onCaptureCell,
  onCaptureRemaining,
  onRetakeOwnCell,
  onSwapCells,
  onToggleMic,
  onSwitchCamera,
  onStartEditing,
  isMobile,
  poseGuide,
  caption,
}: LiveCallStageProps) {
  const [showFullStripMobile, setShowFullStripMobile] = useState(false)
  const [dragFromCell, setDragFromCell] = useState<number | null>(null)
  const [dragOverCell, setDragOverCell] = useState<number | null>(null)
  const [mobileSwapMode, setMobileSwapMode] = useState(false)
  const [mobileSwapSource, setMobileSwapSource] = useState<number | null>(null)

  const total = cellCount(layout)
  const allIndices = Array.from({ length: total }, (_, i) => i)
  const takenCount = allIndices.filter((i) => Boolean(shots[i])).length
  const allDone = takenCount === total
  const instantCapture = countdown === 0
  const showShutter = instantCapture && (!allDone || shooting)
  const nextCell = activeCell ?? allIndices.find((i) => !shots[i]) ?? 0
  const isMyTurn = editableIndices.includes(nextCell)
  const footerPct = (FOOTER / layout.height) * 100

  const setLocalVideoNode = useCallback(
    (el: HTMLVideoElement | null) => {
      localVideoRef.current = el
      attachLocalVideo(el)
    },
    [attachLocalVideo, localVideoRef],
  )

  const localRoleLabel = role === 'host' ? 'Bạn (Chủ phòng)' : 'Bạn (Khách)'
  const peerRoleLabel = role === 'host' ? 'Bạn mời' : 'Chủ phòng'

  const hasRemoteVisual =
    Boolean(remoteFallbackFrame) || (Boolean(remoteStream) && webrtcState === 'connected')
  const showLocalPrimary = !hasRemoteVisual || isMyTurn
  const micLabel = hasAudio ? (micEnabled ? 'Tắt mic' : 'Bật mic') : 'Không có mic'
  const maxStripWidth = `min(100%, max(160px, calc((100dvh - 11rem) * ${(layout.width / layout.height).toFixed(4)} + 2.5rem)))`

  return (
    <div className="grid w-full gap-x-4 gap-y-3.5 md:grid-cols-[minmax(0,1fr)_220px] md:grid-rows-[auto_1fr] md:items-start lg:grid-cols-[minmax(0,1fr)_300px] lg:gap-x-6 lg:gap-y-4">
      {isMobile ? (
        <div className="flex w-full flex-col items-center gap-2.5">
          {!showFullStripMobile ? (
            <>
              {/* Always-On Video Theater (Primary Cam + Messenger PiP) */}
              <div className="silver-bezel w-full max-w-[min(28rem,calc(44dvh*4/3))] rounded-2xl p-2">
                <div className="relative aspect-[4/3] w-full overflow-hidden rounded-xl bg-[#1a1817] shadow-[inset_0_8px_22px_rgba(0,0,0,0.75)]">
                  {/* Main View: Local when posing / solo-waiting, or Remote stream/fallback */}
                  {showLocalPrimary ? (
                    <video
                      ref={setLocalVideoNode}
                      autoPlay
                      playsInline
                      muted
                      className="h-full w-full object-cover"
                      style={{ transform: mirrorLocal ? 'scaleX(-1)' : undefined }}
                    />
                  ) : (
                    <RemotePeerFeed
                      peerConnected={peerConnected}
                      webrtcState={webrtcState}
                      remoteStream={remoteStream}
                      remoteFallbackFrame={remoteFallbackFrame}
                      onReconnectPeer={onReconnectPeer}
                    />
                  )}

                  {/* PiP Floating Thumbnail for the other person */}
                  {(peerConnected || remoteStream || remoteFallbackFrame) && (
                    <div className="absolute right-2.5 bottom-2.5 z-20 w-20 overflow-hidden rounded-xl bg-black/80 shadow-lg ring-2 ring-white/85 sm:w-24">
                      <div className="aspect-[3/4] w-full">
                        {showLocalPrimary ? (
                          <RemotePeerFeed
                            peerConnected={peerConnected}
                            webrtcState={webrtcState}
                            remoteStream={remoteStream}
                            remoteFallbackFrame={remoteFallbackFrame}
                            onReconnectPeer={onReconnectPeer}
                            compact
                          />
                        ) : (
                          <video
                            ref={setLocalVideoNode}
                            autoPlay
                            playsInline
                            muted
                            className="h-full w-full object-cover"
                            style={{ transform: mirrorLocal ? 'scaleX(-1)' : undefined }}
                          />
                        )}
                      </div>
                      <span className="pointer-events-none absolute bottom-1 left-1 rounded bg-black/75 px-1.5 py-0.5 text-[9px] font-bold text-white">
                        {showLocalPrimary ? peerRoleLabel : 'Bạn'}
                      </span>
                    </div>
                  )}

                  {/* Live Turn & Progress Pill */}
                  {!allDone && (
                    <span
                      className={`pointer-events-none absolute top-2.5 left-2.5 z-20 inline-flex items-center gap-1.5 rounded-full bg-black/72 px-2.5 py-1 text-[11px] font-bold backdrop-blur-sm ${
                        isMyTurn ? 'text-white' : 'text-[#ffd84d]'
                      }`}
                    >
                      #{nextCell + 1}/{total} · {isMyTurn ? 'Lượt bạn' : 'Lượt bạn kia'}
                    </span>
                  )}

                  {/* View Full Strip Toggle */}
                  <button
                    type="button"
                    onClick={() => setShowFullStripMobile(true)}
                    aria-label="Xem khung ảnh"
                    title="Xem khung ảnh"
                    className="absolute top-2.5 right-2.5 z-20 inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-black/72 px-2.5 py-1 text-[11px] font-semibold text-white backdrop-blur-sm"
                  >
                    <LayoutGrid className="h-3 w-3 shrink-0" />
                    <span className="hidden sm:inline">Xem khung</span>
                    <span className="tabular-nums">{takenCount}/{total}</span>
                  </button>

                  {/* Mic mute status badge */}
                  {peerConnected && !peerMicEnabled && (
                    <span className="pointer-events-none absolute bottom-2.5 left-2.5 z-20 inline-flex items-center gap-1 rounded-full bg-black/75 px-2.5 py-1 text-[10px] font-semibold text-[#f4ccd0]">
                      <MicOff className="h-3 w-3" /> Bạn kia tắt mic
                    </span>
                  )}

                  {countVal > 0 && (
                    <div className="pointer-events-none absolute inset-0 z-30 grid place-items-center bg-black/25">
                      <span className="font-display text-7xl font-black tabular-nums text-white drop-shadow-[0_4px_24px_rgba(0,0,0,0.75)]">
                        {countVal}
                      </span>
                    </div>
                  )}

                  {flash && <div className="pointer-events-none absolute inset-0 z-40 bg-white" />}
                </div>
              </div>


              {/* Live Printing Strip Row + Touch Turn Swap */}
              <div className="w-full overflow-x-auto py-0.5 touch-pan-x">
                <div className="mx-auto flex w-max items-center gap-2 px-1">
                  {allIndices.map((i) => {
                    const mine = editableIndices.includes(i)
                    const isNext = !allDone && nextCell === i
                    const thumb = shots[i]
                    const isSwapPicked = mobileSwapSource === i

                    return (
                      <button
                        key={i}
                        type="button"
                        disabled={instantCapture && !thumb && !mobileSwapMode}
                        onClick={() => {
                          if (shooting) return
                          if (mobileSwapMode && canArrangeTurns) {
                            if (mobileSwapSource === null) {
                              setMobileSwapSource(i)
                            } else if (mobileSwapSource === i) {
                              setMobileSwapSource(null)
                            } else {
                              onSwapCells(mobileSwapSource, i)
                              setMobileSwapSource(null)
                              setMobileSwapMode(false)
                            }
                            return
                          }
                          if (mine) {
                            if (thumb) onRetakeOwnCell(i)
                            else if (!instantCapture) onCaptureCell(i)
                          }
                        }}
                        className={`relative h-14 w-14 shrink-0 overflow-hidden rounded-xl transition ${
                          isSwapPicked
                            ? 'bg-[#ffd84d]/25 text-[#ffd84d] ring-2 ring-[#ffd84d]'
                            : isNext
                              ? 'bg-[#9e1a22] ring-2 ring-white shadow-sm'
                              : thumb
                                ? 'bg-[#1a1817] ring-1 ring-white/45'
                                : mine
                                  ? 'bg-white/18 ring-1 ring-white/30'
                                  : 'bg-black/35 ring-1 ring-[#ffd84d]/40'
                        }`}
                      >
                        {thumb ? (
                          <>
                            <img src={thumb} alt="" className="h-full w-full object-cover" />
                            <span
                              className={`absolute right-1 bottom-1 rounded bg-black/80 px-1 text-[10px] font-bold tabular-nums ${
                                mine ? 'text-white' : 'text-[#ffd84d]'
                              }`}
                            >
                              #{i + 1}
                            </span>
                          </>
                        ) : (
                          <div
                            className={`flex h-full w-full flex-col items-center justify-center leading-tight ${
                              mine ? 'text-white' : 'text-[#ffd84d]'
                            }`}
                          >
                            <span className="text-xs font-bold tabular-nums">#{i + 1}</span>
                            <span className="text-[9px] font-semibold">{mine ? 'Bạn' : 'Bạn kia'}</span>
                          </div>
                        )}
                      </button>
                    )
                  })}
                </div>
              </div>

              {canArrangeTurns && !shooting && (
                <div className="flex flex-wrap items-center justify-center gap-2 text-[11px] font-semibold">
                  <button
                    type="button"
                    onClick={() => {
                      setMobileSwapMode((v) => !v)
                      setMobileSwapSource(null)
                    }}
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold transition ${
                      mobileSwapMode
                        ? 'bg-[#ffd84d] text-[#171514]'
                        : 'bg-white/85 text-[#171514]'
                    }`}
                  >
                    {mobileSwapMode
                      ? mobileSwapSource === null
                        ? 'Chọn ô 1'
                        : `Đổi ô #${mobileSwapSource + 1} với...`
                      : 'Đổi vị trí ô'}
                  </button>
                </div>
              )}
            </>
          ) : (
            /* Expanded Full Proportional Frame View on Mobile */
            <div className="flex w-full flex-col items-center gap-2.5">
              <div className="flex w-full max-w-md items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setShowFullStripMobile(false)}
                  aria-label="Quay lại màn hình gọi"
                  title="Quay lại màn hình gọi"
                  className="silver-panel inline-flex size-9 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-full text-xs font-bold text-[#171514] sm:h-auto sm:w-auto sm:px-3.5 sm:py-1.5"
                >
                  <Camera className="h-4 w-4 shrink-0 text-[#9e1a22] sm:h-3.5 sm:w-3.5" />
                  <span className="hidden sm:inline">Quay lại màn hình gọi</span>
                </button>

                {/* Keep local video stream attached silently in mini pill */}
                <div className="h-9 w-12 overflow-hidden rounded-lg bg-black ring-1 ring-white/40">
                  <video
                    ref={setLocalVideoNode}
                    autoPlay
                    playsInline
                    muted
                    className="h-full w-full object-cover"
                    style={{ transform: mirrorLocal ? 'scaleX(-1)' : undefined }}
                  />
                </div>
              </div>

              <div className="silver-bezel w-full max-w-[360px] rounded-2xl p-2.5">
                <div className="rounded-xl bg-[#1b1817] p-2 shadow-[inset_0_8px_22px_rgba(0,0,0,0.75)]">
                  <div
                    className="relative w-full overflow-hidden rounded-sm bg-white"
                    style={{ aspectRatio: `${layout.width} / ${layout.height}` }}
                  >
                    {layout.cells.map((cell, i) => {
                      const mine = editableIndices.includes(i)
                      const shot = shots[i]
                      const isNext = !allDone && nextCell === i
                      const isDragTarget = dragOverCell === i && dragFromCell !== i
                      const isSwapPicked = mobileSwapSource === i
                      return (
                        <div
                          key={i}
                          draggable={canArrangeTurns && !shooting}
                          onDragStart={() => setDragFromCell(i)}
                          onDragOver={(e) => {
                            if (!canArrangeTurns || shooting) return
                            e.preventDefault()
                            if (dragOverCell !== i) setDragOverCell(i)
                          }}
                          onDragLeave={() => {
                            if (dragOverCell === i) setDragOverCell(null)
                          }}
                          onDrop={(e) => {
                            e.preventDefault()
                            if (canArrangeTurns && !shooting && dragFromCell !== null && dragFromCell !== i) {
                              onSwapCells(dragFromCell, i)
                            }
                            setDragFromCell(null)
                            setDragOverCell(null)
                          }}
                          onDragEnd={() => {
                            setDragFromCell(null)
                            setDragOverCell(null)
                          }}
                          onClick={() => {
                            if (!mobileSwapMode || !canArrangeTurns || shooting) return
                            if (mobileSwapSource === null) setMobileSwapSource(i)
                            else if (mobileSwapSource === i) setMobileSwapSource(null)
                            else {
                              onSwapCells(mobileSwapSource, i)
                              setMobileSwapSource(null)
                              setMobileSwapMode(false)
                            }
                          }}
                          className={`absolute overflow-hidden rounded bg-[#23201e] select-none ${
                            isDragTarget || isSwapPicked
                              ? 'z-30 ring-2 ring-[#ffd84d]'
                              : isNext
                                ? 'z-20 ring-2 ring-[#ff4655]'
                                : 'z-10'
                          }`}
                          style={{
                            left: `${(cell.x / layout.width) * 100}%`,
                            top: `${(cell.y / layout.height) * 100}%`,
                            width: `${(cell.w / layout.width) * 100}%`,
                            height: `${(cell.h / layout.height) * 100}%`,
                          }}
                        >
                          {shot ? (
                            <>
                              <img src={shot} alt={`Ô ${i + 1}`} className="h-full w-full object-cover" />
                              <span
                                className={`pointer-events-none absolute top-1 left-1 rounded bg-black/75 px-1.5 py-0.5 text-[10px] font-bold ${
                                  mine ? 'text-white' : 'text-[#ffd84d]'
                                }`}
                              >
                                #{i + 1}
                              </span>
                              {mine && (
                                <button
                                  type="button"
                                  disabled={shooting}
                                  onClick={(e) => {
                                    e.stopPropagation()
                                    onRetakeOwnCell(i)
                                  }}
                                  aria-label={`Chụp lại ô ${i + 1}`}
                                  title="Chụp lại"
                                  className="absolute right-1 bottom-1 grid size-7 place-items-center rounded-full bg-black/80 text-white"
                                >
                                  <RotateCcw className="h-3 w-3" />
                                </button>
                              )}
                            </>
                          ) : (
                            <div
                              className={`flex h-full w-full flex-col items-center justify-center ${
                                mine ? 'text-white' : 'text-[#ffd84d]'
                              }`}
                            >
                              <span className="text-sm font-bold">#{i + 1}</span>
                              <span className="text-[10px] font-semibold">
                                {mine ? 'Lượt bạn' : 'Lượt bạn kia'}
                              </span>
                            </div>
                          )}
                        </div>
                      )
                    })}
                    <div
                      className="pointer-events-none absolute inset-x-0 bottom-0 flex items-center justify-center text-xs font-extrabold uppercase text-[#171514]"
                      style={{ height: `${footerPct}%` }}
                    >
                      <StripCaption caption={caption} />
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="silver-bezel rounded-2xl p-2.5 lg:p-3">
          <div className="grid gap-2.5 rounded-xl bg-[#161413] p-2.5 shadow-[inset_0_8px_24px_rgba(0,0,0,0.8)] sm:grid-cols-2 lg:gap-3 lg:p-3">
            {/* Local Participant Video */}
            <div
              className={`relative aspect-[4/3] overflow-hidden rounded-xl bg-[#23201e] transition ${
                !allDone && isMyTurn ? 'ring-2 ring-[#ff4655] ring-offset-2 ring-offset-[#161413]' : 'ring-1 ring-white/12'
              }`}
            >
              <video
                ref={setLocalVideoNode}
                autoPlay
                playsInline
                muted
                className="h-full w-full object-cover"
                style={{ transform: mirrorLocal ? 'scaleX(-1)' : undefined }}
              />
              <div className="pointer-events-none absolute top-2.5 left-2.5 flex items-center gap-1.5 rounded-full bg-black/72 px-2.5 py-1 text-[11px] font-bold text-white backdrop-blur-sm">
                <span>{localRoleLabel}</span>
                {!micEnabled && <MicOff className="h-3 w-3 text-[#f4ccd0]" />}
              </div>
              {!allDone && isMyTurn && (
                <span className="pointer-events-none absolute right-2.5 bottom-2.5 rounded-full bg-[#9e1a22] px-2.5 py-0.5 text-[11px] font-bold text-white">
                  Lượt ô #{nextCell + 1}
                </span>
              )}
              {isMyTurn && countVal > 0 && (
                <div className="pointer-events-none absolute inset-0 z-30 grid place-items-center bg-black/25">
                  <span className="font-display text-7xl font-black tabular-nums text-white drop-shadow-[0_4px_24px_rgba(0,0,0,0.75)]">
                    {countVal}
                  </span>
                </div>
              )}
              {isMyTurn && flash && <div className="pointer-events-none absolute inset-0 z-40 bg-white" />}
            </div>

            {/* Remote Friend Video / Waiting Invite Card */}
            <div
              className={`relative aspect-[4/3] overflow-hidden rounded-xl bg-[#23201e] transition ${
                !allDone && !isMyTurn ? 'ring-2 ring-[#ff4655] ring-offset-2 ring-offset-[#161413]' : 'ring-1 ring-white/12'
              }`}
            >
              <RemotePeerFeed
                peerConnected={peerConnected}
                webrtcState={webrtcState}
                remoteStream={remoteStream}
                remoteFallbackFrame={remoteFallbackFrame}
                onReconnectPeer={onReconnectPeer}
              />

              <div className="pointer-events-none absolute top-2.5 left-2.5 flex items-center gap-1.5 rounded-full bg-black/72 px-2.5 py-1 text-[11px] font-bold text-[#ffd84d] backdrop-blur-sm">
                <span>{peerRoleLabel}</span>
                {peerConnected && !peerMicEnabled && <MicOff className="h-3 w-3 text-[#f4ccd0]" />}
              </div>

              {!allDone && !isMyTurn && (
                <span className="pointer-events-none absolute right-2.5 bottom-2.5 rounded-full bg-[#9e1a22] px-2.5 py-0.5 text-[11px] font-bold text-[#ffd84d]">
                  Lượt ô #{nextCell + 1}
                </span>
              )}

              {!isMyTurn && countVal > 0 && (
                <div className="pointer-events-none absolute inset-0 z-30 grid place-items-center bg-black/25">
                  <span className="font-display text-7xl font-black tabular-nums text-white drop-shadow-[0_4px_24px_rgba(0,0,0,0.75)]">
                    {countVal}
                  </span>
                </div>
              )}
              {!isMyTurn && flash && <div className="pointer-events-none absolute inset-0 z-40 bg-white" />}
            </div>
          </div>
        </div>

      )}

      <div
        role="region"
        aria-label="Điều khiển chụp"
        className="silver-panel fixed inset-x-0 bottom-0 z-30 grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-2 gap-y-2.5 rounded-t-2xl border-t border-black/15 px-3 pt-2.5 pb-[max(0.75rem,env(safe-area-inset-bottom))] md:static md:z-auto md:col-start-1 md:row-start-2 md:grid-cols-[minmax(0,1fr)_auto] md:gap-x-4 md:rounded-2xl md:border-none md:p-3 lg:p-3.5"
      >
        <div
          className={`col-start-1 row-start-1 flex items-center gap-2 ${
            allDone ? 'md:row-span-2 md:self-center' : 'md:self-end'
          }`}
        >
          <button
            type="button"
            disabled={!hasAudio}
            onClick={onToggleMic}
            aria-label={micLabel}
            title={micLabel}
            className={`grid size-11 shrink-0 place-items-center rounded-full ring-1 ring-black/12 transition disabled:opacity-45 ${
              micEnabled ? 'bg-white text-[#9e1a22]' : 'bg-[#9e1a22] text-white'
            }`}
          >
            {micEnabled ? <Mic className="size-4" /> : <MicOff className="size-4" />}
          </button>
          <button
            type="button"
            onClick={onSwitchCamera}
            aria-label="Đổi camera"
            title="Đổi camera"
            className="grid size-11 shrink-0 place-items-center rounded-full bg-white text-[#171514] ring-1 ring-black/12 transition hover:bg-white/80"
          >
            <SwitchCamera className="size-4" />
          </button>
        </div>

        <div
          className={`col-span-2 row-start-2 flex flex-wrap items-center gap-2 ${
            showShutter
              ? 'justify-center py-1'
              : allDone
                ? 'justify-end md:col-span-1 md:col-start-2 md:row-span-2 md:self-center md:justify-self-end'
                : 'md:col-span-1 md:col-start-1 md:self-start'
          }`}
        >
          {showShutter ? (
            <ShutterButton disabled={shooting} onClick={() => onCaptureCell(nextCell)} />
          ) : !allDone ? (
            <>
              <button
                type="button"
                disabled={shooting}
                onClick={onCaptureRemaining}
                className="inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-full bg-[#9e1a22] px-3 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-[#171514] disabled:opacity-50 sm:px-4 sm:text-sm md:flex-none"
              >
                <Play className="size-3.5 shrink-0" />
                <span>{shooting ? 'Đang chụp...' : 'Chụp tự động'}</span>
              </button>
              <button
                type="button"
                disabled={shooting}
                onClick={() => onCaptureCell(nextCell)}
                className="inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-full bg-[#171514] px-3 py-2 text-xs font-bold text-white transition hover:bg-[#332e2a] disabled:opacity-50 sm:px-4 sm:text-sm md:flex-none"
              >
                <Camera className="size-4 shrink-0" />
                <span>Chụp thủ công</span>
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={onStartEditing}
              aria-label="Chỉnh sửa và xuất ảnh"
              title="Chỉnh sửa và xuất ảnh"
              className="inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-full bg-[#9e1a22] px-5 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-[#171514] md:flex-none"
            >
              <span>Chỉnh sửa & xuất ảnh</span>
              <ArrowRight className="size-4 shrink-0" />
            </button>
          )}
        </div>

        {!allDone && (
          <div className={`col-start-2 row-start-1 min-w-0 justify-self-end ${showShutter ? '' : 'md:row-span-2'}`}>
            {poseGuide}
          </div>
        )}
      </div>

      {!isMobile && (
        <div className="flex flex-col items-center gap-4 md:sticky md:top-20 md:col-start-2 md:row-span-2 md:row-start-1">
          <div
            className="silver-bezel w-full rounded-2xl p-2 lg:p-2.5"
            style={{ maxWidth: maxStripWidth }}
          >
            <div className="rounded-xl bg-[#1b1817] p-2 shadow-[inset_0_8px_22px_rgba(0,0,0,0.75)] lg:p-2.5">
              <div
                className="relative w-full overflow-hidden rounded-sm bg-white"
                style={{ aspectRatio: `${layout.width} / ${layout.height}` }}
              >
                {layout.cells.map((cell, i) => {
                  const mine = editableIndices.includes(i)
                  const shot = shots[i]
                  const isNext = !allDone && nextCell === i
                  const isDragTarget = dragOverCell === i && dragFromCell !== i

                  return (
                    <div
                      key={i}
                      draggable={canArrangeTurns && !shooting}
                      onDragStart={() => setDragFromCell(i)}
                      onDragOver={(e) => {
                        if (!canArrangeTurns || shooting) return
                        e.preventDefault()
                        if (dragOverCell !== i) setDragOverCell(i)
                      }}
                      onDragLeave={() => {
                        if (dragOverCell === i) setDragOverCell(null)
                      }}
                      onDrop={(e) => {
                        e.preventDefault()
                        if (canArrangeTurns && !shooting && dragFromCell !== null && dragFromCell !== i) {
                          onSwapCells(dragFromCell, i)
                        }
                        setDragFromCell(null)
                        setDragOverCell(null)
                      }}
                      onDragEnd={() => {
                        setDragFromCell(null)
                        setDragOverCell(null)
                      }}
                      className={`absolute overflow-hidden rounded bg-[#24211f] select-none transition ${
                        canArrangeTurns && !shooting ? 'cursor-grab active:cursor-grabbing' : ''
                      } ${
                        isDragTarget
                          ? 'z-30 ring-2 ring-[#ffd84d] ring-offset-1 ring-offset-white'
                          : isNext
                            ? 'z-20 ring-2 ring-[#ff4655]'
                            : 'z-10'
                      }`}
                      style={{
                        left: `${(cell.x / layout.width) * 100}%`,
                        top: `${(cell.y / layout.height) * 100}%`,
                        width: `${(cell.w / layout.width) * 100}%`,
                        height: `${(cell.h / layout.height) * 100}%`,
                      }}
                    >
                      {shot ? (
                        <>
                          <img
                            src={shot}
                            alt={`Ô ${i + 1}`}
                            draggable={false}
                            className="h-full w-full object-cover"
                          />
                          <span
                            className={`pointer-events-none absolute top-1.5 left-1.5 z-20 rounded bg-black/75 px-1.5 py-0.5 text-[10px] font-bold ${
                              mine ? 'text-white' : 'text-[#ffd84d]'
                            }`}
                          >
                            #{i + 1}
                          </span>
                          {mine && (
                            <button
                              type="button"
                              disabled={shooting}
                              onClick={() => onRetakeOwnCell(i)}
                              aria-label={`Chụp lại ô ${i + 1}`}
                              title="Chụp lại"
                              className="absolute right-1.5 bottom-1.5 z-20 grid size-7 place-items-center rounded-full bg-black/80 text-white transition hover:bg-[#9e1a22]"
                            >
                              <RotateCcw className="h-3 w-3" />
                            </button>
                          )}
                        </>
                      ) : (
                        <div
                          role={instantCapture ? undefined : 'button'}
                          tabIndex={instantCapture || shooting ? undefined : 0}
                          onClick={() => {
                            if (!instantCapture && !shooting) onCaptureCell(i)
                          }}
                          onKeyDown={(e) => {
                            if (!instantCapture && !shooting && (e.key === 'Enter' || e.key === ' ')) {
                              e.preventDefault()
                              onCaptureCell(i)
                            }
                          }}
                          className={`flex h-full w-full flex-col items-center justify-center gap-0.5 transition ${instantCapture ? '' : 'hover:bg-[#2f2b28]'} ${
                            mine ? 'text-white' : 'text-[#ffd84d]'
                          }`}
                        >
                          <span className="text-sm font-bold tabular-nums">#{i + 1}</span>
                          <span className="text-[10px] font-semibold">
                            {mine ? (instantCapture ? 'Lượt bạn' : 'Lượt bạn · Bấm chụp') : 'Lượt bạn kia'}
                          </span>
                        </div>
                      )}
                    </div>
                  )
                })}
                <div
                  className="pointer-events-none absolute inset-x-0 bottom-0 flex items-center justify-center px-2 text-center text-xs font-extrabold uppercase text-[#171514]"
                  style={{ height: `${footerPct}%` }}
                >
                  <StripCaption caption={caption} />
                </div>
              </div>
            </div>
          </div>

          {canArrangeTurns && (
            <p className="text-center text-xs font-semibold text-[#f4ccd0]">
              Kéo thả giữa các ô để đổi vị trí
            </p>
          )}
        </div>
      )}
    </div>
  )
}
