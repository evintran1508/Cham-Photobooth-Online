import { motion } from 'framer-motion'
import {
  ArrowDown,
  ArrowLeft,
  Bookmark,
  Check,
  Copy,
  Images,
  RotateCcw,
  X,
} from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { PhotoDownloads } from '../../components/PhotoDownloads'
import { PhotoViewer } from '../../components/PhotoViewer'
import { copyPngBlobToClipboard, supportsClipboardImageWrite } from '../../lib/photoDownload'
import { saveStripRecord } from '../../lib/savedHistory'
import { playPrintDone, playPrintStrip } from '../../lib/sound'
import {
  canvasToBlob,
  renderStripPackage,
  type RenderStripInput,
} from '../../lib/stripRenderer'
import { useBooth } from '../../store'

interface DispenserRevealModalProps {
  renderInput: RenderStripInput
  onClose: () => void
}

export function DispenserRevealModal({ renderInput, onClose }: DispenserRevealModalProps) {
  const nav = useNavigate()
  const autoSave = useBooth((s) => s.autoSave)
  const soundEnabled = useBooth((s) => s.soundEnabled)
  const [stripBlob, setStripBlob] = useState<Blob | null>(null)
  const [cellBlobs, setCellBlobs] = useState<Blob[] | null>(null)
  const [filename] = useState(() => `cham-${Date.now()}`)
  const [previewUrl, setPreviewUrl] = useState('')
  const [viewerOpen, setViewerOpen] = useState(false)
  const [phase, setPhase] = useState<'preparing' | 'dispensing' | 'ready'>('preparing')
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved'>('idle')
  const [copied, setCopied] = useState(false)
  const [replayKey, setReplayKey] = useState(0)
  const [err, setErr] = useState('')
  const renderInputRef = useRef(renderInput)
  const savedRef = useRef(false)
  const soundRef = useRef(soundEnabled)
  const dispenseTimerRef = useRef(0)
  const prefersReducedMotion =
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true
  const canCopyImage = supportsClipboardImageWrite()

  useEffect(() => {
    soundRef.current = soundEnabled
  }, [soundEnabled])

  useEffect(() => {
    if (phase === 'dispensing') return playPrintStrip(soundRef.current)
    if (phase === 'ready') return playPrintDone(soundRef.current)
    return undefined
  }, [phase, replayKey])

  useEffect(() => {
    renderInputRef.current = renderInput
  }, [renderInput])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !viewerOpen) onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose, viewerOpen])

  useEffect(() => {
    let alive = true
    let url = ''

    renderStripPackage({ ...renderInputRef.current, pixelRatio: 2 })
      .then(async ({ stripCanvas: canvas, cellCanvases: cells }) => {
        const png = await canvasToBlob(canvas)
        if (!alive) return
        url = URL.createObjectURL(png)
        setStripBlob(png)
        setPreviewUrl(url)

        if (prefersReducedMotion) {
          setPhase('ready')
        } else {
          setPhase('dispensing')
          dispenseTimerRef.current = window.setTimeout(() => {
            if (alive) setPhase('ready')
          }, 3700)
        }

        const outputs: Blob[] = []
        for (const cell of cells) {
          if (!alive) return
          try {
            outputs.push(await canvasToBlob(cell))
          } catch {
            // Keep the strip and the successfully encoded photos available.
          }
        }
        if (alive) setCellBlobs(outputs)
      })
      .catch(() => {
        if (alive) setErr('Không thể tạo ảnh. Vui lòng thử lại.')
      })

    return () => {
      alive = false
      if (dispenseTimerRef.current) {
        window.clearTimeout(dispenseTimerRef.current)
        dispenseTimerRef.current = 0
      }
      if (url) URL.revokeObjectURL(url)
    }
  }, [prefersReducedMotion, replayKey])

  const persistToHistory = useCallback(
    async (stripBlob: Blob, cellBlobs: Blob[]) => {
      if (savedRef.current) return
      savedRef.current = true
      setSaveState('saving')
      setErr('')
      try {
        const meta = renderInputRef.current
        await saveStripRecord({
          layoutId: meta.layout.id,
          frameId: meta.frame.id,
          filterId: meta.filter.id,
          caption: meta.caption,
          dateText: meta.dateText,
          stripBlob,
          cellBlobs,
        })
        setSaveState('saved')
      } catch {
        savedRef.current = false
        setSaveState('idle')
        setErr('Không lưu được vào Kho ảnh. Nhấn Lưu vào Kho ảnh để thử lại.')
      }
    },
    [],
  )

  useEffect(() => {
    if (autoSave && stripBlob && cellBlobs && !savedRef.current) {
      void persistToHistory(stripBlob, cellBlobs)
    }
  }, [autoSave, cellBlobs, persistToHistory, stripBlob])

  const saveToHistory = async () => {
    if (!stripBlob || !cellBlobs || saveState !== 'idle') return
    await persistToHistory(stripBlob, cellBlobs)
  }

  const skipDispensing = () => {
    if (phase !== 'dispensing') return
    if (dispenseTimerRef.current) {
      window.clearTimeout(dispenseTimerRef.current)
      dispenseTimerRef.current = 0
    }
    setPhase('ready')
  }

  const copyToClipboard = async () => {
    if (!stripBlob || !canCopyImage) {
      setErr('Trình duyệt chưa hỗ trợ sao chép trực tiếp. Hãy dùng nút Tải Ảnh.')
      return
    }
    try {
      await copyPngBlobToClipboard(stripBlob)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      setErr('Không thể sao chép trực tiếp. Hãy dùng nút Tải Ảnh.')
    }
  }

  const handleReplay = () => {
    setViewerOpen(false)
    setErr('')
    setStripBlob(null)
    setCellBlobs(null)
    setPreviewUrl('')
    setPhase('preparing')
    setReplayKey((k) => k + 1)
  }

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col items-center justify-start overflow-y-auto px-4 py-6 sm:justify-center"
      style={{
        background: 'radial-gradient(circle at 50% 35%, #4B2C1F 0%, #3B2218 68%, #26150E 100%)',
      }}
      role="dialog"
      aria-modal="true"
      aria-label="Nhận ảnh photobooth"
    >
      {/* Top Bar Actions */}
      <div className="fixed top-4 right-4 left-4 z-30 mx-auto flex max-w-2xl items-center justify-between">
        <button
          type="button"
          onClick={onClose}
          aria-label="Chỉnh sửa lại"
          title="Chỉnh sửa lại"
          className="inline-flex h-10 w-10 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-full bg-black/35 text-xs font-semibold text-white backdrop-blur-md transition hover:bg-black/55 sm:h-auto sm:w-auto sm:px-3.5 sm:py-2"
        >
          <ArrowLeft className="h-4 w-4 shrink-0 sm:h-3.5 sm:w-3.5" />
          <span className="hidden sm:inline">Chỉnh sửa lại</span>
        </button>

        <button
          type="button"
          onClick={onClose}
          aria-label="Đóng"
          title="Đóng"
          className="inline-flex h-10 w-10 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-full bg-black/35 text-xs font-semibold text-white backdrop-blur-md transition hover:bg-black/55 sm:h-auto sm:w-auto sm:px-3.5 sm:py-2"
        >
          <X className="h-4 w-4 shrink-0" />
          <span className="hidden sm:inline">Đóng</span>
        </button>
      </div>

      {/* Brushed Metal Plaque */}
      <div
        className="relative mt-11 mb-3 flex flex-col items-center rounded-sm px-6 py-2.5 text-center shadow-[0_6px_16px_rgba(0,0,0,0.4),inset_0_1px_0_rgba(255,255,255,0.6)] sm:mt-10 sm:mb-4"
        style={{
          background: 'linear-gradient(180deg, #F7EFE3 0%, #EFE2D0 55%, #DFD0BC 100%)',
        }}
      >
        <span className="text-[11px] font-extrabold tracking-[0.14em] text-[#2B1810] uppercase">
          {phase === 'ready' ? 'Ảnh của bạn đã sẵn sàng' : 'Nhận ảnh tại đây'}
        </span>
        <ArrowDown className="mt-1 h-4 w-4 text-[#2B1810]" />
      </div>

      {/* Stainless-Steel Recessed Dispenser Chute */}
      <div
        className="relative w-full max-w-[260px] shrink-0 rounded-md p-[14px] shadow-[0_24px_50px_rgba(0,0,0,0.55),inset_0_1px_1px_rgba(255,250,242,0.65)] sm:max-w-[290px]"
        style={{
          background:
            'linear-gradient(135deg, #F1E6D6 0%, #B79C82 24%, #E4D4BE 48%, #6E5340 76%, #C9B199 100%)',
        }}
      >
        {/* Inner Deep Metallic Cavity */}
        <div
          className="relative flex h-[min(360px,45dvh)] w-full items-start justify-center overflow-hidden rounded-[3px] shadow-[inset_0_12px_28px_rgba(0,0,0,0.85),inset_8px_0_18px_rgba(0,0,0,0.5),inset_-8px_0_18px_rgba(0,0,0,0.5)] sm:h-[min(400px,50dvh)]"
          style={{
            background:
              'linear-gradient(180deg, #160C08 0%, #26150E 14%, #3B2218 52%, #4B2C1F 86%, #1D100B 100%)',
          }}
        >
          {/* Side Recessed Walls Shading */}
          <div className="pointer-events-none absolute inset-y-0 left-0 z-10 w-5 bg-gradient-to-r from-black/45 to-transparent" />
          <div className="pointer-events-none absolute inset-y-0 right-0 z-10 w-5 bg-gradient-to-l from-black/45 to-transparent" />

          {/* Top Dark Feed Slit */}
          <div className="pointer-events-none absolute inset-x-0 top-0 z-30 h-5 bg-gradient-to-b from-black via-black/85 to-transparent" />

          {/* Bottom Tray Shelf Lip */}
          <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 h-6 bg-gradient-to-t from-black/70 via-black/30 to-transparent" />

          {err && phase === 'preparing' && (
            <div className="z-40 m-4 rounded-xl bg-rose-950/90 p-3 text-center text-xs font-medium text-rose-100">
              {err}
            </div>
          )}

          {/* Sliding Photo Strip */}
          {previewUrl && (
            <motion.div
              key={replayKey}
              initial={prefersReducedMotion ? { y: 20, rotate: -1.4 } : { y: '-104%', rotate: 0 }}
              animate={
                phase === 'dispensing' || phase === 'ready'
                  ? { y: 20, rotate: phase === 'ready' ? -1.4 : 0 }
                  : { y: '-104%', rotate: 0 }
              }
              transition={
                prefersReducedMotion
                  ? { duration: 0 }
                  : {
                      y: { duration: phase === 'ready' ? 0.25 : 3.55, ease: [0.24, 0.08, 0.32, 1] },
                      rotate: { duration: 0.45, ease: 'easeOut' },
                    }
              }
              className="relative z-20 flex max-h-[min(340px,42dvh)] justify-center px-6 sm:max-h-[min(380px,47dvh)]"
            >
              <button
                type="button"
                aria-label={phase === 'ready' ? 'Phóng to ảnh photobooth' : 'Chạm để xem ngay'}
                aria-haspopup={phase === 'ready' ? 'dialog' : undefined}
                onClick={() => {
                  if (phase === 'dispensing') skipDispensing()
                  else if (phase === 'ready') setViewerOpen(true)
                }}
                className="rounded-sm cursor-pointer enabled:focus-visible:outline-2 enabled:focus-visible:outline-offset-2 enabled:focus-visible:outline-white"
              >
                <img
                  src={previewUrl}
                  alt="Dải ảnh hoàn chỉnh"
                  className="max-h-[min(330px,40dvh)] w-auto rounded-[2px] shadow-[0_14px_26px_rgba(0,0,0,0.65)] sm:max-h-[min(365px,45dvh)]"
                />
              </button>
            </motion.div>
          )}
        </div>
      </div>

      {viewerOpen && phase === 'ready' && (
        <PhotoViewer src={previewUrl} title="Ảnh photobooth" onClose={() => setViewerOpen(false)} />
      )}

      {/* Status while dispensing OR Download & Save actions once revealed */}
      <div className="relative z-30 mt-5 flex min-h-[104px] w-full max-w-lg shrink-0 flex-col items-center justify-center pb-6">
        {phase !== 'ready' ? (
          <div className="flex flex-col items-center gap-2">
            <p className="text-sm font-semibold tracking-wide text-white/90">
              {phase === 'preparing' ? 'Đang chuẩn bị ảnh...' : 'Ảnh đang ra, chờ một chút...'}
            </p>
            {phase === 'dispensing' && (
              <button
                type="button"
                onClick={skipDispensing}
                className="rounded-full bg-white/15 px-3.5 py-1.5 text-xs font-semibold text-white/95 ring-1 ring-white/25 transition hover:bg-white/25"
              >
                Chạm để xem ngay
              </button>
            )}
          </div>
        ) : (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25 }}
            className="flex w-full flex-col items-center gap-3"
          >
            {stripBlob && (
              <PhotoDownloads
                base={filename}
                stripBlob={stripBlob}
                light
                shareStrip
                extraAction={
                  <button
                    type="button"
                    disabled={!cellBlobs || saveState !== 'idle'}
                    onClick={() => void saveToHistory()}
                    className={`inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-4 py-2.5 text-xs font-bold shadow-lg transition ${
                      saveState === 'saved'
                        ? 'bg-emerald-700 text-white'
                        : 'bg-[#26150E] text-[#F1E6D6] ring-1 ring-[#F1E6D6]/20 hover:bg-[#1D100B] disabled:opacity-65'
                    }`}
                  >
                    {saveState === 'saved' ? (
                      <Check className="size-4 shrink-0" />
                    ) : (
                      <Bookmark className="size-4 shrink-0" />
                    )}
                    {saveState === 'saving'
                      ? 'Đang lưu...'
                      : saveState === 'saved'
                        ? 'Đã lưu'
                        : 'Lưu vào Kho ảnh'}
                  </button>
                }
              />
            )}

            {err && <p role="status" className="text-center text-xs text-white">{err}</p>}
            {!autoSave && saveState === 'idle' && !err && (
              <p className="text-center text-xs text-white/90">
                Lưu vào Kho ảnh để tải từng ảnh đơn sau này.
              </p>
            )}

            <div className="flex flex-wrap items-center justify-center gap-2">
              {saveState === 'saved' && (
                <button
                  type="button"
                  onClick={() => {
                    onClose()
                    nav('/history')
                  }}
                  aria-label="Xem kho ảnh"
                  title="Xem kho ảnh"
                  className="inline-flex h-10 w-10 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-full bg-white/18 text-xs font-semibold text-white ring-1 ring-white/25 backdrop-blur-md transition hover:bg-white/28 sm:h-auto sm:w-auto sm:px-4 sm:py-2"
                >
                  <Images className="h-4 w-4 shrink-0 sm:h-3.5 sm:w-3.5" />
                  <span className="hidden sm:inline">Xem kho ảnh</span>
                </button>
              )}

              {canCopyImage && (
                <button
                  type="button"
                  onClick={copyToClipboard}
                  aria-label={copied ? 'Đã sao chép' : 'Sao chép ảnh'}
                  title={copied ? 'Đã sao chép' : 'Sao chép ảnh'}
                  className="inline-flex h-10 w-10 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-full bg-black/35 text-xs font-semibold text-white backdrop-blur-md transition hover:bg-black/55 sm:h-auto sm:w-auto sm:px-4 sm:py-2"
                >
                  {copied ? (
                    <Check className="h-4 w-4 shrink-0 text-emerald-400 sm:h-3.5 sm:w-3.5" />
                  ) : (
                    <Copy className="h-4 w-4 shrink-0 sm:h-3.5 sm:w-3.5" />
                  )}
                  <span className="hidden sm:inline">{copied ? 'Đã sao chép' : 'Sao chép ảnh'}</span>
                </button>
              )}

              <button
                type="button"
                onClick={handleReplay}
                aria-label="Xem lại"
                title="Xem lại"
                className="inline-flex h-10 w-10 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-full bg-black/35 text-xs font-semibold text-white backdrop-blur-md transition hover:bg-black/55 sm:h-auto sm:w-auto sm:px-4 sm:py-2"
              >
                <RotateCcw className="h-4 w-4 shrink-0 sm:h-3.5 sm:w-3.5" />
                <span className="hidden sm:inline">Xem lại</span>
              </button>
            </div>
          </motion.div>
        )}
      </div>
    </div>
  )
}
