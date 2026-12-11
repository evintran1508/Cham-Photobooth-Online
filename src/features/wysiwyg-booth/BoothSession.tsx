import { CountdownPicker } from '../../components/CountdownPicker'
import {
  AlertTriangle,
  ArrowRight,
  Camera,
  CheckCircle2,
  LogOut,
  Play,
  RefreshCw,
  RotateCcw,
  Settings,
  SwitchCamera,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { AutoSaveToggle } from '../../components/AutoSaveToggle'
import { ShutterButton } from '../../components/ShutterButton'
import { StripCaption } from '../../components/StripCaption'
import { cellCount, cellPositionPercent, FOOTER, getLayout } from '../../lib/layouts'
import { playBeep, playRoomLeave, playShutter, unlockAudio } from '../../lib/sound'
import { useIsMobile } from '../../lib/useIsMobile'
import { useBooth } from '../../store'
import { captureVideoFrame, useCamera, type FacingMode } from '../camera/useCamera'
import { CaptureResults } from '../camera/CaptureResults'
import { CaptureSettingsDialog } from '../camera/CaptureSettingsDialog'
import { MobileCapturePreview } from '../camera/MobileCapturePreview'
import { PoseGuide } from '../meme-pose/PoseGuide'
import { buildPoseRounds, type PoseRound } from '../meme-pose/presets'

interface BoothSessionProps {
  /** Indices owned by the current person */
  indices: number[]
  /** Pre-filled shots from another participant */
  preFilledShots?: Record<number, string>
  finishLabel: string
  busy?: boolean
  relayFirstCells?: number[]
  sharedPoses?: PoseRound[]
  modeLabel?: string
  otherOwnerLabel?: string
  onExit?: () => void
  exitLabel?: string
  onFinish: (shots: Record<number, string>, poses: PoseRound[]) => void
}

export function BoothSession({
  indices,
  preFilledShots = {},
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
    caption,
    soundEnabled,
    setSoundEnabled,
  } = useBooth()

  const layout = getLayout(layoutId)
  const total = cellCount(layout)
  const allIndices = Array.from({ length: total }, (_, i) => i)
  const footerPct = (FOOTER / layout.height) * 100

  const [rounds, setRounds] = useState(() => sharedPoses ?? buildPoseRounds(total, relayFirstCells))
  const [facing, setFacing] = useState<FacingMode>('user')
  const { error: cameraError, ready: cameraReady, attachVideo } = useCamera(facing)
  const localVideoRef = useRef<HTMLVideoElement | null>(null)
  const cancelRef = useRef(false)

  const [shots, setShots] = useState<Record<number, string>>(() => ({ ...preFilledShots }))
  const [selectedCell, setSelectedCell] = useState<number>(() => indices[0] ?? 0)
  const [shooting, setShooting] = useState(false)
  const [countVal, setCountVal] = useState(0)
  const [flash, setFlash] = useState(false)
  const [showFullStrip, setShowFullStrip] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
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

        if (localVideoRef.current) {
          const cellAspect = layout.cells[cellIdx]?.aspect ?? 4 / 3
          updated[cellIdx] = captureVideoFrame(
            localVideoRef.current,
            cellAspect,
            1080,
            facing === 'user',
          )
          setShots({ ...updated })
        }

        await wait(220)
        setFlash(false)
        await wait(450)
      }

      setCountVal(0)
      setShooting(false)

      const remaining = indices.find((idx) => !updated[idx])
      if (remaining !== undefined) setSelectedCell(remaining)
    },
    [cameraError, countdown, facing, indices, layout, shooting, shots],
  )

  const handleRetakeCell = (cellIdx: number) => {
    if (shooting) return
    setShots((prev) => {
      const next = { ...prev }
      delete next[cellIdx]
      return next
    })
    setSelectedCell(cellIdx)
  }

  const handleResetAll = () => {
    if (shooting) return
    setShots({ ...preFilledShots })
    setSelectedCell(indices[0] ?? 0)
  }

  const handleCancel = () => {
    cancelRef.current = true
    setCountVal(0)
    setFlash(false)
    setShooting(false)
  }

  const handleFinishClick = () => {
    const mineOnly: Record<number, string> = {}
    for (const idx of indices) {
      if (shots[idx]) mineOnly[idx] = shots[idx]
    }
    onFinish(mineOnly, rounds)
  }

  const mirrorLocal = facing === 'user'
  const switchCamera = () => setFacing((f) => (f === 'user' ? 'environment' : 'user'))
  const maxStripWidth = `min(100%, max(160px, calc((100dvh - 11rem) * ${(layout.width / layout.height).toFixed(4)} + 2.5rem)))`

  const settings = (
    <>
      {/* Countdown Timer */}
      <div className="space-y-2">
        <span className="block text-xs font-bold text-[#171514]">Đếm ngược mỗi tấm</span>
        <CountdownPicker value={countdown} onChange={setCountdown} disabled={shooting} />
      </div>

      <AutoSaveToggle />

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

  return (
    <div className={`mx-auto flex w-full max-w-5xl flex-col items-center md:gap-3.5 md:pb-6 lg:gap-4 lg:pb-8 ${isMobile ? 'mobile-capture-room' : ''}`}>
      {/* Compact Single-Row Top Bar matching LiveBooth */}
      <div className="silver-panel grid w-full grid-cols-[1fr_auto_1fr] shrink-0 items-center gap-2 rounded-b-xl px-2 md:rounded-2xl md:px-4 md:py-2.5">
        <div className="flex min-w-0 items-center justify-self-start">
          {allDone ? (
            <span className="inline-flex shrink-0 items-center gap-1.5 px-1 text-sm font-bold text-emerald-700 tabular-nums">
              <CheckCircle2 className="size-4.5 shrink-0" />
              <span>Đủ {indices.length}/{indices.length}</span>
            </span>
          ) : (
            <span className="inline-flex shrink-0 items-center rounded-full bg-white/85 px-3 py-1 text-xs font-bold tabular-nums text-[#4a433d]">
              {takenCount}/{indices.length}
            </span>
          )}
        </div>

        <span className="font-editorial justify-self-center text-2xl leading-none font-bold tracking-[0.04em] text-[#171514] sm:text-3xl">
          {modeLabel}
        </span>

        <div className="flex shrink-0 items-center gap-1.5 justify-self-end">
          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            aria-label="Cài đặt chụp"
            aria-haspopup="dialog"
            aria-expanded={settingsOpen}
            title="Cài đặt chụp"
            className="grid size-11 shrink-0 place-items-center rounded-full bg-[#171514] text-white transition hover:bg-[#9e1a22]"
          >
            <Settings className="size-4" />
          </button>

          {onExit && (
            <button
              type="button"
              onClick={() => {
                unlockAudio()
                playRoomLeave(soundRef.current)
                onExit()
              }}
              aria-label={exitLabel}
              title={exitLabel}
              className="grid size-11 shrink-0 place-items-center rounded-full bg-white/90 text-[#9e1a22] ring-1 ring-[#9e1a22]/25 transition hover:bg-[#9e1a22] hover:text-white"
            >
              <LogOut className="size-4" />
            </button>
          )}
        </div>
      </div>

      {settingsOpen && (
        <CaptureSettingsDialog title="Cài đặt chụp" onClose={() => setSettingsOpen(false)}>
          {settings}
        </CaptureSettingsDialog>
      )}

      {cameraError && (
        <div className="silver-panel flex w-full items-center gap-3 rounded-2xl p-4 text-sm font-semibold text-[#9e1a22]">
          <AlertTriangle className="h-4.5 w-4.5 shrink-0" />
          <span>{cameraError}</span>
        </div>
      )}

      {/* Main Capture Grid matching LiveCallStage */}
      <div className="mobile-capture-stage grid w-full gap-x-4 gap-y-3.5 md:grid-cols-[minmax(0,1fr)_220px] md:grid-rows-[auto_auto] md:items-start lg:grid-cols-[minmax(0,1fr)_300px] lg:gap-x-6 lg:gap-y-4">
        {isMobile ? (
          <div className="mobile-capture-visual w-full">
            <MobileCapturePreview
              layout={layout}
              showStrip={showFullStrip}
              onChangeView={setShowFullStrip}
              onSwitchCamera={switchCamera}
              shooting={shooting}
              activeCell={activeCell}
              hasShot={activeCell !== null && Boolean(shots[activeCell])}
              status={allDone ? '' : `Ô #${targetCell + 1}`}
              countVal={countVal}
              flash={flash}
              feed={
                <video
                  ref={setLocalVideoNode}
                  autoPlay
                  playsInline
                  muted
                  className="h-full w-full object-cover"
                  style={{ transform: mirrorLocal ? 'scaleX(-1)' : undefined }}
                />
              }
            >
              {layout.cells.map((cell, i) => {
                const mine = indices.includes(i)
                const shot = shots[i]
                return (
                  <div
                    key={i}
                    className="absolute overflow-hidden rounded bg-[#23201e] select-none"
                    style={cellPositionPercent(layout, cell)}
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
                          mine ? 'text-white' : 'cursor-default text-[#ffd84d]'
                        }`}
                      >
                        <span className="text-sm font-bold">#{i + 1}</span>
                      </button>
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
            <div className="rounded-xl bg-[#161413] p-2.5 shadow-[inset_0_8px_24px_rgba(0,0,0,0.8)] lg:p-3">
              <div
                className={`relative mx-auto aspect-[4/3] w-full max-w-[min(560px,calc(52dvh*4/3))] overflow-hidden rounded-xl bg-[#23201e] transition ${
                  !allDone
                    ? 'ring-2 ring-[#ff4655] ring-offset-2 ring-offset-[#161413]'
                    : 'ring-1 ring-white/12'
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

                {!allDone && (
                  <span className="pointer-events-none absolute right-2.5 bottom-2.5 rounded-full bg-[#9e1a22] px-2.5 py-0.5 text-[11px] font-bold text-white">
                    Lượt ô #{targetCell + 1}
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
                    label: mine ? `${photo ? 'Chụp lại' : 'Chọn'} ô ${index + 1}` : `${otherOwnerLabel}, ô ${index + 1}`,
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

        {/* Bottom Control Dock */}
        <div
          role="region"
          aria-label="Điều khiển chụp"
          className="mobile-capture-dock silver-panel grid rounded-t-xl md:col-start-1 md:row-start-2 md:grid-cols-[3rem_minmax(0,1fr)_3rem] md:gap-2.5 md:rounded-2xl md:p-3 lg:p-3.5"
        >
          <div
            className="mobile-capture-quick col-start-1 row-start-1 flex items-center gap-2"
          >
            {!isMobile && (
              <button
                type="button"
                onClick={switchCamera}
                aria-label="Đổi camera"
                title="Đổi camera"
                className="grid size-11 shrink-0 place-items-center rounded-full bg-white text-[#171514] ring-1 ring-black/12 transition hover:bg-white/80"
              >
                <SwitchCamera className="size-4" />
              </button>
            )}
          </div>

          <div
            className="mobile-capture-primary col-start-2 row-start-1 flex flex-wrap items-center justify-center gap-1 md:gap-2"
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
                  aria-label="Chụp tự động"
                  disabled={!cameraReady || Boolean(cameraError)}
                  onClick={() => {
                    unlockAudio()
                    void runSequence(indices.filter((idx) => !shots[idx]))
                  }}
                  className="inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-full bg-[#9e1a22] px-2 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-[#171514] disabled:opacity-50 sm:px-4 sm:text-sm md:flex-none"
                >
                  <Play className="size-3.5 shrink-0" />
                  <span><span className="hidden md:inline">Chụp </span>Tự động</span>
                </button>
                <button
                  type="button"
                  aria-label="Chụp thủ công"
                  disabled={!cameraReady || Boolean(cameraError)}
                  onClick={() => {
                    unlockAudio()
                    void runSequence([targetCell])
                  }}
                  className="inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-full bg-[#171514] px-2 py-2 text-xs font-bold text-white transition hover:bg-[#332e2a] disabled:opacity-50 sm:px-4 sm:text-sm md:flex-none"
                >
                  <Camera className="size-4 shrink-0" />
                  <span><span className="hidden md:inline">Chụp </span>Thủ công</span>
                </button>
              </>
            )}

            {!instantCapture && shooting && (
              <button
                type="button"
                onClick={handleCancel}
                className="inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-full bg-[#171514] px-4 py-2 text-sm font-bold text-white transition hover:bg-[#9e1a22] md:flex-none"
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
                  className="grid size-11 shrink-0 place-items-center rounded-full bg-white/90 text-[#171514] ring-1 ring-black/12 transition hover:bg-white"
                >
                  <RefreshCw className="size-4" />
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleFinishClick}
                  className="inline-flex min-h-11 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-full bg-[#9e1a22] px-2 py-2 text-center text-xs md:px-5 md:py-2.5 md:text-sm font-bold text-white shadow-sm transition hover:bg-[#171514] disabled:opacity-50 md:flex-none"
                >
                  <span>{busy ? 'Đang gửi ảnh...' : finishLabel}</span>
                  <ArrowRight className="size-4 shrink-0" />
                </button>
              </>
            )}
          </div>

        </div>

        {/* Desktop Right Sticky Strip */}
        {!isMobile && (
          <div className="flex flex-col items-center gap-3 md:sticky md:top-20 md:col-start-2 md:row-span-2 md:row-start-1">
            {poseGuide && (
              <div className="flex w-full items-center justify-between gap-2">
                <span className="text-xs font-bold">Gợi ý tạo dáng</span>
                {poseGuide}
              </div>
            )}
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
                    const mine = indices.includes(i)
                    const shot = shots[i]
                    const isNext = !allDone && targetCell === i

                    return (
                      <div
                        key={i}
                        className={`absolute overflow-hidden rounded bg-[#24211f] select-none transition ${
                          isNext ? 'z-20 ring-2 ring-[#ff4655]' : 'z-10'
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
                                onClick={() => handleRetakeCell(i)}
                                aria-label={`Chụp lại ô ${i + 1}`}
                                title="Chụp lại"
                                className="absolute right-1.5 bottom-1.5 z-20 grid size-7 place-items-center rounded-full bg-black/80 text-white transition hover:bg-[#9e1a22]"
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
                                ? 'text-white hover:bg-[#2f2b28]'
                                : 'cursor-default text-[#ffd84d]'
                            }`}
                          >
                            <span className="text-sm font-bold tabular-nums">#{i + 1}</span>
                            <span className="text-[10px] font-semibold">
                              {mine ? 'Chọn ô này' : otherOwnerLabel}
                            </span>
                          </button>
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
          </div>
        )}
      </div>
    </div>
  )
}
