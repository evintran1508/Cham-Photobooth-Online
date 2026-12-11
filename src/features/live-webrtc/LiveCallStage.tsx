import {
  ArrowRight,
  Camera,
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
import { cellCount, cellPositionPercent, FOOTER, type Layout } from '../../lib/layouts'
import { CaptureDock } from '../camera/CaptureDock'
import { CaptureResults } from '../camera/CaptureResults'
import { MobileTurnOrder } from './MobileTurnOrder'
import { useMobileTurnDrag } from './useMobileTurnDrag'
import { MobileCapturePreview } from '../camera/MobileCapturePreview'
import type { LiveRole } from './useLiveRoom'

interface LiveCallStageProps {
  layout: Layout
  role: LiveRole | null
  split: boolean
  peerConnected: boolean
  webrtcState: 'idle' | 'connecting' | 'connected' | 'failed'
  localVideoRef: React.RefObject<HTMLVideoElement | null>
  attachLocalVideo: (el: HTMLVideoElement | null) => void
  mirrorLocal: boolean
  mirrorPeer: boolean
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
  arrangeOwner: string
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
  mirror,
  className = 'h-full w-full object-cover',
}: {
  stream: MediaStream
  mirror: boolean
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
      style={{ transform: mirror ? 'scaleX(-1)' : undefined }}
    />
  )
}

function RemotePeerFeed({
  peerConnected,
  webrtcState,
  remoteStream,
  remoteFallbackFrame,
  mirror,
  onReconnectPeer,
  compact = false,
}: {
  peerConnected: boolean
  webrtcState: 'idle' | 'connecting' | 'connected' | 'failed'
  remoteStream: MediaStream | null
  remoteFallbackFrame: string | null
  mirror: boolean
  onReconnectPeer: () => void
  compact?: boolean
}) {
  if (remoteStream && webrtcState === 'connected') {
    return <RemoteCallVideo stream={remoteStream} mirror={mirror} />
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
              className="pointer-events-auto inline-flex items-center gap-1 rounded-full bg-[#9e1a22] px-2.5 py-1 text-[10px] font-bold text-white"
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
        <RemoteCallVideo stream={remoteStream} mirror={mirror} />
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
          className="pointer-events-auto inline-flex items-center gap-1.5 rounded-full bg-[#9e1a22] px-4 py-1.5 text-xs font-bold text-white transition hover:bg-white hover:text-[#171514]"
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
  split,
  peerConnected,
  webrtcState,
  localVideoRef,
  attachLocalVideo,
  mirrorLocal,
  mirrorPeer,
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
  arrangeOwner,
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
  const [turnOrderOpen, setTurnOrderOpen] = useState(false)
  const reorderable = isMobile && canArrangeTurns && !shooting && !turnOrderOpen
  const { rootRef, ghostRef, drag } = useMobileTurnDrag(reorderable, layout.id + ':' + showFullStripMobile, onSwapCells)

  if (shooting && turnOrderOpen) setTurnOrderOpen(false)

  const total = cellCount(layout)
  const allIndices = Array.from({ length: total }, (_, i) => i)
  const takenCount = allIndices.filter((i) => Boolean(shots[i])).length
  const allDone = takenCount === total
  const instantCapture = countdown === 0
  const showShutter = instantCapture && (!allDone || shooting)
  const pendingCell = allIndices.find((i) => !shots[i]) ?? null
  const previewCell = activeCell !== null && (shooting || !shots[activeCell]) ? activeCell : pendingCell
  const nextCell = previewCell ?? 0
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
  const showLocalInStrip = split || isMyTurn
  const splitLocalSide = role === 'host' ? 'left-0' : 'right-0'
  const splitRemoteSide = role === 'host' ? 'right-0' : 'left-0'
  const turnLabel = split ? 'Cùng chụp' : isMyTurn ? 'Lượt bạn' : 'Lượt bạn kia'

  const turnCells = allIndices.map((index) => {
    const mine = editableIndices.includes(index)
    return { mine, owner: split ? 'Cả hai' : mine ? 'Bạn' : 'Bạn kia', photo: shots[index] }
  })

  const micLabel = hasAudio ? (micEnabled ? 'Tắt mic' : 'Bật mic') : 'Không có mic'
  const maxStripWidth = `min(100%, max(160px, calc((100dvh - 11rem) * ${(layout.width / layout.height).toFixed(4)} + 2.5rem)))`

  return (
    <div ref={rootRef} className="mobile-capture-stage grid w-full gap-x-4 gap-y-3.5 md:grid-cols-[minmax(0,1fr)_220px] md:grid-rows-[auto_minmax(0,1fr)] md:items-start lg:grid-cols-[minmax(0,1fr)_300px] lg:gap-x-6 lg:gap-y-4">
      {isMobile ? (
        <div className="mobile-capture-visual w-full">
          <MobileCapturePreview
            layout={layout}
            showStrip={showFullStripMobile}
            onChangeView={setShowFullStripMobile}
            onSwitchCamera={onSwitchCamera}
            shooting={shooting}
            activeCell={previewCell}
            hasShot={previewCell !== null && Boolean(shots[previewCell])}
            status={allDone ? `Đã chụp ${takenCount}/${total}` : `Ô ${nextCell + 1} · ${turnLabel}`}
            countVal={countVal}
            flash={flash}
            reorderable={reorderable}
            feed={
              <>
                <div className={`absolute overflow-hidden bg-[#23201e] ${showFullStripMobile
                  ? split
                    ? `inset-y-0 w-1/2 ${splitLocalSide}`
                    : 'inset-0'
                  : showLocalPrimary
                    ? 'inset-0'
                    : 'right-2.5 bottom-2.5 z-10 aspect-[3/4] w-20 rounded-xl ring-2 ring-white/85'}`}>
                  <video
                    ref={setLocalVideoNode}
                    autoPlay
                    playsInline
                    muted
                    className="h-full w-full object-cover"
                    style={{ transform: mirrorLocal ? 'scaleX(-1)' : undefined }}
                  />
                  {!showFullStripMobile && !showLocalPrimary && (
                    <span className="absolute bottom-1 left-1 rounded bg-black/75 px-1.5 py-0.5 text-[9px] font-bold text-white">Bạn</span>
                  )}
                </div>
                <div className={`absolute overflow-hidden bg-[#23201e] ${showFullStripMobile
                  ? split
                    ? `inset-y-0 w-1/2 ${splitRemoteSide}`
                    : showLocalInStrip ? 'hidden' : 'inset-0'
                  : showLocalPrimary
                    ? (peerConnected || remoteStream || remoteFallbackFrame)
                      ? 'right-2.5 bottom-2.5 z-10 aspect-[3/4] w-20 rounded-xl ring-2 ring-white/85'
                      : 'hidden'
                    : 'inset-0'}`}>
                  <RemotePeerFeed
                    peerConnected={peerConnected}
                    webrtcState={webrtcState}
                    remoteStream={remoteStream}
                    remoteFallbackFrame={remoteFallbackFrame}
                    mirror={mirrorPeer}
                    onReconnectPeer={onReconnectPeer}
                    compact={showFullStripMobile || showLocalPrimary}
                  />
                  {!showFullStripMobile && showLocalPrimary && (
                    <span className="absolute bottom-1 left-1 rounded bg-black/75 px-1.5 py-0.5 text-[9px] font-bold text-white">{peerRoleLabel}</span>
                  )}
                </div>
                {showFullStripMobile && split && (
                  <div className="absolute inset-y-0 left-1/2 w-px bg-white/65" />
                )}
              </>
            }
            largeOverlay={
              <>
                {peerConnected && !peerMicEnabled && (
                  <span className="absolute bottom-2.5 left-2.5 z-20 inline-flex items-center gap-1 rounded-full bg-black/75 px-2.5 py-1 text-[10px] font-semibold text-[#f4ccd0]">
                    <MicOff className="h-3 w-3" /> Bạn kia tắt mic
                  </span>
                )}
              </>
            }
          >
            {layout.cells.map((cell, i) => {
              const mine = editableIndices.includes(i)
              const shot = shots[i]
              const owner = turnCells[i].owner
              const dragSource = drag?.from === i
              const dropTarget = drag?.to === i && !dragSource
              return (
                <div
                  key={i}
                  data-turn-cell={reorderable ? i : undefined}
                  className={`absolute overflow-hidden rounded bg-[#23201e] select-none ${dropTarget ? 'z-30 ring-2 ring-[#ffd575]' : ''} ${dragSource ? 'opacity-50' : ''}`}
                  style={cellPositionPercent(layout, cell)}
                >
                  {shot ? (
                    <>
                      <img src={shot} alt={`Ô ${i + 1}`} draggable={false} className="pointer-events-none h-full w-full object-cover" />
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
                          data-turn-retake
                          disabled={shooting}
                          onClick={() => onRetakeOwnCell(i)}
                          aria-label={`Chụp lại ô ${i + 1}`}
                          title="Chụp lại"
                          className="absolute right-1 bottom-1 grid size-11 place-items-center rounded-full bg-black/80 text-white"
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
                    </div>
                  )}
                  {(!shooting || previewCell !== i) && (
                    <span className={`pointer-events-none absolute bottom-0 left-0 z-30 rounded-tr bg-black/80 px-1 py-0.5 text-[9px] leading-tight font-bold ${mine ? 'text-white' : 'text-[#ffd84d]'}`}>
                      {owner}
                    </span>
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
          </MobileCapturePreview>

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
                mirror={mirrorPeer}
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

      {isMobile && (
        <div className="capture-reference capture-turns-reference">
          <div className="space-y-0.5">
            {!showFullStripMobile && (
              <CaptureResults
                cells={turnCells.map(({ photo, mine, owner }, index) => ({
                  photo,
                  mine,
                  ownerLabel: owner,
                  enabled: !shooting && mine && (Boolean(photo) || !instantCapture),
                  label: mine
                    ? `${photo ? 'Chụp lại ô' : instantCapture ? 'Ô' : 'Chụp ô'} ${index + 1} · ${owner}`
                    : `Ô ${index + 1} · ${owner}`,
                }))}
                activeCell={previewCell}
                reorderable={reorderable}
                turnDrag={drag}
                onSelect={(index) => {
                  if (shots[index]) onRetakeOwnCell(index)
                  else if (!instantCapture) onCaptureCell(index)
                }}
              />
            )}
            {canArrangeTurns && (
              <p className="text-[11px] leading-tight font-semibold text-[#f4ccd0]">Giữ ô rồi kéo thả để đổi lượt.</p>
            )}
            <div className="flex flex-wrap items-center gap-x-2">
              <span className="text-[11px] leading-tight font-medium">
                {split ? 'Cả hai chụp cùng nhau' : <>Chữ trắng là bạn, <span className="text-[#ffd84d]">chữ vàng là bạn kia.</span></>}
              </span>
              <button
                type="button"
                aria-haspopup="dialog"
                aria-expanded={turnOrderOpen}
                disabled={shooting}
                onClick={() => setTurnOrderOpen(true)}
                className="capture-swap inline-flex min-h-11 items-center rounded-lg bg-[#40171a] px-2.5 font-bold text-white hover:bg-[#57252a] disabled:opacity-60"
              >
                {canArrangeTurns ? 'Đổi vị trí lượt chụp' : 'Xem lượt chụp'}
              </button>
            </div>
          </div>
          {!allDone && poseGuide && <div className="capture-reference-pose">{poseGuide}</div>}
        </div>
      )}

      {reorderable && drag && (
        <div ref={ghostRef} aria-hidden="true" className="pointer-events-none invisible fixed top-0 left-0 z-50">
          <div className="grid size-12 -translate-x-1/2 -translate-y-[115%] place-items-center overflow-hidden rounded-lg border-2 border-[#ffd575] bg-[#281517] text-xs font-bold text-white shadow-lg">
            {shots[drag.from]
              ? <img src={shots[drag.from]} alt="" className="size-full object-cover" />
              : `Ô ${drag.from + 1}`}
          </div>
        </div>
      )}

      {isMobile && turnOrderOpen && !shooting && (
        <MobileTurnOrder
          key={`${layout.id}:${canArrangeTurns}`}
          cells={turnCells}
          canArrange={canArrangeTurns}
          arrangeOwner={arrangeOwner}
          onSwap={onSwapCells}
          onClose={() => setTurnOrderOpen(false)}
        />
      )}

      <CaptureDock
        compact={isMobile}
        pose={!allDone && poseGuide}
        quickActions={(
          <>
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
            {!isMobile && (
              <button
                type="button"
                onClick={onSwitchCamera}
                aria-label="Đổi camera"
                title="Đổi camera"
                className="grid size-11 shrink-0 place-items-center rounded-full bg-white text-[#171514] ring-1 ring-black/12 transition hover:bg-white/80"
              >
                <SwitchCamera className="size-4" />
              </button>
            )}
          </>
        )}
      >
        {showShutter ? (
          <ShutterButton disabled={shooting} onClick={() => onCaptureCell(nextCell)} />
        ) : !allDone ? (
          <>
            <button
              type="button"
              disabled={shooting}
              onClick={onCaptureRemaining}
              aria-label="Chụp tự động"
              className="inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-full bg-[#9e1a22] px-2 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-[#171514] disabled:opacity-50 sm:px-4 sm:text-sm md:flex-none"
            >
              <Play className="size-3.5 shrink-0" />
              <span>{shooting ? 'Đang chụp…' : 'Tự động'}</span>
            </button>
            <button
              type="button"
              disabled={shooting}
              onClick={() => onCaptureCell(nextCell)}
              aria-label="Chụp thủ công"
              className="inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-full bg-[#171514] px-2 py-2 text-xs font-bold text-white transition hover:bg-[#332e2a] disabled:opacity-50 sm:px-4 sm:text-sm md:flex-none"
            >
              <Camera className="size-4 shrink-0" />
              <span>Thủ công</span>
            </button>
          </>
        ) : (
          <button
            type="button"
            onClick={onStartEditing}
            aria-label="Chỉnh sửa và xuất ảnh"
            title="Chỉnh sửa và xuất ảnh"
            className="inline-flex min-h-11 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-full bg-[#9e1a22] px-2 py-2 text-center text-xs md:px-5 md:py-2.5 md:text-sm font-bold text-white shadow-sm transition hover:bg-[#171514] md:flex-none"
          >
            <span>Chỉnh sửa & xuất ảnh</span>
            <ArrowRight className="size-4 shrink-0" />
          </button>
        )}
      </CaptureDock>

      {!isMobile && (
        <div className="flex flex-col items-center gap-3 md:sticky md:top-20 md:col-start-2 md:row-span-2 md:row-start-1">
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
