import { motion } from 'framer-motion'
import { ArrowDown, ArrowLeft, Check, Copy, Download, RotateCcw, Share2, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import {
  canvasToBlob,
  exportStripDataUrl,
  renderStripCanvas,
  type RenderStripInput,
} from '../../lib/stripRenderer'

interface DispenserRevealModalProps {
  renderInput: RenderStripInput
  onClose: () => void
}

function makeFilename(ext: 'png' | 'jpg') {
  return `cham-${Date.now()}.${ext}`
}

export function DispenserRevealModal({ renderInput, onClose }: DispenserRevealModalProps) {
  const [stripCanvas, setStripCanvas] = useState<HTMLCanvasElement | null>(null)
  const [previewUrl, setPreviewUrl] = useState('')
  const [phase, setPhase] = useState<'preparing' | 'dispensing' | 'ready'>('preparing')
  const [copied, setCopied] = useState(false)
  const [replayKey, setReplayKey] = useState(0)
  const [err, setErr] = useState('')
  const renderInputRef = useRef(renderInput)

  useEffect(() => {
    renderInputRef.current = renderInput
  }, [renderInput])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  useEffect(() => {
    let alive = true
    let timer = 0

    renderStripCanvas({ ...renderInputRef.current, pixelRatio: 2 })
      .then((canvas) => {
        if (!alive) return
        setStripCanvas(canvas)
        setPreviewUrl(exportStripDataUrl(canvas, 'png'))
        setPhase('dispensing')

        timer = window.setTimeout(() => {
          if (alive) setPhase('ready')
        }, 3700)
      })
      .catch(() => {
        if (alive) setErr('Không thể tạo ảnh. Vui lòng thử lại.')
      })

    return () => {
      alive = false
      if (timer) window.clearTimeout(timer)
    }
  }, [replayKey])

  const downloadFormat = (format: 'png' | 'jpeg') => {
    if (!stripCanvas) return
    const url = exportStripDataUrl(stripCanvas, format)
    const a = document.createElement('a')
    a.href = url
    a.download = makeFilename(format === 'jpeg' ? 'jpg' : 'png')
    a.click()
  }

  const copyToClipboard = async () => {
    if (!stripCanvas || !navigator.clipboard?.write) {
      setErr('Trình duyệt chưa hỗ trợ sao chép trực tiếp. Hãy dùng nút Tải PNG.')
      return
    }
    try {
      const blob = await canvasToBlob(stripCanvas, 'image/png')
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })])
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      setErr('Không thể sao chép trực tiếp. Hãy dùng nút Tải PNG.')
    }
  }

  const shareStrip = async () => {
    if (!stripCanvas || !navigator.share) return
    try {
      const blob = await canvasToBlob(stripCanvas, 'image/png')
      const file = new File([blob], makeFilename('png'), { type: 'image/png' })
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ title: 'Ảnh từ CHẠM', files: [file] })
      }
    } catch {
      // User cancelled share dialog
    }
  }

  const handleReplay = () => {
    setErr('')
    setPhase('preparing')
    setReplayKey((k) => k + 1)
  }

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col items-center justify-center overflow-y-auto px-4 py-6"
      style={{
        background: 'radial-gradient(circle at 50% 35%, #a11a22 0%, #680b11 70%, #4a070b 100%)',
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
          className="inline-flex items-center gap-1.5 rounded-full bg-black/35 px-3.5 py-2 text-xs font-semibold text-white backdrop-blur-md transition hover:bg-black/55"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Chỉnh sửa lại
        </button>

        <button
          type="button"
          onClick={onClose}
          className="inline-flex items-center gap-1.5 rounded-full bg-black/35 px-3.5 py-2 text-xs font-semibold text-white backdrop-blur-md transition hover:bg-black/55"
          aria-label="Đóng"
        >
          <X className="h-4 w-4" /> Đóng
        </button>
      </div>

      {/* Brushed Metal Plaque */}
      <div className="relative mt-8 mb-4 flex flex-col items-center rounded-sm px-6 py-2.5 text-center shadow-[0_6px_16px_rgba(0,0,0,0.4),inset_0_1px_0_rgba(255,255,255,0.6)]"
        style={{
          background: 'linear-gradient(180deg, #ded9d3 0%, #c0b8af 55%, #a89f96 100%)',
        }}
      >
        <span className="text-[11px] font-extrabold tracking-[0.14em] text-[#1c1a18] uppercase">
          {phase === 'ready' ? 'Ảnh của bạn đã sẵn sàng' : 'Nhận ảnh tại đây'}
        </span>
        <ArrowDown className="mt-1 h-4 w-4 text-[#1c1a18]" />
      </div>

      {/* Stainless-Steel Recessed Dispenser Chute */}
      <div
        className="relative w-full max-w-[260px] rounded-md p-[14px] shadow-[0_24px_50px_rgba(0,0,0,0.55),inset_0_1px_1px_rgba(255,255,255,0.65)] sm:max-w-[290px]"
        style={{
          background:
            'linear-gradient(135deg, #d7d3cd 0%, #6f6a64 24%, #cac5be 48%, #413d39 76%, #a6a098 100%)',
        }}
      >
        {/* Inner Deep Metallic Cavity */}
        <div
          className="relative flex h-[390px] w-full items-start justify-center overflow-hidden rounded-[3px] shadow-[inset_0_12px_28px_rgba(0,0,0,0.85),inset_8px_0_18px_rgba(0,0,0,0.5),inset_-8px_0_18px_rgba(0,0,0,0.5)] sm:h-[430px]"
          style={{
            background:
              'linear-gradient(180deg, #12100f 0%, #2a2623 14%, #4f4944 52%, #6d665f 86%, #23201e 100%)',
          }}
        >
          {/* Side Recessed Walls Shading */}
          <div className="pointer-events-none absolute inset-y-0 left-0 z-10 w-5 bg-gradient-to-r from-black/45 to-transparent" />
          <div className="pointer-events-none absolute inset-y-0 right-0 z-10 w-5 bg-gradient-to-l from-black/45 to-transparent" />

          {/* Top Dark Feed Slit */}
          <div className="pointer-events-none absolute inset-x-0 top-0 z-30 h-5 bg-gradient-to-b from-black via-black/85 to-transparent" />

          {/* Bottom Tray Shelf Lip */}
          <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 h-6 bg-gradient-to-t from-black/70 via-black/30 to-transparent" />

          {err && (
            <div className="z-40 m-4 rounded-xl bg-rose-950/90 p-3 text-center text-xs font-medium text-rose-100">
              {err}
            </div>
          )}

          {/* Sliding Photo Strip */}
          {previewUrl && (
            <motion.div
              key={replayKey}
              initial={{ y: '-104%', rotate: 0 }}
              animate={
                phase === 'dispensing' || phase === 'ready'
                  ? { y: 24, rotate: phase === 'ready' ? -1.4 : 0 }
                  : { y: '-104%', rotate: 0 }
              }
              transition={{
                y: { duration: 3.55, ease: [0.24, 0.08, 0.32, 1] },
                rotate: { duration: 0.45, ease: 'easeOut' },
              }}
              className="relative z-20 flex max-h-[370px] justify-center px-6 sm:max-h-[405px]"
            >
              <img
                src={previewUrl}
                alt="Dải ảnh hoàn chỉnh"
                className="max-h-[360px] w-auto rounded-[2px] shadow-[0_14px_26px_rgba(0,0,0,0.65)] sm:max-h-[395px]"
              />
            </motion.div>
          )}
        </div>
      </div>

      {/* Status while dispensing OR Download actions once revealed */}
      <div className="mt-6 flex min-h-[104px] w-full max-w-lg flex-col items-center justify-center">
        {phase !== 'ready' ? (
          <p className="text-sm font-semibold tracking-wide text-white/90">
            {phase === 'preparing' ? 'Đang chuẩn bị ảnh...' : 'Ảnh đang ra, chờ một chút...'}
          </p>
        ) : (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25 }}
            className="flex w-full flex-col items-center gap-3"
          >
            <div className="flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={() => downloadFormat('png')}
                className="inline-flex items-center gap-2 rounded-full bg-white px-6 py-3 text-sm font-bold text-[#161616] shadow-lg transition hover:bg-[#f6f1eb]"
              >
                <Download className="h-4 w-4 text-[#ff4655]" /> Tải ảnh PNG
              </button>

              <button
                type="button"
                onClick={() => downloadFormat('jpeg')}
                className="inline-flex items-center gap-2 rounded-full bg-[#161616] px-5 py-3 text-sm font-semibold text-white shadow-lg transition hover:bg-black"
              >
                <Download className="h-4 w-4" /> Tải JPG
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={copyToClipboard}
                className="inline-flex items-center gap-1.5 rounded-full bg-black/35 px-4 py-2 text-xs font-semibold text-white backdrop-blur-md transition hover:bg-black/55"
              >
                {copied ? (
                  <Check className="h-3.5 w-3.5 text-emerald-400" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                {copied ? 'Đã sao chép' : 'Sao chép ảnh'}
              </button>

              {typeof navigator !== 'undefined' && 'share' in navigator && (
                <button
                  type="button"
                  onClick={shareStrip}
                  className="inline-flex items-center gap-1.5 rounded-full bg-black/35 px-4 py-2 text-xs font-semibold text-white backdrop-blur-md transition hover:bg-black/55"
                >
                  <Share2 className="h-3.5 w-3.5" /> Chia sẻ
                </button>
              )}

              <button
                type="button"
                onClick={handleReplay}
                className="inline-flex items-center gap-1.5 rounded-full bg-black/35 px-4 py-2 text-xs font-semibold text-white backdrop-blur-md transition hover:bg-black/55"
              >
                <RotateCcw className="h-3.5 w-3.5" /> Xem lại
              </button>
            </div>
          </motion.div>
        )}
      </div>
    </div>
  )
}
