import { motion } from 'framer-motion'
import {
  ArrowDown,
  ArrowLeft,
  Bookmark,
  Check,
  Copy,
  Film,
  QrCode,
  RotateCcw,
  X,
} from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { CopyTextButton } from '../../components/CopyTextButton'
import { PhotoDownloads } from '../../components/PhotoDownloads'
import { PhotoViewer } from '../../components/PhotoViewer'
import { VideoPreviewDialog } from '../../components/VideoPreviewDialog'
import { createQrExport } from '../../lib/api'
import { renderBtsVideoBlob, supportsBtsVideoExport } from '../../lib/btsVideo'
import {
  copyPngBlobToClipboard,
  supportsClipboardImageWrite,
} from '../../lib/photoDownload'
import { saveStripRecord, updateSavedStripMedia } from '../../lib/savedHistory'
import {
  loadChamLogo,
  renderSocialCardCanvas,
  type SocialBackdrop,
  type SocialFormat,
} from '../../lib/socialExport'
import { playPrintDone, playPrintStrip } from '../../lib/sound'
import {
  canvasToBlob,
  renderStripPackage,
  type RenderStripInput,
} from '../../lib/stripRenderer'
import { useBooth } from '../../store'

interface DispenserRevealModalProps {
  renderInput: RenderStripInput
  photoTitle?: string
  motionClips?: Record<number, string[]>
  existingRecordId?: string | null
  onSavedRecord?: (id: string) => void
  onClose: () => void
}

export function DispenserRevealModal({
  renderInput,
  photoTitle,
  motionClips,
  existingRecordId,
  onSavedRecord,
  onClose,
}: DispenserRevealModalProps) {
  const nav = useNavigate()
  const autoSave = useBooth((s) => s.autoSave)
  const soundEnabled = useBooth((s) => s.soundEnabled)
  const [stripBlob, setStripBlob] = useState<Blob | null>(null)
  const [cellBlobs, setCellBlobs] = useState<Blob[] | null>(null)
  const [filename] = useState(() => `cham-${Date.now()}`)
  const [previewUrl, setPreviewUrl] = useState('')
  const [exportFormat, setExportFormat] = useState<SocialFormat>('original')
  const [socialBackdrop, setSocialBackdrop] = useState<SocialBackdrop>('ambient')
  const [formattedBlob, setFormattedBlob] = useState<Blob | null>(null)
  const [formattedUrl, setFormattedUrl] = useState('')
  const [viewerOpen, setViewerOpen] = useState(false)
  const [phase, setPhase] = useState<'preparing' | 'dispensing' | 'ready'>('preparing')
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved'>('idle')
  const [copied, setCopied] = useState(false)
  const [replayKey, setReplayKey] = useState(0)
  const [err, setErr] = useState('')

  const [videoState, setVideoState] = useState<'idle' | 'rendering' | 'ready' | 'error'>('idle')
  const [videoProgress, setVideoProgress] = useState(0)
  const [videoResult, setVideoResult] = useState<{ blob: Blob; ext: 'mp4' | 'webm' } | null>(null)
  const [videoOpen, setVideoOpen] = useState(false)
  const [videoPreviewUrl, setVideoPreviewUrl] = useState('')
  const videoUrlRef = useRef<string | null>(null)

  const [qrState, setQrState] = useState<'idle' | 'uploading' | 'ready' | 'error'>('idle')
  const [qrData, setQrData] = useState<{ url: string; qrImage: string; hasVideo: boolean } | null>(null)
  const qrDialogRef = useRef<HTMLDialogElement>(null)

  const stripCanvasRef = useRef<HTMLCanvasElement | null>(null)
  const renderInputRef = useRef(renderInput)
  const savedRef = useRef(false)
  const savedRecordIdRef = useRef<string | null>(existingRecordId ?? null)
  const videoResultRef = useRef<{ blob: Blob; ext: 'mp4' | 'webm' } | null>(null)
  const videoPromiseRef = useRef<Promise<{ blob: Blob; ext: 'mp4' | 'webm' } | null> | null>(null)
  const autoVideoStartedRef = useRef(false)
  const mountedRef = useRef(true)
  const soundRef = useRef(soundEnabled)
  const dispenseTimerRef = useRef(0)
  const prefersReducedMotion =
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true
  const canCopyImage = supportsClipboardImageWrite()
  const hasMotionFrames =
    Boolean(motionClips) &&
    Object.values(motionClips ?? {}).some((frames) => Array.isArray(frames) && frames.length >= 2)
  const canExportVideo = hasMotionFrames && supportsBtsVideoExport()

  const revokeVideoPreviewUrl = useCallback(() => {
    if (videoUrlRef.current) {
      URL.revokeObjectURL(videoUrlRef.current)
      videoUrlRef.current = null
    }
    setVideoPreviewUrl('')
  }, [])

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      if (videoUrlRef.current) {
        URL.revokeObjectURL(videoUrlRef.current)
        videoUrlRef.current = null
      }
    }
  }, [])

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
      if (e.key === 'Escape' && !viewerOpen && !videoOpen && qrState !== 'ready') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose, qrState, videoOpen, viewerOpen])

  useEffect(() => {
    let alive = true
    let url = ''

    renderStripPackage({ ...renderInputRef.current, pixelRatio: 2 })
      .then(async ({ stripCanvas: canvas, cellCanvases: cells }) => {
        stripCanvasRef.current = canvas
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
            // Keep the strip and successfully encoded photos available.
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

  // Render Story 9:16 or Post 4:5 card whenever format/backdrop changes
  useEffect(() => {
    if (exportFormat === 'original' || !stripCanvasRef.current) return
    let alive = true
    let nextUrl = ''
    const renderCard = async () => {
      const logoImg =
        socialBackdrop === 'cocoa' || socialBackdrop === 'cream' ? await loadChamLogo() : null
      if (!alive || !stripCanvasRef.current) return
      const cardCanvas = renderSocialCardCanvas(
        stripCanvasRef.current,
        exportFormat,
        socialBackdrop,
        logoImg,
      )
      const blob = await canvasToBlob(cardCanvas)
      if (!alive) return
      nextUrl = URL.createObjectURL(blob)
      setFormattedBlob(blob)
      setFormattedUrl(nextUrl)
    }
    void renderCard().catch(() => {})
    return () => {
      alive = false
      if (nextUrl) URL.revokeObjectURL(nextUrl)
    }
  }, [exportFormat, socialBackdrop, stripBlob])

  useEffect(() => {
    const dialog = qrDialogRef.current
    if (!dialog) return
    if (qrState === 'ready' && qrData && !dialog.open) dialog.showModal()
    else if (qrState !== 'ready' && dialog.open) dialog.close()
  }, [qrData, qrState])

  const persistToHistory = useCallback(
    async (targetStripBlob: Blob, targetCellBlobs: Blob[]) => {
      if (savedRef.current) return
      savedRef.current = true
      setSaveState('saving')
      setErr('')
      try {
        const meta = renderInputRef.current
        const videoSnapshot = videoResultRef.current
        const patch = {
          layoutId: meta.layout.id,
          frameId: meta.frame.id,
          filterId: meta.filter.id,
          caption: meta.caption,
          title: photoTitle?.trim() || undefined,
          dateText: meta.dateText,
          stripBlob: targetStripBlob,
          cellBlobs: targetCellBlobs,
          videoBlob: videoSnapshot?.blob,
          videoExt: videoSnapshot?.ext,
        }

        let recordId = savedRecordIdRef.current
        if (recordId) {
          const updated = await updateSavedStripMedia(recordId, patch)
          if (!updated) recordId = null
        }
        if (!recordId) {
          const saved = await saveStripRecord(patch)
          recordId = saved.id
        }

        savedRecordIdRef.current = recordId
        onSavedRecord?.(recordId)

        // Close the race window if BTS video finished while the strip save was in flight
        if (!videoSnapshot && videoResultRef.current) {
          void updateSavedStripMedia(recordId, {
            videoBlob: videoResultRef.current.blob,
            videoExt: videoResultRef.current.ext,
          }).catch(() => {})
        }

        if (mountedRef.current) setSaveState('saved')
      } catch {
        savedRef.current = false
        if (mountedRef.current) {
          setSaveState('idle')
          setErr('Không lưu được vào Kho ảnh. Nhấn Lưu vào Kho ảnh để thử lại.')
        }
      }
    },
    [onSavedRecord, photoTitle],
  )

  useEffect(() => {
    if (autoSave && stripBlob && cellBlobs && !savedRef.current) {
      void persistToHistory(stripBlob, cellBlobs)
    }
  }, [autoSave, cellBlobs, persistToHistory, stripBlob])

  const activeBlob = exportFormat === 'original' ? stripBlob : formattedBlob ?? stripBlob
  const activePreviewUrl = exportFormat === 'original' ? previewUrl : formattedUrl || previewUrl
  const activeFilename =
    exportFormat === 'original' ? filename : `${filename}-${exportFormat}`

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
    if (!activeBlob || !canCopyImage) {
      setErr('Trình duyệt chưa hỗ trợ sao chép trực tiếp. Hãy dùng nút Tải Ảnh.')
      return
    }
    try {
      await copyPngBlobToClipboard(activeBlob)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      setErr('Không thể sao chép trực tiếp. Hãy dùng nút Tải Ảnh.')
    }
  }

  const openVideoPreview = useCallback(
    (res: { blob: Blob; ext: 'mp4' | 'webm' }) => {
      revokeVideoPreviewUrl()
      const nextUrl = URL.createObjectURL(res.blob)
      videoUrlRef.current = nextUrl
      setVideoPreviewUrl(nextUrl)
      setVideoOpen(true)
    },
    [revokeVideoPreviewUrl],
  )

  const closeVideoPreview = useCallback(() => {
    setVideoOpen(false)
    revokeVideoPreviewUrl()
  }, [revokeVideoPreviewUrl])

  const generateVideoBlob = useCallback(
    async (options: { silent?: boolean; openPreview?: boolean } = {}) => {
      if (!hasMotionFrames || !motionClips) return null
      if (videoResultRef.current) {
        if (options.openPreview && mountedRef.current) {
          openVideoPreview(videoResultRef.current)
        }
        return videoResultRef.current
      }
      if (videoPromiseRef.current) {
        const existing = await videoPromiseRef.current
        if (existing && options.openPreview && mountedRef.current) {
          openVideoPreview(existing)
        }
        return existing
      }

      if (!options.silent && mountedRef.current) setErr('')
      if (mountedRef.current) {
        setVideoState('rendering')
        setVideoProgress(0)
      }

      const task = (async () => {
        try {
          const res = await renderBtsVideoBlob(renderInputRef.current, motionClips, (pct) => {
            if (mountedRef.current) setVideoProgress(pct)
          })
          // Always persist rendered BTS video to IndexedDB even if modal closed early
          videoResultRef.current = res
          if (savedRecordIdRef.current) {
            void updateSavedStripMedia(savedRecordIdRef.current, {
              videoBlob: res.blob,
              videoExt: res.ext,
            }).catch(() => {})
          }
          if (mountedRef.current) {
            setVideoResult(res)
            setVideoState('ready')
            // Invalidate any QR cached earlier before the BTS video finished rendering
            setQrData((prev) => (prev && !prev.hasVideo ? null : prev))
            if (options.openPreview) {
              openVideoPreview(res)
            }
          }
          return res
        } catch {
          if (mountedRef.current) {
            setVideoState(options.silent ? 'idle' : 'error')
            if (!options.silent) {
              setErr('Không tạo được video hậu trường trên trình duyệt này.')
            }
          }
          return null
        } finally {
          videoPromiseRef.current = null
        }
      })()

      videoPromiseRef.current = task
      return task
    },
    [hasMotionFrames, motionClips, openVideoPreview],
  )

  useEffect(() => {
    if (
      !canExportVideo ||
      autoVideoStartedRef.current ||
      videoResultRef.current ||
      !stripBlob ||
      !cellBlobs ||
      (autoSave && saveState === 'idle') ||
      (autoSave && saveState === 'saving')
    ) {
      return
    }
    autoVideoStartedRef.current = true
    const timer = window.setTimeout(() => {
      void generateVideoBlob({ silent: true, openPreview: false })
    }, 0)
    return () => window.clearTimeout(timer)
  }, [autoSave, canExportVideo, cellBlobs, generateVideoBlob, saveState, stripBlob])

  const handleExportVideo = async () => {
    if (videoResultRef.current) {
      openVideoPreview(videoResultRef.current)
      return
    }
    await generateVideoBlob({ silent: false, openPreview: true })
  }

  const handleShareQr = async () => {
    if (!activeBlob) return
    const currentVideo = videoResultRef.current ?? videoResult
    if (qrData && (!currentVideo || qrData.hasVideo)) {
      setQrState('ready')
      return
    }
    setErr('')
    setQrState('uploading')
    try {
      const exported = await createQrExport(activeBlob, currentVideo)
      const { toDataURL } = await import('qrcode')
      const qrImage = await toDataURL(exported.url, { width: 360, margin: 4 })
      if (!mountedRef.current) return
      setQrData({ url: exported.url, qrImage, hasVideo: Boolean(currentVideo) })
      setQrState('ready')
    } catch {
      if (!mountedRef.current) return
      setQrState('error')
      setErr('Chưa tạo được mã QR tải ảnh. Hãy thử lại hoặc dùng nút Tải Ảnh.')
    }
  }

  const handleReplay = () => {
    setViewerOpen(false)
    setErr('')
    setStripBlob(null)
    setCellBlobs(null)
    setPreviewUrl('')
    setExportFormat('original')
    setFormattedBlob(null)
    setFormattedUrl('')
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

      {/* Centered Dispenser Chute with floating icon-only utilities beside the frame */}
      <div className="relative z-20 mt-11 flex w-full max-w-2xl flex-col items-center pb-6 sm:mt-10">
        {/* Brushed Metal Plaque */}
        <div
          className="relative mb-3 flex flex-col items-center rounded-sm px-6 py-2.5 text-center shadow-[0_6px_16px_rgba(0,0,0,0.4),inset_0_1px_0_rgba(255,255,255,0.6)] sm:mb-4"
          style={{
            background: 'linear-gradient(180deg, #F7EFE3 0%, #EFE2D0 55%, #DFD0BC 100%)',
          }}
        >
          <span className="text-[11px] font-extrabold tracking-[0.14em] text-[#2B1810] uppercase">
            {phase === 'ready' ? 'Ảnh của bạn đã sẵn sàng' : 'Nhận ảnh tại đây'}
          </span>
          <ArrowDown className="mt-1 h-4 w-4 text-[#2B1810]" />
        </div>

        {/* Stainless-Steel Recessed Dispenser Chute + Side Floating Icon Rail */}
        <div className="relative flex items-center justify-center">
          <div
            className="relative w-[260px] shrink-0 rounded-md p-[14px] shadow-[0_24px_50px_rgba(0,0,0,0.55),inset_0_1px_1px_rgba(255,250,242,0.65)] sm:w-[290px]"
            style={{
              background:
                'linear-gradient(135deg, #F1E6D6 0%, #B79C82 24%, #E4D4BE 48%, #6E5340 76%, #C9B199 100%)',
            }}
          >
            <div
              className="relative flex h-[min(340px,42dvh)] w-full items-start justify-center overflow-hidden rounded-[3px] shadow-[inset_0_12px_28px_rgba(0,0,0,0.85),inset_8px_0_18px_rgba(0,0,0,0.5),inset_-8px_0_18px_rgba(0,0,0,0.5)] sm:h-[min(390px,48dvh)]"
              style={{
                background:
                  'linear-gradient(180deg, #160C08 0%, #26150E 14%, #3B2218 52%, #4B2C1F 86%, #1D100B 100%)',
              }}
            >
              <div className="pointer-events-none absolute inset-y-0 left-0 z-10 w-5 bg-gradient-to-r from-black/45 to-transparent" />
              <div className="pointer-events-none absolute inset-y-0 right-0 z-10 w-5 bg-gradient-to-l from-black/45 to-transparent" />
              <div className="pointer-events-none absolute inset-x-0 top-0 z-30 h-5 bg-gradient-to-b from-black via-black/85 to-transparent" />
              <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 h-6 bg-gradient-to-t from-black/70 via-black/30 to-transparent" />

              {err && phase === 'preparing' && (
                <div className="z-40 m-4 rounded-xl bg-rose-950/90 p-3 text-center text-xs font-medium text-rose-100">
                  {err}
                </div>
              )}

              {activePreviewUrl && (
                <motion.div
                  key={replayKey}
                  initial={prefersReducedMotion ? { y: 20, rotate: -1.4 } : { y: '-104%', rotate: 0 }}
                  animate={
                    phase === 'dispensing' || phase === 'ready'
                      ? { y: 20, rotate: phase === 'ready' && exportFormat === 'original' ? -1.4 : 0 }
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
                  className="relative z-20 flex max-h-[min(320px,39dvh)] justify-center px-6 sm:max-h-[min(368px,45dvh)]"
                >
                  <button
                    type="button"
                    aria-label={phase === 'ready' ? 'Phóng to ảnh photobooth' : 'Chạm để xem ngay'}
                    aria-haspopup={phase === 'ready' ? 'dialog' : undefined}
                    onClick={() => {
                      if (phase === 'dispensing') skipDispensing()
                      else if (phase === 'ready') setViewerOpen(true)
                    }}
                    className="cursor-pointer rounded-sm enabled:focus-visible:outline-2 enabled:focus-visible:outline-offset-2 enabled:focus-visible:outline-white"
                  >
                    <img
                      src={activePreviewUrl}
                      alt="Dải ảnh hoàn chỉnh"
                      className="max-h-[min(310px,37dvh)] w-auto rounded-[2px] shadow-[0_14px_26px_rgba(0,0,0,0.65)] sm:max-h-[min(352px,43dvh)]"
                    />
                  </button>
                </motion.div>
              )}
            </div>
          </div>

          {/* Icon-only utility buttons floating beside the frame (desktop/tablet) */}
          {phase === 'ready' && (
            <motion.div
              initial={{ opacity: 0, x: -8 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.22 }}
              className="absolute left-full top-1/2 ml-3.5 hidden -translate-y-1/2 flex-col gap-2.5 sm:flex"
            >
              {canExportVideo && (
                <button
                  type="button"
                  disabled={videoState === 'rendering'}
                  onClick={() => void handleExportVideo()}
                  aria-label={
                    videoState === 'rendering'
                      ? `Đang dựng video hậu trường ${videoProgress}%`
                      : videoResult
                        ? 'Video hậu trường đã sẵn sàng · Xem video'
                        : 'Video hậu trường'
                  }
                  title={
                    videoState === 'rendering'
                      ? `Đang dựng video hậu trường ${videoProgress}%`
                      : videoResult
                        ? 'Video hậu trường đã sẵn sàng · Xem video'
                        : 'Video hậu trường'
                  }
                  className={`grid size-10 place-items-center rounded-full text-[#FFC83D] ring-1 transition disabled:opacity-60 ${
                    videoResult
                      ? 'bg-[#FFC83D]/20 ring-[#FFC83D]/60 hover:bg-[#FFC83D]/30'
                      : 'bg-black/40 ring-white/20 hover:bg-black/65 hover:ring-[#FFC83D]/50'
                  }`}
                >
                  {videoState === 'rendering' ? (
                    <span className="text-[10px] font-bold tabular-nums">{videoProgress}%</span>
                  ) : (
                    <Film className="size-4" />
                  )}
                </button>
              )}

              <button
                type="button"
                disabled={qrState === 'uploading'}
                onClick={() => void handleShareQr()}
                aria-label={qrState === 'uploading' ? 'Đang tạo mã QR' : 'Nhận qua QR'}
                title={qrState === 'uploading' ? 'Đang tạo mã QR' : 'Nhận qua QR'}
                className="grid size-10 place-items-center rounded-full bg-black/40 text-white ring-1 ring-white/20 transition hover:bg-black/65 hover:ring-white/40 disabled:opacity-60"
              >
                <QrCode className="size-4" />
              </button>

              {canCopyImage && (
                <button
                  type="button"
                  onClick={copyToClipboard}
                  aria-label={copied ? 'Đã sao chép ảnh' : 'Sao chép ảnh'}
                  title={copied ? 'Đã sao chép ảnh' : 'Sao chép ảnh'}
                  className="grid size-10 place-items-center rounded-full bg-black/40 text-white ring-1 ring-white/20 transition hover:bg-black/65 hover:ring-white/40"
                >
                  {copied ? (
                    <Check className="size-4 text-emerald-300" />
                  ) : (
                    <Copy className="size-4" />
                  )}
                </button>
              )}

              <button
                type="button"
                onClick={handleReplay}
                aria-label="Xem lại hiệu ứng in"
                title="Xem lại hiệu ứng in"
                className="grid size-10 place-items-center rounded-full bg-black/40 text-white ring-1 ring-white/20 transition hover:bg-black/65 hover:ring-white/40"
              >
                <RotateCcw className="size-4" />
              </button>
            </motion.div>
          )}
        </div>

        {/* Bottom controls: format, backdrop, download & save (no blurred box) */}
        <div className="relative z-30 mt-5 flex min-h-[110px] w-full max-w-md flex-col items-center justify-center">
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
              {/* Export format segmented control */}
              <div
                role="group"
                aria-label="Tỉ lệ ảnh xuất"
                className="inline-flex items-center gap-1 rounded-full bg-black/35 p-1 ring-1 ring-white/15"
              >
                {[
                  { id: 'original' as const, label: 'Dải gốc' },
                  { id: 'story' as const, label: 'Story 9:16' },
                  { id: 'post' as const, label: 'Bài đăng 4:5' },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={exportFormat === opt.id}
                    onClick={() => {
                      setExportFormat(opt.id)
                      setQrData(null)
                      setQrState('idle')
                    }}
                    className={`rounded-full px-3.5 py-1.5 text-xs font-bold whitespace-nowrap transition ${
                      exportFormat === opt.id
                        ? 'bg-[#F1E6D6] text-[#2B1810] shadow-xs'
                        : 'text-white/80 hover:text-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              {exportFormat !== 'original' && (
                <div
                  role="group"
                  aria-label="Nền ảnh"
                  className="flex flex-wrap items-center justify-center gap-1.5"
                >
                  {[
                    {
                      id: 'ambient' as const,
                      label: 'Mờ từ ảnh',
                      swatch: 'bg-gradient-to-br from-[#FFC83D] via-[#B79C82] to-[#3B2218]',
                    },
                    {
                      id: 'cocoa' as const,
                      label: 'Nền cacao',
                      swatch: 'bg-[#3B2218] ring-1 ring-white/35',
                    },
                    {
                      id: 'cream' as const,
                      label: 'Giấy kem',
                      swatch: 'bg-[#F5ECE0] ring-1 ring-[#3B2218]/25',
                    },
                  ].map((bg) => (
                    <button
                      key={bg.id}
                      type="button"
                      aria-pressed={socialBackdrop === bg.id}
                      onClick={() => {
                        setSocialBackdrop(bg.id)
                        setQrData(null)
                        setQrState('idle')
                      }}
                      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap transition ${
                        socialBackdrop === bg.id
                          ? 'bg-white/20 text-white ring-1 ring-white/35'
                          : 'text-white/70 hover:bg-white/10 hover:text-white'
                      }`}
                    >
                      <span aria-hidden="true" className={`size-2.5 rounded-full ${bg.swatch}`} />
                      {bg.label}
                    </button>
                  ))}
                </div>
              )}

              {/* Primary actions: Download (+ Share) + Save/Open History */}
              {activeBlob && (
                <PhotoDownloads
                  base={activeFilename}
                  stripBlob={activeBlob}
                  light
                  shareStrip
                  extraAction={
                    <button
                      type="button"
                      disabled={saveState === 'saving' || (saveState === 'idle' && !cellBlobs)}
                      onClick={() => {
                        if (saveState === 'saved') {
                          onClose()
                          nav('/history')
                        } else {
                          void saveToHistory()
                        }
                      }}
                      className={`inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-4 py-2.5 text-xs font-bold transition ${
                        saveState === 'saved'
                          ? 'bg-emerald-500/20 text-emerald-200 ring-1 ring-emerald-400/35 hover:bg-emerald-500/30'
                          : 'bg-black/35 text-[#F1E6D6] ring-1 ring-white/20 hover:bg-black/55 disabled:opacity-55'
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
                          ? 'Đã lưu · Mở kho'
                          : 'Lưu kho ảnh'}
                    </button>
                  }
                />
              )}

              {/* Compact icon-only row fallback for narrow mobile screens */}
              <div className="flex items-center justify-center gap-2.5 sm:hidden">
                {canExportVideo && (
                  <button
                    type="button"
                    disabled={videoState === 'rendering'}
                    onClick={() => void handleExportVideo()}
                    aria-label={
                      videoState === 'rendering'
                        ? `Đang dựng video hậu trường ${videoProgress}%`
                        : videoResult
                          ? 'Video hậu trường đã sẵn sàng · Xem video'
                          : 'Video hậu trường'
                    }
                    title={
                      videoState === 'rendering'
                        ? `Đang dựng video hậu trường ${videoProgress}%`
                        : videoResult
                          ? 'Video hậu trường đã sẵn sàng · Xem video'
                          : 'Video hậu trường'
                    }
                    className={`grid size-10 place-items-center rounded-full text-[#FFC83D] ring-1 transition disabled:opacity-60 ${
                      videoResult
                        ? 'bg-[#FFC83D]/20 ring-[#FFC83D]/60 hover:bg-[#FFC83D]/30'
                        : 'bg-black/40 ring-white/20 hover:bg-black/65'
                    }`}
                  >
                    {videoState === 'rendering' ? (
                      <span className="text-[10px] font-bold tabular-nums">{videoProgress}%</span>
                    ) : (
                      <Film className="size-4" />
                    )}
                  </button>
                )}

                <button
                  type="button"
                  disabled={qrState === 'uploading'}
                  onClick={() => void handleShareQr()}
                  aria-label="Nhận qua QR"
                  title="Nhận qua QR"
                  className="grid size-10 place-items-center rounded-full bg-black/40 text-white ring-1 ring-white/20 transition hover:bg-black/65 disabled:opacity-60"
                >
                  <QrCode className="size-4" />
                </button>

                {canCopyImage && (
                  <button
                    type="button"
                    onClick={copyToClipboard}
                    aria-label={copied ? 'Đã sao chép ảnh' : 'Sao chép ảnh'}
                    title={copied ? 'Đã sao chép ảnh' : 'Sao chép ảnh'}
                    className="grid size-10 place-items-center rounded-full bg-black/40 text-white ring-1 ring-white/20 transition hover:bg-black/65"
                  >
                    {copied ? (
                      <Check className="size-4 text-emerald-300" />
                    ) : (
                      <Copy className="size-4" />
                    )}
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleReplay}
                  aria-label="Xem lại hiệu ứng in"
                  title="Xem lại hiệu ứng in"
                  className="grid size-10 place-items-center rounded-full bg-black/40 text-white ring-1 ring-white/20 transition hover:bg-black/65"
                >
                  <RotateCcw className="size-4" />
                </button>
              </div>

              {err && <p role="status" className="text-center text-xs text-rose-200">{err}</p>}
              {!autoSave && saveState === 'idle' && !err && (
                <p className="text-center text-[11px] text-white/80">
                  Lưu kho ảnh để tải từng ảnh đơn sau này.
                </p>
              )}
            </motion.div>
          )}
        </div>
      </div>

      {viewerOpen && phase === 'ready' && (
        <PhotoViewer
          src={activePreviewUrl}
          title="Ảnh photobooth"
          onClose={() => setViewerOpen(false)}
        />
      )}

      {/* Inline Scan-to-Phone QR Modal */}
      {qrData && (
        <dialog
          ref={qrDialogRef}
          aria-label="Mã QR tải ảnh nhanh"
          onCancel={(e) => {
            e.preventDefault()
            setQrState('idle')
          }}
          onClick={(e) => {
            if (e.target === e.currentTarget) setQrState('idle')
          }}
          className="fixed inset-0 m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-sm overflow-auto rounded-3xl bg-transparent p-0 backdrop:bg-black/70"
        >
          <div className="silver-panel space-y-4 rounded-3xl p-5 text-center text-[#2B1810]">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-bold">Quét QR lấy ảnh sang điện thoại</h2>
              <button
                type="button"
                aria-label="Đóng"
                onClick={() => setQrState('idle')}
                className="grid size-9 place-items-center rounded-full bg-[#FAF5ED] ring-1 ring-[#3B2218]/12"
              >
                <X className="size-4" />
              </button>
            </div>
            <img
              src={qrData.qrImage}
              alt="Mã QR tải ảnh"
              className="mx-auto aspect-square w-52 rounded-xl bg-white p-1"
            />
            <p className="text-xs text-[#63483B]">
              Link hết hạn tự động sau 24 giờ{qrData.hasVideo ? ' · Đã kèm video hậu trường' : ''}.
            </p>
            <div className="flex items-center gap-2 rounded-xl bg-[#FAF5ED] p-2.5 ring-1 ring-[#3B2218]/12">
              <p className="min-w-0 flex-1 select-all break-all font-mono text-[11px]">{qrData.url}</p>
              <CopyTextButton
                value={qrData.url}
                subject="link tải ảnh"
                className="grid size-9 shrink-0 place-items-center rounded-full bg-[#FFC83D] text-[#3B2218]"
              />
            </div>
          </div>
        </dialog>
      )}

      {/* In-page BTS Video Preview Dialog */}
      {videoResult && videoPreviewUrl && (
        <VideoPreviewDialog
          open={videoOpen}
          title={photoTitle?.trim() || 'Video hậu trường'}
          url={videoPreviewUrl}
          blob={videoResult.blob}
          ext={videoResult.ext}
          filename={`${filename}-bts.${videoResult.ext}`}
          onClose={closeVideoPreview}
        />
      )}
    </div>
  )
}
