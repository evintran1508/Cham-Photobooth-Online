import {
  ArrowRight,
  Camera,
  Mic,
  MicOff,
  Play,
  RefreshCw,
  RotateCcw,
  SwitchCamera,
  X,
} from 'lucide-react'
import { useCallback, useEffect, useState, type ReactNode, type RefObject } from 'react'
import { ShutterButton } from '../../components/ShutterButton'
import { StripCaption } from '../../components/StripCaption'
import { cellCount, cellPositionPercent, FOOTER, type Layout } from '../../lib/layouts'
import { CaptureDock } from '../camera/CaptureDock'
import { CaptureResults } from '../camera/CaptureResults'
import { CaptureTurnIndicator } from '../camera/CaptureTurnIndicator'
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
  remoteVideoRef: RefObject<HTMLVideoElement | null>
  remoteFallbackFrame: string | null
  onReconnectPeer: () => void
  hasAudio: boolean
  micEnabled: boolean
  peerMicEnabled: boolean
  activeCell: number | null
  shots: Record<number, string>
  shooting: boolean
  captureBusy: boolean
  captureReady: boolean
  capturePreview: string | null
  captureReview: { cell: number; url: string } | null
  countdown: number
  countVal: number
  flashCell: number | null
  cellOwners: LiveRole[]
  canArrangeTurns: boolean
  onCaptureCell: (cellIndex: number) => void
  onCaptureRemaining: () => void
  onRetakeOwnCell: (cellIndex: number) => void
  onRetakeAll: () => void
  onCancelCapture: () => void
  onSwapCells: (from: number, to: number) => void
  onToggleMic: () => void
  onSwitchCamera: () => void
  onStartEditing: () => void
  isMobile: boolean
  poseGuide?: ReactNode
}

function RemoteCallVideo({
  stream,
  mirror,
  videoRef,
  className = 'h-full w-full object-cover',
}: {
  stream: MediaStream
  mirror: boolean
  videoRef: RefObject<HTMLVideoElement | null>
  className?: string
}) {
  useEffect(() => {
    const el = videoRef.current
    if (!el) return
    el.playsInline = true
    el.setAttribute('playsinline', 'true')
    el.muted = true
    if (el.srcObject !== stream) {
      el.srcObject = stream
    }
    el.play().catch(() => {})
  }, [stream, videoRef])

  return (
    <video
      ref={videoRef}
      autoPlay
      playsInline
      muted
      onLoadedMetadata={() => videoRef.current?.play().catch(() => {})}
      onCanPlay={() => videoRef.current?.play().catch(() => {})}
      className={className}
      style={{ transform: mirror ? 'scaleX(-1)' : undefined }}
    />
  )
}

function RemotePeerFeed({
  peerConnected,
  webrtcState,
  remoteStream,
  remoteVideoRef,
  remoteFallbackFrame,
  mirror,
  onReconnectPeer,
  compact = false,
}: {
  peerConnected: boolean
  webrtcState: 'idle' | 'connecting' | 'connected' | 'failed'
  remoteStream: MediaStream | null
  remoteVideoRef: RefObject<HTMLVideoElement | null>
  remoteFallbackFrame: string | null
  mirror: boolean
  onReconnectPeer: () => void
  compact?: boolean
}) {
  if (remoteStream && webrtcState === 'connected') {
    return <RemoteCallVideo stream={remoteStream} mirror={mirror} videoRef={remoteVideoRef} />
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
        <RemoteCallVideo stream={remoteStream} mirror={mirror} videoRef={remoteVideoRef} />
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
  remoteVideoRef,
  remoteFallbackFrame,
  onReconnectPeer,
  hasAudio,
  micEnabled,
  peerMicEnabled,
  activeCell,
  shots,
  shooting,
  captureBusy,
  captureReady,
  capturePreview,
  captureReview,
  countdown,
  countVal,
  flashCell,
  cellOwners,
  canArrangeTurns,
  onCaptureCell,
  onCaptureRemaining,
  onRetakeOwnCell,
  onRetakeAll,
  onCancelCapture,
  onSwapCells,
  onToggleMic,
  onSwitchCamera,
  onStartEditing,
  isMobile,
  poseGuide,
}: LiveCallStageProps) {
  const [showFullStripMobile, setShowFullStripMobile] = useState(false)
  const [dragFromCell, setDragFromCell] = useState<number | null>(null)
  const [dragOverCell, setDragOverCell] = useState<number | null>(null)
  const canDrag = canArrangeTurns && captureReady && !shooting && !captureBusy
  const reorderable = isMobile && canDrag
  const { rootRef, ghostRef, drag } = useMobileTurnDrag(reorderable, layout.id + ':' + showFullStripMobile, onSwapCells)

  const total = cellCount(layout)
  const allIndices = Array.from({ length: total }, (_, i) => i)
  const takenCount = allIndices.filter((i) => Boolean(shots[i])).length
  const allDone = takenCount === total
  const instantCapture = countdown === 0
  const showShutter = instantCapture && !allDone
  const pendingCell = allIndices.find((i) => !shots[i]) ?? null
  const previewCell = activeCell !== null && (shooting || !shots[activeCell]) ? activeCell : pendingCell
  const nextCell = previewCell ?? 0
  const turnCells = allIndices.map((index) => {
    const turnOwner = split ? 'both' : cellOwners[index] ?? (index % 2 === 0 ? 'host' : 'guest')
    const mine = split || turnOwner === role
    const owner = turnOwner === 'both' ? 'Cả hai' : turnOwner === 'host' ? 'Chủ phòng' : 'Khách'
    return { mine, owner: `${owner}${mine && !split ? ' (bạn)' : ''}`, turnOwner, photo: shots[index] } as const
  })
  const cellPreview = (index: number) => index === activeCell ? capturePreview : null
  const captureDisabled = !captureReady || !peerConnected || captureBusy
  const isMyTurn = turnCells[nextCell]?.mine ?? false
  const viewfinderPhoto = captureReview?.url ?? capturePreview
  const mobilePhoto = showFullStripMobile ? capturePreview : viewfinderPhoto
  const reviewMine = captureReview ? turnCells[captureReview.cell]?.mine : isMyTurn
  const flashMine = flashCell !== null && turnCells[flashCell]?.mine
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


  const turnLegend = (
    <div className={`space-y-1 text-[11px] leading-tight ${isMobile ? 'pb-1' : 'text-center'}`}>
      {split ? <p className="font-bold text-white">Cả hai chụp cùng nhau</p> : (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-bold md:justify-center">
          <span className="inline-flex items-center gap-1.5 text-white">
            <span aria-hidden="true" className="size-2.5 rounded-sm border border-current" /> Chủ phòng
          </span>
          <span className="inline-flex items-center gap-1.5 text-[#ffd84d]">
            <span aria-hidden="true" className="size-2.5 rounded-sm border border-current" /> Khách
          </span>
        </div>
      )}
      <p className="text-[#f4ccd0]">
        {canArrangeTurns ? (isMobile ? 'Nhấn giữ ô rồi kéo sang ô khác.' : 'Kéo thả giữa các ô để đổi vị trí.') : role === 'host' ? 'Khách có quyền đổi ô.' : 'Chủ phòng có quyền đổi ô.'}
      </p>
    </div>
  )
  const micLabel = hasAudio ? (micEnabled ? 'Tắt mic' : 'Bật mic') : 'Không có mic'
  const maxStripWidth = `min(100%, max(160px, calc((100dvh - 11rem) * ${(layout.width / layout.height).toFixed(4)} + 2.5rem)))`

  return (
    <div
      ref={rootRef}
      className="mobile-capture-stage grid w-full gap-x-4 gap-y-3.5 md:grid-cols-[minmax(0,1fr)_220px] md:grid-rows-[auto_minmax(0,1fr)] md:items-start lg:grid-cols-[minmax(0,1fr)_300px] lg:gap-x-6 lg:gap-y-4"
      onKeyDown={(event) => {
        if (!canDrag || !event.altKey || !(event.target instanceof HTMLElement)) return
        const direction = event.key === 'ArrowLeft' ? -1 : event.key === 'ArrowRight' ? 1 : 0
        const cell = event.target.dataset.turnCell
        if (!direction || cell === undefined) return
        event.preventDefault()
        const from = Number(cell)
        const to = from + direction
        if (to < 0 || to >= total) return
        onSwapCells(from, to)
        event.target.parentElement?.querySelector<HTMLElement>(`[data-turn-cell="${to}"]`)?.focus()
      }}
    >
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
            status={allDone ? `Đã chụp ${takenCount}/${total}` : `Lượt ${nextCell + 1} · ${turnLabel}`}
            visuallyHideStatus
            showActiveOutline={false}
            countVal={countVal}
            flash={flashCell !== null && (!showFullStripMobile || flashCell === previewCell)}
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
                    remoteVideoRef={remoteVideoRef}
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
                {mobilePhoto && (
                  <img src={mobilePhoto} alt="Ảnh vừa chụp" className="absolute inset-0 z-20 size-full object-cover" />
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
              const { mine, owner, turnOwner, photo: shot } = turnCells[i]
              const dragSource = drag?.from === i
              const dropTarget = drag?.to === i && !dragSource
              return (
                <div
                  key={i}
                  data-turn-cell={reorderable ? i : undefined}
                  tabIndex={reorderable ? 0 : undefined}
                  role={reorderable ? 'group' : undefined}
                  aria-label={reorderable ? `Ô ${i + 1} · ${owner}` : undefined}
                  aria-keyshortcuts={reorderable ? 'Alt+ArrowLeft Alt+ArrowRight' : undefined}
                  className={`absolute overflow-hidden rounded bg-[#24211f] select-none transition-opacity duration-150 ${dropTarget ? 'z-30' : ''} ${dragSource ? 'opacity-50' : ''}`}
                  style={cellPositionPercent(layout, cell)}
                >
                  {shot && <img src={shot} alt={`Ô ${i + 1}`} draggable={false} className="pointer-events-none h-full w-full object-cover" />}
                  <CaptureTurnIndicator number={i + 1} owner={turnOwner} light active={previewCell === i} target={dropTarget} />
                  {shot && mine && (
                    <button
                      type="button"
                      data-turn-retake
                      disabled={shooting || captureBusy || !captureReady}
                      onClick={() => onRetakeOwnCell(i)}
                      aria-label={`Chụp lại ô ${i + 1}`}
                      title="Chụp lại"
                      className="absolute right-1 bottom-1 z-30 grid size-11 place-items-center rounded-full text-white"
                    >
                      <RotateCcw className="size-4 drop-shadow-[0_1px_2px_#000]" />
                    </button>
                  )}
                </div>
              )
            })}
            <div
              className="pointer-events-none absolute inset-x-0 bottom-0 flex items-center justify-center text-xs font-extrabold uppercase text-[#171514]"
              style={{ height: `${footerPct}%` }}
            >
              <StripCaption />
            </div>
          </MobileCapturePreview>

        </div>
      ) : (
        <div className="silver-bezel rounded-2xl p-2.5 lg:p-3">
          <div className="relative grid gap-2.5 rounded-xl bg-[#161413] p-2.5 shadow-[inset_0_8px_24px_rgba(0,0,0,0.8)] sm:grid-cols-2 lg:gap-3 lg:p-3">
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
              {viewfinderPhoto && reviewMine && !split && (
                <img src={viewfinderPhoto} alt="Ảnh vừa chụp" className="absolute inset-0 size-full object-cover" />
              )}
              <div className="pointer-events-none absolute top-2.5 left-2.5 flex items-center gap-1.5 rounded-full bg-black/72 px-2.5 py-1 text-[11px] font-bold text-white backdrop-blur-sm">
                <span>{localRoleLabel}</span>
                {!micEnabled && <MicOff className="h-3 w-3 text-[#f4ccd0]" />}
              </div>
              {!allDone && isMyTurn && (
                <span className="pointer-events-none absolute right-2.5 bottom-2.5 rounded-full bg-[#9e1a22] px-2.5 py-0.5 text-[11px] font-bold text-white">
                  Lượt {nextCell + 1}
                </span>
              )}
              {isMyTurn && countVal > 0 && (
                <div className="pointer-events-none absolute inset-0 z-30 grid place-items-center bg-black/25">
                  <span className="font-display text-7xl font-black tabular-nums text-white drop-shadow-[0_4px_24px_rgba(0,0,0,0.75)]">
                    {countVal}
                  </span>
                </div>
              )}
              {flashMine && <div className="pointer-events-none absolute inset-0 z-40 bg-white" />}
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
                remoteVideoRef={remoteVideoRef}
                remoteFallbackFrame={remoteFallbackFrame}
                mirror={mirrorPeer}
                onReconnectPeer={onReconnectPeer}
              />
              {viewfinderPhoto && !reviewMine && !split && (
                <img src={viewfinderPhoto} alt="Ảnh bạn vừa chụp" className="absolute inset-0 size-full object-cover" />
              )}

              <div className="pointer-events-none absolute top-2.5 left-2.5 flex items-center gap-1.5 rounded-full bg-black/72 px-2.5 py-1 text-[11px] font-bold text-[#ffd84d] backdrop-blur-sm">
                <span>{peerRoleLabel}</span>
                {peerConnected && !peerMicEnabled && <MicOff className="h-3 w-3 text-[#f4ccd0]" />}
              </div>

              {!allDone && !isMyTurn && (
                <span className="pointer-events-none absolute right-2.5 bottom-2.5 rounded-full bg-[#9e1a22] px-2.5 py-0.5 text-[11px] font-bold text-[#ffd84d]">
                  Lượt {nextCell + 1}
                </span>
              )}

              {!isMyTurn && countVal > 0 && (
                <div className="pointer-events-none absolute inset-0 z-30 grid place-items-center bg-black/25">
                  <span className="font-display text-7xl font-black tabular-nums text-white drop-shadow-[0_4px_24px_rgba(0,0,0,0.75)]">
                    {countVal}
                  </span>
                </div>
              )}
              {flashCell !== null && (!flashMine || split) && <div className="pointer-events-none absolute inset-0 z-40 bg-white" />}
            </div>
            {split && viewfinderPhoto && (
              <img src={viewfinderPhoto} alt="Ảnh chụp chung" className="absolute inset-0 size-full rounded-xl bg-[#161413] object-contain" />
            )}
          </div>
        </div>

      )}

      {isMobile && (
        <div className="capture-reference">
          <div className="space-y-0.5">
            {!showFullStripMobile && (
              <CaptureResults
                cells={turnCells.map(({ photo, mine, owner, turnOwner }, index) => ({
                  photo: photo ?? cellPreview(index) ?? undefined,
                  mine,
                  turnOwner,
                  enabled: !shooting && !captureBusy && captureReady && mine && (Boolean(photo) || peerConnected && !instantCapture),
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
            {turnLegend}
          </div>
          {!allDone && poseGuide && <div className="capture-reference-pose">{poseGuide}</div>}
        </div>
      )}

      {reorderable && drag && (
        <div ref={ghostRef} aria-hidden="true" className="pointer-events-none invisible fixed top-0 left-0 z-50 will-change-transform">
          <div className="relative size-12 -translate-x-1/2 -translate-y-[115%] overflow-hidden rounded-lg shadow-lg ring-2 ring-[#ff8990]">
            {shots[drag.from] && <img src={shots[drag.from]} alt="" className="size-full object-cover" />}
            <CaptureTurnIndicator number={drag.from + 1} owner={turnCells[drag.from].turnOwner} active />
          </div>
        </div>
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
        {shooting ? (
          <button type="button" disabled={captureBusy || !captureReady} onClick={onCancelCapture}
            className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full bg-[#171514] px-3 text-xs font-bold text-white disabled:opacity-50">
            <X className="size-4" /> Hủy chụp
          </button>
        ) : showShutter ? (
          <ShutterButton disabled={captureDisabled} onClick={() => onCaptureCell(nextCell)} />
        ) : !allDone ? (
          <>
            <button
              type="button"
              disabled={captureDisabled}
              onClick={onCaptureRemaining}
              aria-label="Chụp tự động"
              className="inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-full bg-[#9e1a22] px-2 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-[#171514] disabled:opacity-50 sm:px-4 sm:text-sm md:flex-none"
            >
              <Play className="size-3.5 shrink-0" />
              <span>Tự động</span>
            </button>
            <button
              type="button"
              disabled={captureDisabled}
              onClick={() => onCaptureCell(nextCell)}
              aria-label="Chụp thủ công"
              className="inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-full bg-[#171514] px-2 py-2 text-xs font-bold text-white transition hover:bg-[#332e2a] disabled:opacity-50 sm:px-4 sm:text-sm md:flex-none"
            >
              <Camera className="size-4 shrink-0" />
              <span>Thủ công</span>
            </button>
          </>
        ) : (
          <>
            <button type="button" disabled={captureBusy || !captureReady} onClick={onRetakeAll}
              aria-label="Chụp lại tất cả" title="Chụp lại tất cả"
              className="grid size-11 shrink-0 place-items-center rounded-full bg-white/90 text-[#171514] ring-1 ring-black/12 transition hover:bg-white disabled:opacity-50">
              <RefreshCw className="size-4" />
            </button>
            <button
              type="button"
              disabled={captureBusy}
              onClick={onStartEditing}
              aria-label="Chỉnh sửa và xuất ảnh"
              title="Chỉnh sửa và xuất ảnh"
              className="inline-flex min-h-11 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-full bg-[#9e1a22] px-2 py-2 text-center text-xs md:px-5 md:py-2.5 md:text-sm font-bold text-white shadow-sm transition hover:bg-[#171514] md:flex-none"
            >
              <span>Chỉnh sửa & xuất ảnh</span>
              <ArrowRight className="size-4 shrink-0" />
            </button>
          </>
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
                  const { mine, owner, turnOwner, photo: shot } = turnCells[i]
                  const displayShot = shot ?? cellPreview(i)
                  const isNext = !allDone && nextCell === i
                  const isDragTarget = dragOverCell === i && dragFromCell !== i

                  return (
                    <div
                      key={i}
                      role="group"
                      aria-label={`Ô ${i + 1} · ${owner}`}
                      data-turn-cell={canDrag ? i : undefined}
                      tabIndex={canDrag ? 0 : undefined}
                      aria-keyshortcuts={canDrag ? 'Alt+ArrowLeft Alt+ArrowRight' : undefined}
                      draggable={canDrag}
                      onDragStart={(event) => {
                        event.dataTransfer.effectAllowed = 'move'
                        event.dataTransfer.setData('text/plain', String(i))
                        setDragFromCell(i)
                      }}
                      onDragOver={(e) => {
                        if (!canDrag || dragFromCell === null) return
                        e.preventDefault()
                        e.dataTransfer.dropEffect = 'move'
                        if (dragOverCell !== i) setDragOverCell(i)
                      }}
                      onDragLeave={(event) => {
                        if (event.relatedTarget instanceof Node && event.currentTarget.contains(event.relatedTarget)) return
                        if (dragOverCell === i) setDragOverCell(null)
                      }}
                      onDrop={(e) => {
                        e.preventDefault()
                        if (canDrag && dragFromCell !== null && dragFromCell !== i) {
                          onSwapCells(dragFromCell, i)
                        }
                        setDragFromCell(null)
                        setDragOverCell(null)
                      }}
                      onDragEnd={() => {
                        setDragFromCell(null)
                        setDragOverCell(null)
                      }}
                      className={`absolute overflow-hidden rounded bg-[#24211f] select-none transition-opacity duration-150 ${canDrag ? 'cursor-grab active:cursor-grabbing' : ''} ${dragFromCell === i ? 'opacity-50' : ''}`}
                      style={cellPositionPercent(layout, cell)}
                    >
                      {displayShot && <img src={displayShot} alt={`Ô ${i + 1}`} draggable={false} className="pointer-events-none h-full w-full object-cover" />}
                      <CaptureTurnIndicator number={i + 1} owner={turnOwner} light active={isNext} target={isDragTarget} />
                      {shot && mine && (
                        <button
                          type="button"
                          disabled={shooting || captureBusy || !captureReady}
                          onClick={() => onRetakeOwnCell(i)}
                          aria-label={`Chụp lại ô ${i + 1}`}
                          title="Chụp lại"
                          className="absolute right-1 bottom-1 z-30 grid size-9 place-items-center rounded-full text-white"
                        >
                          <RotateCcw className="size-4 drop-shadow-[0_1px_2px_#000]" />
                        </button>
                      )}
                      {!shot && !instantCapture && (
                        <button
                          type="button"
                          disabled={shooting || captureDisabled}
                          aria-label={`Chụp ô ${i + 1} · ${owner}`}
                          onClick={() => onCaptureCell(i)}
                          className="absolute inset-0 cursor-inherit rounded hover:bg-black/5 focus-visible:-outline-offset-4"
                        />
                      )}
                    </div>
                  )
                })}
                <div
                  className="pointer-events-none absolute inset-x-0 bottom-0 flex items-center justify-center px-2 text-center text-xs font-extrabold uppercase text-[#171514]"
                  style={{ height: `${footerPct}%` }}
                >
                  <StripCaption />
                </div>
              </div>
            </div>
          </div>

          {turnLegend}
        </div>
      )}
    </div>
  )
}
