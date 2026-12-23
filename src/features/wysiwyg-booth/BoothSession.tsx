import { CountdownPicker } from '../../components/CountdownPicker'
import {
  AlertTriangle,
  ArrowRight,
  Camera,
  Play,
  RefreshCw,
  RotateCcw,
  Sun,
  SwitchCamera,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react'
import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react'
import { AutoSaveToggle } from '../../components/AutoSaveToggle'
import { ShutterButton } from '../../components/ShutterButton'
import { StripCaption } from '../../components/StripCaption'
import { FILTERS, getFilter, getFilterPreviewCss } from '../../lib/filters'
import { cellCount, cellPositionPercent, FOOTER, getLayout } from '../../lib/layouts'
import { playBeep, playRoomLeave, playShutter, unlockAudio } from '../../lib/sound'
import { useIsMobile } from '../../lib/useIsMobile'
import { useBooth } from '../../store'
import { captureVideoCanvas, captureVideoFrame, useCamera, type FacingMode } from '../camera/useCamera'
import { CaptureDock } from '../camera/CaptureDock'
import { CaptureRoomHeader } from '../camera/CaptureRoomHeader'
import { CaptureResults } from '../camera/CaptureResults'
import { CaptureViewToggle, DesktopStripViewport } from '../camera/DesktopStripPreview'
import { CaptureSettingsDialog } from '../camera/CaptureSettingsDialog'
import { MobileCapturePreview } from '../camera/MobileCapturePreview'
import { PoseGuide } from '../meme-pose/PoseGuide'
import { buildPoseRounds, type PoseRound } from '../meme-pose/presets'

interface BoothSessionProps {
  /** Indices owned by the current person */
  indices: number[]
  /** Pre-filled shots from another participant */
  preFilledShots?: Record<number, string>
  /** Previously captured shots by the current user to restore when returning from Editor */
  initialShots?: Record<number, string>
  /** Matching BTS motion clips for restored shots */
  initialClips?: Record<number, string[]>
  finishLabel: string
  busy?: boolean
  relayFirstCells?: number[]
  sharedPoses?: PoseRound[]
  modeLabel?: string
  otherOwnerLabel?: string
  onExit?: () => void
  exitLabel?: string
  onFinish: (
    shots: Record<number, string>,
    poses: PoseRound[],
    clips?: Record<number, string[]>,
  ) => void
}

function captureSmallFrame(video: HTMLVideoElement, aspect: number, mirror: boolean): string | null {
  if (video.readyState < 2 || !video.videoWidth || !video.videoHeight) return null
  try {
    return captureVideoCanvas(video, aspect, 720, mirror).toDataURL('image/jpeg', 0.84)
  } catch {
    return null
  }
}

export function BoothSession({
  indices,
  preFilledShots = {},
  initialShots,
  initialClips,
  finishLabel,
  busy = false,
  onFinish,
  relayFirstCells,
  sharedPoses,
  modeLabel = 'Chụp ảnh',
  otherOwnerLabel = 'Phần bạn kia',
  onExit,
  exitLabel = 'Thoát phòng chụp',
}: BoothSessionProps) {
  const {
    layoutId,
    countdown,
    setCountdown,
    filterId,
    setFilter,
    filterIntensity,
    soundEnabled,
    setSoundEnabled,
  } = useBooth()

  const layout = getLayout(layoutId)
  const total = cellCount(layout)
  const allIndices = Array.from({ length: total }, (_, i) => i)
  const footerPct = (FOOTER / layout.height) * 100

  const [rounds, setRounds] = useState(() => sharedPoses ?? buildPoseRounds(total, relayFirstCells))
  const [facing, setFacing] = useState<FacingMode>('user')
  const {
    error: cameraError,
    ready: cameraReady,
    attachVideo,
    retryCamera,
    devices,
    activeDeviceId,
    selectDevice,
  } = useCamera(facing)
  const localVideoRef = useRef<HTMLVideoElement | null>(null)
  const cancelRef = useRef(false)
  const ringBufferRef = useRef<string[]>([])
  const clipsRef = useRef<Record<number, string[]>>({ ...initialClips })

  const [shots, setShots] = useState<Record<number, string>>(() => ({
    ...preFilledShots,
    ...initialShots,
  }))
  const [selectedCell, setSelectedCell] = useState<number>(
    () =>
      indices.find((idx) => !preFilledShots[idx] && !initialShots?.[idx]) ?? indices[0] ?? 0,
  )
  const [shooting, setShooting] = useState(false)
  const [countVal, setCountVal] = useState(0)
  const [flash, setFlash] = useState(false)
  const [showFullStrip, setShowFullStrip] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [ringLight, setRingLight] = useState(false)
  const isMobile = useIsMobile()

  const takenCount = indices.filter((idx) => Boolean(shots[idx])).length
  const allDone = takenCount === indices.length
  const instantCapture = countdown === 0
  const showShutter = instantCapture && (!allDone || shooting)
  const nextPendingCell = indices.find((idx) => !shots[idx]) ?? null

  const activeCell = shooting
    ? selectedCell
    : !shots[selectedCell] && indices.includes(selectedCell)
      ? selectedCell
      : nextPendingCell

  const targetCell = activeCell ?? indices[0] ?? 0
  const targetAspect = layout.cells[targetCell]?.aspect ?? 4 / 3
  const activeDeviceLabel = devices.find((d) => d.deviceId === activeDeviceId)?.label ?? ''
  const mirrorLocal = facing === 'user' && !/\b(back|rear|environment)\b/i.test(activeDeviceLabel)
  const liveFilterCss = getFilterPreviewCss(getFilter(filterId), filterIntensity)

  const setLocalVideoNode = useCallback(
    (el: HTMLVideoElement | null) => {
      localVideoRef.current = el
      attachVideo(el)
    },
    [attachVideo],
  )

  const soundRef = useRef(soundEnabled)
  useEffect(() => {
    soundRef.current = soundEnabled
  }, [soundEnabled])

  // Unsaved-changes guard when leaving mid-session
  useEffect(() => {
    if (takenCount === 0 || busy) return
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault()
      e.returnValue = ''
    }
    window.addEventListener('beforeunload', onBeforeUnload)
    return () => window.removeEventListener('beforeunload', onBeforeUnload)
  }, [busy, takenCount])

  // Reset rolling ring buffer whenever target cell or camera changes so clips never mix across cells
  useEffect(() => {
    ringBufferRef.current = []
  }, [targetCell])

  // Lightweight rolling ring buffer for BTS moving photostrip video
  useEffect(() => {
    if (!cameraReady || cameraError || allDone) return
    const interval = window.setInterval(() => {
      if (document.visibilityState !== 'visible') return
      const video = localVideoRef.current
      if (!video) return
      const frame = captureSmallFrame(video, targetAspect, mirrorLocal)
      if (!frame) return
      ringBufferRef.current.push(frame)
      if (ringBufferRef.current.length > 16) {
        ringBufferRef.current.shift()
      }
    }, 100)
    return () => window.clearInterval(interval)
  }, [allDone, cameraError, cameraReady, mirrorLocal, targetAspect])

  const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))

  const runSequence = useCallback(
    async (targetIndices: number[]) => {
      if (shooting || !localVideoRef.current || cameraError) return
      cancelRef.current = false
      setSettingsOpen(false)
      setShooting(true)

      const updated = { ...shots }

      for (const cellIdx of targetIndices) {
        if (cancelRef.current) break
        setSelectedCell(cellIdx)

        for (let n = countdown; n > 0; n--) {
          if (cancelRef.current) break
          setCountVal(n)
          playBeep(n === 1, soundRef.current)
          await wait(1000)
        }
        if (cancelRef.current) break

        setCountVal(0)
        setFlash(true)
        playShutter(soundRef.current)

        let cellClip: string[] | null = null
        let cellAspect = layout.cells[cellIdx]?.aspect ?? 4 / 3
        if (localVideoRef.current) {
          cellAspect = layout.cells[cellIdx]?.aspect ?? 4 / 3
          const snapped = captureVideoFrame(
            localVideoRef.current,
            cellAspect,
            1080,
            mirrorLocal,
          )
          updated[cellIdx] = snapped
          setShots({ ...updated })

          const thumb = captureSmallFrame(localVideoRef.current, cellAspect, mirrorLocal)
          cellClip = [...ringBufferRef.current, ...(thumb ? [thumb] : [])]
          clipsRef.current[cellIdx] = cellClip
          // Clear ring buffer so the next shot never inherits pre-shutter frames from this cell
          ringBufferRef.current = []
        }

        await wait(120)
        if (cellClip && cellClip.length < 2 && localVideoRef.current) {
          const followUp = captureSmallFrame(localVideoRef.current, cellAspect, mirrorLocal)
          if (followUp) {
            cellClip.push(followUp)
            clipsRef.current[cellIdx] = cellClip
          }
        }
        await wait(100)
        setFlash(false)
        await wait(450)
      }

      setCountVal(0)
      setShooting(false)

      const remaining = indices.find((idx) => !updated[idx])
      if (remaining !== undefined) setSelectedCell(remaining)
    },
    [cameraError, countdown, indices, layout, mirrorLocal, shooting, shots],
  )

  const handleCancel = useCallback(() => {
    cancelRef.current = true
    setCountVal(0)
    setFlash(false)
    setShooting(false)
  }, [])

  // Desktop keyboard shortcuts: Space to snap single cell, Escape to cancel countdown
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (settingsOpen) return
      const target = e.target as HTMLElement | null
      const tag = target?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || tag === 'BUTTON') return

      if (e.code === 'Escape' && shooting) {
        e.preventDefault()
        handleCancel()
        return
      }
      if (e.code === 'Space' && !isMobile && !allDone && !shooting && cameraReady && !cameraError) {
        e.preventDefault()
        unlockAudio()
        void runSequence([targetCell])
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [allDone, cameraError, cameraReady, handleCancel, isMobile, runSequence, settingsOpen, shooting, targetCell])

  const handleRetakeCell = (cellIdx: number) => {
    if (shooting) return
    delete clipsRef.current[cellIdx]
    setShots((prev) => {
      const next = { ...prev }
      delete next[cellIdx]
      return next
    })
    setSelectedCell(cellIdx)
  }

  const handleResetAll = () => {
    if (shooting) return
    clipsRef.current = {}
    setShots({ ...preFilledShots })
    setSelectedCell(indices[0] ?? 0)
  }

  const handleExitClick = () => {
    if (!onExit) return
    if (takenCount > 0 && !busy) {
      const confirmed = window.confirm('Bạn đã chụp ảnh. Thoát bây giờ sẽ mất các ảnh chưa hoàn tất. Tiếp tục thoát?')
      if (!confirmed) return
    }
    unlockAudio()
    playRoomLeave(soundRef.current)
    onExit()
  }

  const handleFinishClick = () => {
    const mineOnly: Record<number, string> = {}
    const mineClips: Record<number, string[]> = {}
    for (const idx of indices) {
      if (shots[idx]) mineOnly[idx] = shots[idx]
      if (clipsRef.current[idx]) mineClips[idx] = clipsRef.current[idx]
    }
    onFinish(mineOnly, rounds, mineClips)
  }

  const switchCamera = () => {
    if (!isMobile && devices.length > 1) {
      const idx = devices.findIndex((d) => d.deviceId === activeDeviceId)
      const next = devices[(idx + 1) % devices.length]
      if (next) selectDevice(next.deviceId)
      return
    }
    setFacing((f) => (f === 'user' ? 'environment' : 'user'))
  }

  const settings = (
    <>
      {devices.length > 1 && (
        <div className="space-y-2">
          <label htmlFor="booth-camera-select" className="block text-xs font-bold text-[#2B1810]">
            Chọn camera
          </label>
          <select
            id="booth-camera-select"
            value={activeDeviceId}
            disabled={shooting}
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

      {/* Quick Live Preview Filter */}
      <div className="space-y-2">
        <span className="block text-xs font-bold text-[#2B1810]">
          Xem trước màu lọc (ảnh gốc giữ nguyên)
        </span>
        <div className="flex flex-wrap gap-1.5">
          {FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setFilter(f.id)}
              className={`rounded-full px-3 py-1.5 text-[11px] font-bold transition ${
                filterId === f.id
                  ? 'bg-[#3B2218] text-[#FFC83D]'
                  : 'bg-[#FAF5ED] text-[#2B1810] ring-1 ring-[#3B2218]/12 hover:bg-[#FFF4D1]'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {/* Countdown Timer */}
      <div className="space-y-2">
        <span className="block text-xs font-bold text-[#2B1810]">Đếm ngược mỗi tấm</span>
        <CountdownPicker value={countdown} onChange={setCountdown} disabled={shooting} />
      </div>

      <AutoSaveToggle />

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
      </div>
    </>
  )

  const poseGuide = !allDone && (
    <PoseGuide
      rounds={rounds}
      cell={activeCell}
      shots={shots}
      shooting={shooting}
      shared={Boolean(relayFirstCells)}
      embedded
      promptOnMount={false}
      onChange={setRounds}
    />
  )

  const ringLightClasses = ringLight
    ? 'ring-8 ring-[#FFF8E8] shadow-[0_0_64px_18px_rgba(255,248,232,0.58)]'
    : ''

  return (
    <div
      className={`mx-auto flex w-full max-w-5xl flex-col items-center md:gap-3.5 md:pb-6 lg:gap-4 lg:pb-8 ${isMobile ? 'mobile-capture-room' : 'wide-capture-room'}`}
      style={{ '--capture-result-ratio': layout.width / layout.height } as CSSProperties}
    >
      <CaptureRoomHeader
        mode={modeLabel}
        status={`${takenCount}/${indices.length}${allDone ? ' · Đã chụp đủ' : ' · Đã chụp'}`}
        complete={allDone}
        compact={isMobile}
        settingsLabel="Cài đặt chụp"
        settingsOpen={settingsOpen}
        onSettings={() => setSettingsOpen(true)}
        exitLabel={exitLabel}
        onExit={onExit ? handleExitClick : undefined}
      />

      {settingsOpen && (
        <CaptureSettingsDialog title="Cài đặt chụp" onClose={() => setSettingsOpen(false)}>
          {settings}
        </CaptureSettingsDialog>
      )}

      {cameraError && (
        <div className="silver-panel flex w-full flex-wrap items-center justify-between gap-3 rounded-2xl p-4 text-sm font-semibold text-[#A62C1E]">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <AlertTriangle className="h-4.5 w-4.5 shrink-0" />
            <span>{cameraError}</span>
          </div>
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

      {/* Main Capture Grid matching LiveCallStage */}
      <div
        className={`capture-stage grid w-full gap-x-4 gap-y-3.5 md:grid-rows-[auto_minmax(0,1fr)] md:items-start lg:gap-x-6 lg:gap-y-4 ${
          !isMobile && showFullStrip
            ? 'capture-stage-strip md:grid-cols-1 lg:grid-cols-1'
            : 'md:grid-cols-[minmax(0,1fr)_220px] lg:grid-cols-[minmax(0,1fr)_300px]'
        }`}
      >
        {isMobile ? (
          <div className={`mobile-capture-visual w-full rounded-2xl transition ${ringLightClasses}`}>
            <MobileCapturePreview
              layout={layout}
              showStrip={showFullStrip}
              onChangeView={setShowFullStrip}
              onSwitchCamera={switchCamera}
              shooting={shooting}
              activeCell={activeCell}
              hasShot={activeCell !== null && Boolean(shots[activeCell])}
              status={allDone ? '' : `Lượt ${targetCell + 1}`}
              countVal={countVal}
              flash={flash}
              feed={
                <video
                  ref={setLocalVideoNode}
                  autoPlay
                  playsInline
                  muted
                  className="h-full w-full object-cover"
                  style={{
                    transform: mirrorLocal ? 'scaleX(-1)' : undefined,
                    filter: liveFilterCss === 'none' ? undefined : liveFilterCss,
                  }}
                />
              }
            >
              {layout.cells.map((cell, i) => {
                const mine = indices.includes(i)
                const shot = shots[i]
                return (
                  <div
                    key={i}
                    className="absolute overflow-hidden rounded bg-[#26150E] select-none"
                    style={cellPositionPercent(layout, cell)}
                  >
                    {shot ? (
                      <>
                        <img src={shot} alt={`Ô ${i + 1}`} className="h-full w-full object-cover" />
                        <span
                          className={`pointer-events-none absolute top-1 left-1 rounded bg-black/75 px-1.5 py-0.5 text-[10px] font-bold ${
                            mine ? 'text-[#F1E6D6]' : 'text-[#FFC83D]'
                          }`}
                        >
                          {i + 1}
                        </span>
                        {mine && (
                          <button
                            type="button"
                            disabled={shooting}
                            onClick={() => handleRetakeCell(i)}
                            aria-label={`Chụp lại ô ${i + 1}`}
                            title="Chụp lại"
                            className="absolute right-1 bottom-1 grid size-11 place-items-center rounded-full bg-black/80 text-white"
                          >
                            <RotateCcw className="h-3 w-3" />
                          </button>
                        )}
                      </>
                    ) : (
                      <button
                        type="button"
                        aria-label={mine ? `Chọn ô ${i + 1}` : `${otherOwnerLabel}, ô ${i + 1}`}
                        disabled={!mine || shooting}
                        onClick={() => {
                          if (!mine || shooting) return
                          setSelectedCell(i)
                        }}
                        className={`flex h-full w-full flex-col items-center justify-center ${
                          mine ? 'text-[#F1E6D6]' : 'cursor-default text-[#FFC83D]'
                        }`}
                      >
                        <span className="text-sm font-bold">{i + 1}</span>
                      </button>
                    )}
                  </div>
                )
              })}
              <div
                className="pointer-events-none absolute inset-x-0 bottom-0 flex items-center justify-center text-xs font-extrabold uppercase text-[#2B1810]"
                style={{ height: `${footerPct}%` }}
              >
                <StripCaption />
              </div>
            </MobileCapturePreview>
          </div>
        ) : (
          <div className={`capture-camera-card silver-bezel rounded-2xl p-2.5 transition lg:p-3 ${ringLightClasses}`}>
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2 px-0.5">
              <CaptureViewToggle showStrip={showFullStrip} onChangeView={setShowFullStrip} />
              <div className="flex items-center gap-2 text-xs font-bold text-[#3B2218]">
                <span className="rounded-full bg-[#FAF5ED] px-2.5 py-1 ring-1 ring-[#3B2218]/12 tabular-nums">
                  {allDone ? `Đã chụp ${takenCount}/${indices.length}` : `Lượt ${targetCell + 1}`}
                </span>
                {filterId !== 'none' && (
                  <span className="rounded-full bg-[#3B2218] px-2.5 py-1 text-[11px] font-bold text-[#FFC83D]">
                    {getFilter(filterId).label}
                  </span>
                )}
              </div>
            </div>

            {showFullStrip ? (
              <div>
                <DesktopStripViewport layout={layout} activeCell={activeCell}>
                  {layout.cells.map((cell, i) => {
                    const mine = indices.includes(i)
                    const shot = shots[i]
                    const isActiveFeed = !allDone && targetCell === i

                    return (
                      <div
                        key={i}
                        data-strip-cell={i}
                        className={`absolute overflow-hidden rounded bg-[#26150E] select-none transition ${
                          isActiveFeed ? 'z-20 ring-2 ring-[#FFC83D]' : 'z-10'
                        }`}
                        style={cellPositionPercent(layout, cell)}
                      >
                        {isActiveFeed && (
                          <div className={`absolute inset-0 ${shot ? 'invisible' : ''}`}>
                            <video
                              ref={setLocalVideoNode}
                              autoPlay
                              playsInline
                              muted
                              className="h-full w-full object-cover"
                              style={{
                                transform: mirrorLocal ? 'scaleX(-1)' : undefined,
                                filter: liveFilterCss === 'none' ? undefined : liveFilterCss,
                              }}
                            />
                            <span className="pointer-events-none absolute right-1.5 bottom-1.5 rounded-full bg-[#FFC83D] px-2 py-0.5 text-[10px] font-bold text-[#3B2218]">
                              Lượt {i + 1}
                            </span>
                            {countVal > 0 && (
                              <div className="pointer-events-none absolute inset-0 z-30 grid place-items-center bg-black/25">
                                <span className="font-display text-5xl font-black tabular-nums text-white drop-shadow-[0_4px_20px_rgba(0,0,0,0.75)]">
                                  {countVal}
                                </span>
                              </div>
                            )}
                            {flash && <div className="pointer-events-none absolute inset-0 z-40 bg-white" />}
                          </div>
                        )}
                        {shot ? (
                          <>
                            <img
                              src={shot}
                              alt={`Ô ${i + 1}`}
                              draggable={false}
                              className="relative z-10 h-full w-full object-cover"
                            />
                            <span
                              className={`pointer-events-none absolute top-1.5 left-1.5 z-20 rounded bg-black/75 px-1.5 py-0.5 text-[10px] font-bold ${
                                mine ? 'text-[#F1E6D6]' : 'text-[#FFC83D]'
                              }`}
                            >
                              {i + 1}
                            </span>
                            {mine && (
                              <button
                                type="button"
                                disabled={shooting}
                                onClick={() => handleRetakeCell(i)}
                                aria-label={`Chụp lại ô ${i + 1}`}
                                title="Chụp lại"
                                className="absolute right-1.5 bottom-1.5 z-20 grid size-7 place-items-center rounded-full bg-black/80 text-[#F1E6D6] transition hover:bg-[#FFC83D] hover:text-[#3B2218]"
                              >
                                <RotateCcw className="h-3 w-3" />
                              </button>
                            )}
                          </>
                        ) : !isActiveFeed ? (
                          <button
                            type="button"
                            disabled={!mine || shooting}
                            onClick={() => {
                              if (mine && !shooting) setSelectedCell(i)
                            }}
                            className={`flex h-full w-full flex-col items-center justify-center gap-0.5 transition ${
                              mine
                                ? 'text-[#F1E6D6] hover:bg-[#3B2218]'
                                : 'cursor-default text-[#FFC83D]'
                            }`}
                          >
                            <span className="text-sm font-bold tabular-nums">{i + 1}</span>
                            <span className="text-[10px] font-semibold">
                              {mine ? 'Chọn ô này' : otherOwnerLabel}
                            </span>
                          </button>
                        ) : null}
                      </div>
                    )
                  })}
                  <div
                    className="pointer-events-none absolute inset-x-0 bottom-0 flex items-center justify-center px-2 text-center text-xs font-extrabold uppercase text-[#2B1810]"
                    style={{ height: `${footerPct}%` }}
                  >
                    <StripCaption />
                  </div>
                </DesktopStripViewport>
                {!allDone && !cameraError && (
                  <p className="mt-2 text-center text-[11px] font-medium text-[#63483B]">
                    Mẹo: Bấm phím Space để chụp nhanh từng tấm.
                  </p>
                )}
              </div>
            ) : (
            <div className="capture-camera-screen rounded-xl bg-[#1D100B] p-2.5 shadow-[inset_0_8px_24px_rgba(0,0,0,0.8)] lg:p-3">
              <div
                className={`relative mx-auto w-full max-w-[min(560px,calc(52dvh*1.6))] overflow-hidden rounded-xl bg-[#26150E] transition ${
                  !allDone
                    ? 'ring-2 ring-[#FFC83D] ring-offset-2 ring-offset-[#1D100B]'
                    : 'ring-1 ring-[#F1E6D6]/12'
                }`}
                style={{ aspectRatio: String(targetAspect), maxHeight: '52dvh' }}
              >
                <video
                  ref={setLocalVideoNode}
                  autoPlay
                  playsInline
                  muted
                  className="h-full w-full object-cover"
                  style={{
                    transform: mirrorLocal ? 'scaleX(-1)' : undefined,
                    filter: liveFilterCss === 'none' ? undefined : liveFilterCss,
                  }}
                />

                {!allDone && (
                  <span className="pointer-events-none absolute right-2.5 bottom-2.5 rounded-full bg-[#FFC83D] px-2.5 py-0.5 text-[11px] font-bold text-[#3B2218]">
                    Lượt {targetCell + 1}
                  </span>
                )}

                {filterId !== 'none' && (
                  <span className="pointer-events-none absolute top-2.5 left-2.5 rounded-full bg-black/70 px-2.5 py-0.5 text-[10px] font-bold text-[#FFC83D]">
                    {getFilter(filterId).label}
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
              {!allDone && !cameraError && (
                <p className="mt-2 text-center text-[11px] font-medium text-[#D8C4AE]/80">
                  Mẹo: Bấm phím Space để chụp nhanh từng tấm.
                </p>
              )}
            </div>
            )}
          </div>
        )}

        {isMobile && (
          <div className="capture-reference">
            {!showFullStrip && (
              <CaptureResults
                cells={allIndices.map((index) => {
                  const mine = indices.includes(index)
                  const photo = shots[index]
                  return {
                    photo,
                    mine,
                    enabled: mine && !shooting,
                    label: mine
                      ? `${photo ? 'Chụp lại' : 'Chọn'} ô ${index + 1}`
                      : `${otherOwnerLabel}, ô ${index + 1}`,
                  }
                })}
                activeCell={activeCell}
                onSelect={(index) => {
                  if (shots[index]) handleRetakeCell(index)
                  else setSelectedCell(index)
                }}
              />
            )}
            {poseGuide && <div className="capture-reference-pose">{poseGuide}</div>}
          </div>
        )}

        <CaptureDock
          compact={isMobile}
          pose={poseGuide}
          quickActions={
            <>
              <button
                type="button"
                aria-pressed={ringLight}
                onClick={() => setRingLight((v) => !v)}
                aria-label={ringLight ? 'Tắt đèn màn hình' : 'Bật đèn màn hình'}
                title={ringLight ? 'Tắt đèn màn hình' : 'Bật đèn màn hình'}
                className={`grid size-11 shrink-0 place-items-center rounded-full ring-1 transition ${
                  ringLight
                    ? 'bg-[#FFC83D] text-[#3B2218] ring-[#3B2218]/20'
                    : 'bg-[#FAF5ED] text-[#2B1810] ring-[#3B2218]/12 hover:bg-white'
                }`}
              >
                <Sun className="size-4" />
              </button>
              {!isMobile && (
                <button
                  type="button"
                  onClick={switchCamera}
                  aria-label="Đổi camera"
                  title="Đổi camera"
                  className="grid size-11 shrink-0 place-items-center rounded-full bg-[#FAF5ED] text-[#2B1810] ring-1 ring-[#3B2218]/12 transition hover:bg-white"
                >
                  <SwitchCamera className="size-4" />
                </button>
              )}
            </>
          }
        >
          {showShutter && (
            <ShutterButton
              disabled={!cameraReady || Boolean(cameraError) || shooting}
              onClick={() => {
                unlockAudio()
                void runSequence([targetCell])
              }}
            />
          )}

          {!instantCapture && !shooting && !allDone && (
            <>
              <button
                type="button"
                aria-label="Chụp liên tiếp"
                disabled={!cameraReady || Boolean(cameraError)}
                onClick={() => {
                  unlockAudio()
                  void runSequence(indices.filter((idx) => !shots[idx]))
                }}
                className="inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-full bg-[#FFC83D] px-2 py-2 text-xs font-bold text-[#3B2218] shadow-sm transition-colors hover:bg-[#FFB703] disabled:opacity-50 sm:px-4 sm:text-sm md:flex-none"
              >
                <Play className="size-3.5 shrink-0" />
                <span>Liên tiếp</span>
              </button>
              <button
                type="button"
                aria-label="Chụp từng tấm"
                disabled={!cameraReady || Boolean(cameraError)}
                onClick={() => {
                  unlockAudio()
                  void runSequence([targetCell])
                }}
                className="inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-full bg-[#3B2218] px-2 py-2 text-xs font-bold text-[#F1E6D6] transition hover:bg-[#4B2C1F] disabled:opacity-50 sm:px-4 sm:text-sm md:flex-none"
              >
                <Camera className="size-4 shrink-0" />
                <span>Từng tấm</span>
              </button>
            </>
          )}

          {!instantCapture && shooting && (
            <button
              type="button"
              onClick={handleCancel}
              className="inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-full bg-[#3B2218] px-4 py-2 text-sm font-bold text-[#F1E6D6] transition hover:bg-[#4B2C1F] md:flex-none"
            >
              <X className="size-4 shrink-0" />
              <span>Hủy lượt chụp</span>
            </button>
          )}

          {!shooting && allDone && (
            <>
              <button
                type="button"
                onClick={handleResetAll}
                aria-label="Chụp lại tất cả"
                title="Chụp lại tất cả"
                className="grid size-11 shrink-0 place-items-center rounded-full bg-[#FAF5ED] text-[#2B1810] ring-1 ring-[#3B2218]/12 transition hover:bg-white"
              >
                <RefreshCw className="size-4" />
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={handleFinishClick}
                className="inline-flex min-h-11 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-full bg-[#FFC83D] px-2 py-2 text-center text-xs md:px-5 md:py-2.5 md:text-sm font-bold text-[#3B2218] shadow-sm transition hover:bg-[#FFB703] hover:shadow-[0_6px_16px_-4px_rgba(245,180,17,0.5)] active:bg-[#E5A300] disabled:opacity-50 md:flex-none"
              >
                <span>{busy ? 'Đang gửi ảnh...' : finishLabel}</span>
                <ArrowRight className="size-4 shrink-0" />
              </button>
            </>
          )}
        </CaptureDock>

        {!isMobile && !showFullStrip && (
          <div className="capture-result-column flex flex-col items-center gap-3 md:sticky md:top-20 md:col-start-2 md:row-span-2 md:row-start-1">
            <div className="capture-result-card silver-bezel w-full rounded-2xl p-2 lg:p-2.5">
              <div className="capture-result-screen rounded-xl bg-[#1D100B] p-2 shadow-[inset_0_8px_22px_rgba(0,0,0,0.75)] lg:p-2.5">
                <div className="capture-result-strip relative w-full overflow-hidden rounded-sm bg-white">
                  {layout.cells.map((cell, i) => {
                    const mine = indices.includes(i)
                    const shot = shots[i]
                    const isNext = !allDone && targetCell === i

                    return (
                      <div
                        key={i}
                        className={`absolute overflow-hidden rounded bg-[#26150E] select-none transition ${
                          isNext ? 'z-20 ring-2 ring-[#FFC83D]' : 'z-10'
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
                                mine ? 'text-[#F1E6D6]' : 'text-[#FFC83D]'
                              }`}
                            >
                              {i + 1}
                            </span>
                            {mine && (
                              <button
                                type="button"
                                disabled={shooting}
                                onClick={() => handleRetakeCell(i)}
                                aria-label={`Chụp lại ô ${i + 1}`}
                                title="Chụp lại"
                                className="absolute right-1.5 bottom-1.5 z-20 grid size-7 place-items-center rounded-full bg-black/80 text-[#F1E6D6] transition hover:bg-[#FFC83D] hover:text-[#3B2218]"
                              >
                                <RotateCcw className="h-3 w-3" />
                              </button>
                            )}
                          </>
                        ) : (
                          <button
                            type="button"
                            disabled={!mine || shooting}
                            onClick={() => {
                              if (mine && !shooting) setSelectedCell(i)
                            }}
                            className={`flex h-full w-full flex-col items-center justify-center gap-0.5 transition ${
                              mine
                                ? 'text-[#F1E6D6] hover:bg-[#3B2218]'
                                : 'cursor-default text-[#FFC83D]'
                            }`}
                          >
                            <span className="text-sm font-bold tabular-nums">{i + 1}</span>
                            <span className="text-[10px] font-semibold">
                              {mine ? 'Chọn ô này' : otherOwnerLabel}
                            </span>
                          </button>
                        )}
                      </div>
                    )
                  })}
                  <div
                    className="pointer-events-none absolute inset-x-0 bottom-0 flex items-center justify-center px-2 text-center text-xs font-extrabold uppercase text-[#2B1810]"
                    style={{ height: `${footerPct}%` }}
                  >
                    <StripCaption />
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
