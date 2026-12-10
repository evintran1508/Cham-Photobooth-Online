import {
  Camera,
  LayoutGrid,
  Mic,
  MicOff,
  Play,
  RefreshCw,
  RotateCcw,
  Sparkles,
  SwitchCamera,
  Volume2,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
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
  remoteVolume: number
  activeCell: number | null
  shots: Record<number, string>
  shooting: boolean
  countVal: number
  flash: boolean
  editableIndices: number[]
  canArrangeTurns: boolean
  outgoingRetakeCell: number | null
  onCaptureCell: (cellIndex: number) => void
  onCaptureRemaining: () => void
  onRetakeOwnCell: (cellIndex: number) => void
  onRequestPeerRetake: (cellIndex: number) => void
  onSwapCells: (from: number, to: number) => void
  onToggleMic: () => void
  onSwitchCamera: () => void
  onStartEditing: () => void
  poseUrl?: string | null
  isMobile: boolean
  caption: string
}

function RemoteCallVideo({
  stream,
  volume,
  className = 'h-full w-full object-cover',
}: {
  stream: MediaStream
  volume: number
  className?: string
}) {
  const ref = useRef<HTMLVideoElement>(null)
  const [audioBlocked, setAudioBlocked] = useState(false)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    el.playsInline = true
    el.setAttribute('playsinline', 'true')
    el.muted = volume <= 0
    el.volume = Math.max(0, Math.min(1, volume))
    if (el.srcObject !== stream) {
      el.srcObject = stream
    }
    el.play()
      .then(() => setAudioBlocked(false))
      .catch(() => {
        el.muted = true
        el.play().catch(() => {})
        setAudioBlocked(true)
      })
  }, [stream, volume])

  const unlockSpeaker = () => {
    const el = ref.current
    if (!el) return
    el.muted = false
    el.play()
      .then(() => setAudioBlocked(false))
      .catch(() => {})
  }

  return (
    <div className="relative h-full w-full">
      <video
        ref={ref}
        autoPlay
        playsInline
        onLoadedMetadata={() => ref.current?.play().catch(() => {})}
        onCanPlay={() => ref.current?.play().catch(() => {})}
        className={className}
        style={{ transform: 'scaleX(-1)' }}
      />
      {audioBlocked && (
        <button
          type="button"
          onClick={unlockSpeaker}
          className="absolute top-2.5 right-2.5 z-30 inline-flex items-center gap-1 rounded-full bg-[#9e1a22] px-3 py-1 text-[11px] font-bold text-white shadow-md"
        >
          <Volume2 className="h-3.5 w-3.5" /> Bật loa
        </button>
      )}
    </div>
  )
}

function RemotePeerFeed({
  peerConnected,
  webrtcState,
  remoteStream,
  remoteFallbackFrame,
  remoteVolume,
  onReconnectPeer,
  compact = false,
}: {
  peerConnected: boolean
  webrtcState: 'idle' | 'connecting' | 'connected' | 'failed'
  remoteStream: MediaStream | null
  remoteFallbackFrame: string | null
  remoteVolume: number
  onReconnectPeer: () => void
  compact?: boolean
}) {
  if (remoteStream && webrtcState === 'connected') {
    return <RemoteCallVideo stream={remoteStream} volume={remoteVolume} />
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
        <RemoteCallVideo stream={remoteStream} volume={remoteVolume} />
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
  remoteVolume,
  activeCell,
  shots,
  shooting,
  countVal,
  flash,
  editableIndices,
  canArrangeTurns,
  outgoingRetakeCell,
  onCaptureCell,
  onCaptureRemaining,
  onRetakeOwnCell,
  onRequestPeerRetake,
  onSwapCells,
  onToggleMic,
  onSwitchCamera,
  onStartEditing,
  poseUrl,
  isMobile,
  caption,
}: LiveCallStageProps) {
  const [showFullStripMobile, setShowFullStripMobile] = useState(false)
  const [selectedMobilePeerCell, setSelectedMobilePeerCell] = useState<number | null>(null)
  const [dragFromCell, setDragFromCell] = useState<number | null>(null)
  const [dragOverCell, setDragOverCell] = useState<number | null>(null)
  const [mobileSwapMode, setMobileSwapMode] = useState(false)
  const [mobileSwapSource, setMobileSwapSource] = useState<number | null>(null)

  const total = cellCount(layout)
  const allIndices = Array.from({ length: total }, (_, i) => i)
  const takenCount = allIndices.filter((i) => Boolean(shots[i])).length
  const allDone = takenCount === total
  const nextCell = activeCell ?? allIndices.find((i) => !shots[i]) ?? 0
  const isMyTurn = editableIndices.includes(nextCell)
  const footerPct = (FOOTER / layout.height) * 100

  const setLocalVideoNode = (el: HTMLVideoElement | null) => {
    localVideoRef.current = el
    attachLocalVideo(el)
  }

  const localRoleLabel = role === 'host' ? 'Bạn (Chủ phòng)' : 'Bạn (Khách)'
  const peerRoleLabel = role === 'host' ? 'Bạn mời' : 'Chủ phòng'

  // Mobile Messenger/Zalo-style always-on video call layout
  if (isMobile) {
    const hasRemoteVisual =
      Boolean(remoteFallbackFrame) || (Boolean(remoteStream) && webrtcState === 'connected')
    const showLocalPrimary = !hasRemoteVisual || (shooting && isMyTurn) || isMyTurn

    return (
      <div className="flex w-full flex-col items-center gap-2.5">
        {!showFullStripMobile ? (
          <>
            {/* Always-On Video Theater (Primary Cam + Messenger PiP) */}
            <div className="silver-bezel w-full max-w-md rounded-2xl p-2">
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
                    remoteVolume={remoteVolume}
                    onReconnectPeer={onReconnectPeer}
                  />
                )}

                {/* PiP Floating Thumbnail for the other person */}
                {(peerConnected || remoteStream || remoteFallbackFrame) && (
                  <div className="absolute right-2.5 bottom-2.5 z-20 w-24 overflow-hidden rounded-xl bg-black/80 shadow-lg ring-2 ring-white/85">
                    <div className="aspect-[3/4] w-full">
                      {showLocalPrimary ? (
                        <RemotePeerFeed
                          peerConnected={peerConnected}
                          webrtcState={webrtcState}
                          remoteStream={remoteStream}
                          remoteFallbackFrame={remoteFallbackFrame}
                          remoteVolume={remoteVolume}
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
                <span
                  className={`pointer-events-none absolute top-2.5 left-2.5 z-20 inline-flex items-center gap-1.5 rounded-full bg-black/72 px-2.5 py-1 text-[11px] font-bold backdrop-blur-sm ${
                    allDone || isMyTurn ? 'text-white' : 'text-[#ffd84d]'
                  }`}
                >
                  {allDone
                    ? `Đủ ${total}/${total} ô`
                    : `Ô #${nextCell + 1}/${total} · ${isMyTurn ? 'Lượt bạn' : 'Lượt bạn kia'}`}
                </span>

                {/* View Full Strip Toggle */}
                <button
                  type="button"
                  onClick={() => setShowFullStripMobile(true)}
                  className="absolute top-2.5 right-2.5 z-20 inline-flex items-center gap-1 rounded-full bg-black/72 px-2.5 py-1 text-[11px] font-semibold text-white backdrop-blur-sm"
                >
                  <LayoutGrid className="h-3 w-3" /> Xem khung ({takenCount}/{total})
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

            {poseUrl && (
              <img
                src={poseUrl}
                alt=""
                className="mx-auto block max-h-[18dvh] w-auto max-w-full rounded-xl shadow-[0_10px_22px_rgba(0,0,0,0.4)]"
              />
            )}

            {/* Live Printing Strip Row + Touch Turn Swap */}
            <div className="flex w-full items-center justify-center gap-2 overflow-x-auto py-0.5">
              {allIndices.map((i) => {
                const mine = editableIndices.includes(i)
                const isNext = !allDone && nextCell === i
                const thumb = shots[i]
                const awaitingPeer = outgoingRetakeCell === i
                const isSwapPicked = mobileSwapSource === i

                return (
                  <button
                    key={i}
                    type="button"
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
                        else onCaptureCell(i)
                      } else if (thumb) {
                        setSelectedMobilePeerCell((prev) => (prev === i ? null : i))
                      }
                    }}
                    className={`relative h-14 w-14 shrink-0 overflow-hidden rounded-xl transition ${
                      isSwapPicked
                        ? 'bg-[#ffd84d]/25 text-[#ffd84d] ring-2 ring-[#ffd84d]'
                        : isNext
                          ? 'bg-[#9e1a22] ring-2 ring-white shadow-sm'
                          : selectedMobilePeerCell === i
                            ? 'ring-2 ring-[#ffd84d]'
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
                        {awaitingPeer && (
                          <span className="absolute inset-x-0 top-0 bg-[#9e1a22] py-0.5 text-[9px] font-bold text-white">
                            Chờ lại
                          </span>
                        )}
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

            <div className="flex flex-wrap items-center justify-center gap-2 text-[11px] font-semibold">
              <span className="text-white">Trắng: Lượt bạn</span>
              <span className="text-[#ffd84d]">Vàng: Lượt bạn kia</span>
              {canArrangeTurns && !shooting && (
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
              )}
            </div>

            {selectedMobilePeerCell !== null && shots[selectedMobilePeerCell] && (
              <div className="silver-panel flex w-full max-w-md items-center justify-between gap-2 rounded-xl px-3 py-2 text-xs">
                <span className="font-semibold text-[#171514]">
                  Ảnh ô #{selectedMobilePeerCell + 1} của bạn kia
                </span>
                <button
                  type="button"
                  disabled={shooting || outgoingRetakeCell === selectedMobilePeerCell}
                  onClick={() => {
                    onRequestPeerRetake(selectedMobilePeerCell)
                    setSelectedMobilePeerCell(null)
                  }}
                  className="inline-flex items-center gap-1 rounded-full bg-[#9e1a22] px-3 py-1 font-bold text-white disabled:opacity-50"
                >
                  <RefreshCw className="h-3 w-3" /> Yêu cầu chụp lại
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
                className="silver-panel inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold text-[#171514]"
              >
                <Camera className="h-3.5 w-3.5 text-[#9e1a22]" /> Quay lại màn hình gọi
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
                    const awaitingPeer = outgoingRetakeCell === i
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
                            {mine ? (
                              <button
                                type="button"
                                disabled={shooting}
                                onClick={(e) => {
                                  e.stopPropagation()
                                  onRetakeOwnCell(i)
                                }}
                                className="absolute right-1 bottom-1 inline-flex items-center gap-1 rounded-full bg-black/80 px-2 py-0.5 text-[10px] font-semibold text-white"
                              >
                                <RotateCcw className="h-2.5 w-2.5" /> Chụp lại
                              </button>
                            ) : (
                              <button
                                type="button"
                                disabled={shooting || awaitingPeer}
                                onClick={(e) => {
                                  e.stopPropagation()
                                  onRequestPeerRetake(i)
                                }}
                                className="absolute right-1 bottom-1 inline-flex items-center gap-1 rounded-full bg-[#9e1a22]/90 px-2 py-0.5 text-[10px] font-semibold text-[#ffd84d] disabled:opacity-60"
                              >
                                <RefreshCw className="h-2.5 w-2.5" />
                                {awaitingPeer ? 'Đã nhờ...' : 'Nhờ chụp lại'}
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
                    {caption || 'SNAPORA · MEMORIES'}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Mobile Bottom Safe-Area Call & Shutter Bar */}
        <div className="silver-panel fixed inset-x-0 bottom-0 z-30 flex items-center gap-2 rounded-t-2xl border-t border-black/15 px-3 pt-2.5 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-[0_-10px_28px_rgba(0,0,0,0.38)]">
          <button
            type="button"
            disabled={!hasAudio}
            onClick={onToggleMic}
            aria-label={micEnabled ? 'Tắt mic' : 'Bật mic'}
            className={`grid h-11 w-11 shrink-0 place-items-center rounded-full ring-1 ring-black/12 transition disabled:opacity-45 ${
              micEnabled
                ? 'bg-white text-[#171514]'
                : 'bg-[#9e1a22] text-white'
            }`}
          >
            {micEnabled ? <Mic className="h-4 w-4" /> : <MicOff className="h-4 w-4" />}
          </button>

          <button
            type="button"
            onClick={onSwitchCamera}
            aria-label="Đổi camera"
            className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-white text-[#171514] ring-1 ring-black/12"
          >
            <SwitchCamera className="h-4 w-4" />
          </button>

          {!allDone ? (
            <>
              <button
                type="button"
                disabled={shooting}
                onClick={() => onCaptureCell(nextCell)}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-full bg-[#9e1a22] px-4 py-3 text-sm font-bold text-white shadow-sm disabled:opacity-50"
              >
                <Camera className="h-4 w-4" />
                {shooting ? 'Đang chụp...' : `Chụp ô #${nextCell + 1}`}
              </button>

              <button
                type="button"
                disabled={shooting}
                onClick={onCaptureRemaining}
                className="inline-flex shrink-0 items-center justify-center gap-1 rounded-full bg-[#171514] px-3.5 py-3 text-xs font-bold text-white disabled:opacity-50"
              >
                <Play className="h-3.5 w-3.5" /> Hết
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={onStartEditing}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-full bg-[#9e1a22] px-4 py-3 text-sm font-bold text-white shadow-sm"
            >
              <Sparkles className="h-4 w-4" /> Chỉnh sửa & xuất ảnh
            </button>
          )}
        </div>
      </div>
    )
  }

  // Desktop Always-On Video Call Theater + Live Printing Strip
  return (
    <div className="grid w-full gap-6 lg:grid-cols-[minmax(0,1fr)_310px] lg:items-start">
      {/* Left: Messenger/Zalo 2-Person Live Video Call + Bottom Call Dock */}
      <div className="space-y-4">
        <div className="silver-bezel rounded-2xl p-3">
          <div className="grid gap-3 rounded-xl bg-[#161413] p-3 shadow-[inset_0_8px_24px_rgba(0,0,0,0.8)] sm:grid-cols-2">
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
                remoteVolume={remoteVolume}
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

        {/* Desktop Messenger-Style Call & Capture Control Dock */}
        <div className="silver-panel flex flex-wrap items-center justify-between gap-2.5 rounded-2xl p-3.5">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={!hasAudio}
              onClick={onToggleMic}
              className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-bold ring-1 ring-black/10 transition disabled:opacity-45 ${
                micEnabled
                  ? 'bg-white text-[#171514] hover:bg-white/90'
                  : 'bg-[#9e1a22] text-white'
              }`}
            >
              {micEnabled ? <Mic className="h-3.5 w-3.5 text-[#9e1a22]" /> : <MicOff className="h-3.5 w-3.5" />}
              {hasAudio ? (micEnabled ? 'Mic đang bật' : 'Đã tắt mic') : 'Không có mic'}
            </button>

            <button
              type="button"
              onClick={onSwitchCamera}
              className="inline-flex items-center gap-1.5 rounded-full bg-white/85 px-3.5 py-2 text-xs font-semibold text-[#171514] ring-1 ring-black/10 transition hover:bg-white"
            >
              <SwitchCamera className="h-3.5 w-3.5" /> Đổi cam
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!allDone ? (
              <>
                <button
                  type="button"
                  disabled={shooting}
                  onClick={() => onCaptureCell(nextCell)}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#9e1a22] px-5 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-[#171514] disabled:opacity-50"
                >
                  <Camera className="h-4 w-4" />
                  {shooting
                    ? 'Đang chụp...'
                    : `Chụp ô #${nextCell + 1} (${isMyTurn ? 'Lượt bạn' : 'Lượt bạn kia'})`}
                </button>
                <button
                  type="button"
                  disabled={shooting}
                  onClick={onCaptureRemaining}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#171514] px-4 py-2.5 text-xs font-bold text-white transition hover:bg-[#332e2a] disabled:opacity-50"
                >
                  <Play className="h-3.5 w-3.5" /> Chụp tự động {total - takenCount} ô
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={onStartEditing}
                className="inline-flex items-center gap-2 rounded-full bg-[#9e1a22] px-6 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-[#171514]"
              >
                <Sparkles className="h-4 w-4" /> Vào chỉnh sửa & xuất ảnh
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Right Column: Live Printing Photostrip + Bare Pose Guide */}
      <div className="flex flex-col items-center gap-4 lg:sticky lg:top-20">
        <div className="silver-bezel w-full max-w-[310px] rounded-2xl p-2.5">
          <div className="rounded-xl bg-[#1b1817] p-2.5 shadow-[inset_0_8px_22px_rgba(0,0,0,0.75)]">
            <div
              className="relative w-full overflow-hidden rounded-sm bg-white"
              style={{ aspectRatio: `${layout.width} / ${layout.height}` }}
            >
              {layout.cells.map((cell, i) => {
                const mine = editableIndices.includes(i)
                const shot = shots[i]
                const isNext = !allDone && nextCell === i
                const awaitingPeer = outgoingRetakeCell === i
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
                        {mine ? (
                          <button
                            type="button"
                            disabled={shooting}
                            onClick={() => onRetakeOwnCell(i)}
                            className="absolute right-1.5 bottom-1.5 z-20 inline-flex items-center gap-1 rounded-full bg-black/80 px-2 py-0.5 text-[10px] font-semibold text-white transition hover:bg-[#9e1a22]"
                          >
                            <RotateCcw className="h-2.5 w-2.5" /> Chụp lại
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={shooting || awaitingPeer}
                            onClick={() => onRequestPeerRetake(i)}
                            className="absolute right-1.5 bottom-1.5 z-20 inline-flex items-center gap-1 rounded-full bg-[#9e1a22]/90 px-2 py-0.5 text-[10px] font-semibold text-[#ffd84d] transition hover:bg-[#171514] disabled:opacity-60"
                          >
                            <RefreshCw className="h-2.5 w-2.5" />
                            {awaitingPeer ? 'Đã nhờ...' : 'Yêu cầu chụp lại'}
                          </button>
                        )}
                      </>
                    ) : (
                      <div
                        role="button"
                        tabIndex={shooting ? -1 : 0}
                        onClick={() => {
                          if (!shooting) onCaptureCell(i)
                        }}
                        onKeyDown={(e) => {
                          if ((e.key === 'Enter' || e.key === ' ') && !shooting) {
                            e.preventDefault()
                            onCaptureCell(i)
                          }
                        }}
                        className={`flex h-full w-full flex-col items-center justify-center gap-0.5 transition hover:bg-[#2f2b28] ${
                          mine ? 'text-white' : 'text-[#ffd84d]'
                        }`}
                      >
                        <span className="text-sm font-bold tabular-nums">#{i + 1}</span>
                        <span className="text-[10px] font-semibold">
                          {mine ? 'Lượt bạn · Bấm chụp' : 'Lượt bạn kia'}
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
                {caption || 'SNAPORA · MEMORIES'}
              </div>
            </div>
          </div>
        </div>

        <p className="text-center text-xs font-semibold text-[#f4ccd0]">
          {canArrangeTurns
            ? 'Kéo thả giữa các ô để đổi vị trí · Trắng: Lượt bạn · Vàng: Bạn kia'
            : 'Chữ trắng: Lượt bạn · Chữ vàng: Lượt bạn kia'}
        </p>

        {poseUrl && (
          <img
            src={poseUrl}
            alt=""
            className="h-auto w-full max-w-[310px] rounded-xl shadow-[0_14px_30px_rgba(0,0,0,0.42)]"
          />
        )}
      </div>
    </div>
  )
}
