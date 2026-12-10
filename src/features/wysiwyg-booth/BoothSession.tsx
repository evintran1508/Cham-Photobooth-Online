import {
  Camera,
  Check,
  FlipHorizontal2,
  Grid2x2,
  Image as ImageIcon,
  Power,
  RefreshCw,
  Shuffle,
  SwitchCamera,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { cellCount, getLayout } from '../../lib/layouts'
import { playBeep, playShutter } from '../../lib/sound'
import { useBooth } from '../../store'
import { captureVideoFrame, useCamera, type FacingMode } from '../camera/useCamera'
import { PosePicker } from '../meme-pose/PosePicker'
import { PosePromptModal } from '../meme-pose/PosePromptModal'
import { MEME_PRESETS } from '../meme-pose/presets'
import { WysiwygFrameStage } from './WysiwygFrameStage'

interface BoothSessionProps {
  /** Indices owned by the current person */
  indices: number[]
  /** Pre-filled shots from another participant */
  preFilledShots?: Record<number, string>
  finishLabel: string
  busy?: boolean
  onFinish: (shots: Record<number, string>) => void
}

export function BoothSession({
  indices,
  preFilledShots = {},
  finishLabel,
  busy = false,
  onFinish,
}: BoothSessionProps) {
  const {
    layoutId,
    countdown,
    setCountdown,
    soundEnabled,
    setSoundEnabled,
    memePose,
    updateMemePose,
    setPoseForCell,
    shuffleAllCellPoses,
  } = useBooth()

  const layout = getLayout(layoutId)
  const [facing, setFacing] = useState<FacingMode>('user')
  const { error: cameraError, attachVideo } = useCamera(facing)
  const localVideoRef = useRef<HTMLVideoElement | null>(null)
  const cancelRef = useRef(false)

  const [shots, setShots] = useState<Record<number, string>>(() => ({ ...preFilledShots }))
  const [selectedCell, setSelectedCell] = useState<number>(() => indices[0] ?? 0)
  const [shooting, setShooting] = useState(false)
  const [countVal, setCountVal] = useState(0)
  const [flash, setFlash] = useState(false)
  const [promptOpen, setPromptOpen] = useState(true)
  const [pickerOpen, setPickerOpen] = useState(false)

  const takenCount = indices.filter((idx) => Boolean(shots[idx])).length
  const allDone = takenCount === indices.length
  const nextPendingCell = indices.find((idx) => !shots[idx]) ?? null

  const activeCell = shooting
    ? selectedCell
    : !shots[selectedCell] && indices.includes(selectedCell)
      ? selectedCell
      : nextPendingCell

  const soundRef = useRef(soundEnabled)
  useEffect(() => {
    soundRef.current = soundEnabled
  }, [soundEnabled])

  const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))

  const runSequence = useCallback(
    async (targetIndices: number[]) => {
      if (shooting || !localVideoRef.current || cameraError) return
      cancelRef.current = false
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
    onFinish(mineOnly)
  }

  const allMemes = [...MEME_PRESETS, ...memePose.customMemes]
  const activePoseId =
    activeCell !== null ? (memePose.cellPoses[activeCell] ?? memePose.selectedId) : memePose.selectedId
  const activeMeme = allMemes.find((m) => m.id === activePoseId) ?? allMemes[0]

  const shuffleMeme = () => {
    if (allMemes.length <= 1) return
    const others = allMemes.filter((m) => m.id !== activeMeme?.id)
    const next = others[Math.floor(Math.random() * others.length)]
    if (next) {
      if (activeCell !== null) setPoseForCell(activeCell, next.id)
      else updateMemePose({ selectedId: next.id })
    }
  }

  const togglePoseGuide = () => {
    if (memePose.enabled) {
      updateMemePose({ enabled: false })
      setPickerOpen(false)
    } else {
      shuffleAllCellPoses(cellCount(layout))
      updateMemePose({ enabled: true })
    }
  }

  return (
    <div className="mx-auto flex max-w-4xl flex-col items-center gap-5 pb-28 md:pb-8">
      <PosePromptModal
        open={promptOpen}
        onAccept={() => {
          shuffleAllCellPoses(cellCount(layout))
          updateMemePose({ enabled: true })
          setPromptOpen(false)
        }}
        onDecline={() => {
          updateMemePose({ enabled: false })
          setPromptOpen(false)
        }}
      />

      {/* Brushed Silver Studio Control Strip */}
      <div className="silver-panel flex w-full flex-wrap items-center justify-between gap-2 rounded-2xl px-3.5 py-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setFacing((f) => (f === 'user' ? 'environment' : 'user'))}
            className="inline-flex items-center gap-1.5 rounded-full bg-white/80 px-3 py-1.5 text-xs font-semibold text-[#171514] ring-1 ring-black/10 transition hover:bg-white"
          >
            <SwitchCamera className="h-3.5 w-3.5" /> Đổi cam
          </button>

          <button
            type="button"
            onClick={() => setSoundEnabled(!soundEnabled)}
            className="inline-flex items-center gap-1.5 rounded-full bg-white/80 px-3 py-1.5 text-xs font-semibold text-[#171514] ring-1 ring-black/10 transition hover:bg-white"
          >
            {soundEnabled ? (
              <Volume2 className="h-3.5 w-3.5 text-[#9e1a22]" />
            ) : (
              <VolumeX className="h-3.5 w-3.5 text-[#4a433d]" />
            )}
            {soundEnabled ? 'Âm bật' : 'Tắt tiếng'}
          </button>

          <div className="inline-flex rounded-full bg-[#c4bdb4] p-0.5">
            {[3, 5, 10].map((sec) => (
              <button
                key={sec}
                type="button"
                onClick={() => setCountdown(sec)}
                className={`rounded-full px-2.5 py-1 text-xs font-bold tabular-nums transition ${
                  countdown === sec
                    ? 'bg-white text-[#171514] shadow-xs'
                    : 'text-[#332e2a] hover:text-[#171514]'
                }`}
              >
                {sec}s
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
              className="inline-flex items-center gap-1.5 rounded-full bg-[#171514] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[#332e2a]"
            >
              <Grid2x2 className="h-3.5 w-3.5" />
              {pickerOpen ? 'Ẩn kho ảnh' : 'Chọn ảnh pose'}
            </button>
          )}
        </div>
      </div>

      {/* Expandable Image-Only Pose Picker */}
      {memePose.enabled && pickerOpen && (
        <div className="w-full max-w-2xl">
          <PosePicker activeCell={activeCell} onClose={() => setPickerOpen(false)} />
        </div>
      )}

      {cameraError && (
        <div className="silver-panel w-full max-w-md rounded-2xl p-4 text-sm font-semibold text-[#9e1a22]">
          {cameraError}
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

        {/* Brushed Steel Photobooth Bay (tight wrap around strip) */}
        <div
          className="silver-bezel w-full rounded-2xl p-3"
          style={{ maxWidth: layout.width <= 630 ? '390px' : '500px' }}
        >
          <div className="rounded-xl bg-[#1b1817] p-2.5 shadow-[inset_0_8px_22px_rgba(0,0,0,0.75)]">
            <WysiwygFrameStage
              layout={layout}
              frameId="classic-white"
              filterId="none"
              editableIndices={indices}
              activeCell={activeCell}
              shots={shots}
              countdownValue={countVal}
              flash={flash}
              localVideoRef={localVideoRef}
              attachLocalVideo={attachVideo}
              mirrorLocal={facing === 'user'}
              onRetakeCell={handleRetakeCell}
              onSelectCell={(idx) => !shooting && setSelectedCell(idx)}
            />
          </div>
        </div>

        {/* Right Sticky Column on Desktop; Docked Capsule on Mobile so shutter never requires scrolling */}
        <div className="flex w-full max-w-[390px] flex-col gap-4 md:sticky md:top-20 md:w-64 md:shrink-0">
          {/* Primary Shutter Dock */}
          <div className="silver-panel fixed inset-x-4 bottom-3 z-30 mx-auto flex max-w-md flex-col gap-2 rounded-2xl p-3 shadow-[0_14px_34px_rgba(0,0,0,0.45)] md:static md:mx-0 md:max-w-none md:gap-2.5 md:p-3.5 md:shadow-none">
            {!shooting && !allDone && (
              <>
                <button
                  type="button"
                  disabled={Boolean(cameraError)}
                  onClick={() => runSequence(indices.filter((idx) => !shots[idx]))}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#9e1a22] px-5 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-[#171514] disabled:cursor-not-allowed disabled:bg-[#b8b0a7] disabled:text-[#2e2925]"
                >
                  <Camera className="h-4 w-4" />
                  {takenCount === 0
                    ? `Chụp ${indices.length} tấm`
                    : `Chụp tiếp ${indices.length - takenCount} ô`}
                </button>

                {activeCell !== null && (
                  <button
                    type="button"
                    disabled={Boolean(cameraError)}
                    onClick={() => runSequence([activeCell])}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-white/85 px-4 py-2.5 text-xs font-bold text-[#171514] ring-1 ring-black/12 transition hover:bg-white disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    Chụp riêng ô #{activeCell + 1}
                  </button>
                )}
              </>
            )}

            {shooting && (
              <button
                type="button"
                onClick={handleCancel}
                className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#171514] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#9e1a22]"
              >
                <X className="h-4 w-4" /> Hủy lượt chụp
              </button>
            )}

            {!shooting && allDone && (
              <>
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleFinishClick}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#9e1a22] px-5 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-[#171514] disabled:opacity-40"
                >
                  <Check className="h-4 w-4" />
                  {busy ? 'Đang gửi ảnh...' : finishLabel}
                </button>
                <button
                  type="button"
                  onClick={handleResetAll}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-white/85 px-4 py-2.5 text-xs font-bold text-[#171514] ring-1 ring-black/12 transition hover:bg-white"
                >
                  <RefreshCw className="h-3.5 w-3.5" /> Chụp lại tất cả
                </button>
              </>
            )}
          </div>

          {/* Desktop image-only pose plaque */}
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
    </div>
  )
}
