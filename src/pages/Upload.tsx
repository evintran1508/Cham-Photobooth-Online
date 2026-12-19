import {
  ArrowLeft,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  ImagePlus,
  Trash2,
  Upload as UploadIcon,
  X,
} from 'lucide-react'
import { useCallback, useEffect, useRef, useState, type DragEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { StripCaption } from '../components/StripCaption'
import { cellCount, cellPositionPercent, FOOTER, getLayout, LAYOUTS } from '../lib/layouts'
import { isImageFile, processUploadedImage } from '../lib/uploadImage'
import { assignPhotosToSlots, clearSlot, resizeSlots, swapSlots } from '../lib/uploadSlots.mjs'
import { useViewportSize } from '../lib/useViewportSize'
import { useBooth } from '../store'

function computeLargeFrameScale(
  width: number,
  height: number,
  viewport: { width: number; height: number },
): number {
  const { width: vw, height: vh } = viewport
  let maxW: number
  let maxH: number

  if (vw < 768) {
    maxW = Math.max(220, Math.min(360, vw - 84))
    maxH = Math.max(340, Math.min(540, Math.round(vh * 0.64)))
  } else if (vw < 1024) {
    maxW = Math.max(280, Math.min(400, Math.round(vw * 0.44)))
    maxH = Math.max(440, Math.min(620, vh - 170))
  } else {
    maxW = 480
    maxH = Math.max(500, Math.min(700, vh - 160))
  }

  return Math.min(maxW / width, maxH / height)
}

export default function Upload() {
  const nav = useNavigate()
  const { layoutId, mode, photos, photosHydrated, setLayout, setMode, setPhotos } = useBooth()

  const layout = getLayout(layoutId)
  const total = cellCount(layout)
  const footerPct = (FOOTER / layout.height) * 100

  const [editedSlots, setEditedSlots] = useState<(string | null)[] | null>(() => {
    if (mode === 'upload' && photos.length > 0) {
      return resizeSlots(photos, total)
    }
    return null
  })
  const slots =
    editedSlots ??
    (mode === 'upload' && photosHydrated && photos.length > 0
      ? resizeSlots(photos, total)
      : resizeSlots([], total))
  const setSlots = useCallback(
    (updater: (string | null)[] | ((prev: (string | null)[]) => (string | null)[])) => {
      setEditedSlots((prev) => {
        if (prev !== null) {
          return typeof updater === 'function' ? updater(prev) : updater
        }
        const st = useBooth.getState()
        const count = cellCount(getLayout(st.layoutId))
        const base =
          st.mode === 'upload' && st.photosHydrated && st.photos.length > 0
            ? resizeSlots(st.photos, count)
            : resizeSlots([], count)
        return typeof updater === 'function' ? updater(base) : updater
      })
    },
    [],
  )
  const [processing, setProcessing] = useState(false)
  const [statusMessage, setStatusMessage] = useState<{ kind: 'error' | 'info'; text: string } | null>(
    null,
  )
  const [dropZoneActive, setDropZoneActive] = useState(false)
  const [dragFromCell, setDragFromCell] = useState<number | null>(null)
  const [dragOverCell, setDragOverCell] = useState<number | null>(null)
  const [fileOverCell, setFileOverCell] = useState<number | null>(null)
  const [pendingTargetCell, setPendingTargetCell] = useState<number | null>(null)

  const layoutScrollRef = useRef<HTMLDivElement>(null)
  const multiInputRef = useRef<HTMLInputElement>(null)
  const singleInputRef = useRef<HTMLInputElement>(null)
  const pendingTargetRef = useRef<number | null>(null)

  const viewport = useViewportSize()
  const previewScale = computeLargeFrameScale(layout.width, layout.height, viewport)
  const previewWidth = Math.round(layout.width * previewScale)
  const previewHeight = Math.round(layout.height * previewScale)

  const filledCount = slots.filter(Boolean).length
  const remainingCount = Math.max(0, total - filledCount)
  const allFilled = filledCount === total && total > 0
  const nextEmptyCell = slots.findIndex((item) => !item)

  const handleFiles = useCallback(
    async (fileList: FileList | File[], targetIndex?: number) => {
      const files = Array.from(fileList)
      if (files.length === 0) return

      const validImages = files.filter(isImageFile)
      const invalidCount = files.length - validImages.length

      if (validImages.length === 0) {
        setStatusMessage({
          kind: 'error',
          text: 'Vui lòng chọn tệp ảnh hợp lệ (JPG, PNG, WebP...).',
        })
        return
      }

      setProcessing(true)
      setStatusMessage(null)

      const encoded: string[] = []
      let failedCount = 0
      let heicFailedCount = 0

      for (const file of validImages) {
        try {
          encoded.push(await processUploadedImage(file))
        } catch (err) {
          if ((err as { code?: string } | null)?.code === 'HEIC_UNSUPPORTED') {
            heicFailedCount++
          } else {
            failedCount++
          }
        }
      }

      let overflowCount = 0
      if (encoded.length > 0) {
        setSlots((prev) => {
          const res = assignPhotosToSlots(prev, encoded, targetIndex)
          overflowCount = res.overflowCount
          return res.slots
        })
      }

      setProcessing(false)

      const notices: string[] = []
      if (invalidCount > 0) {
        notices.push(`Đã bỏ qua ${invalidCount} tệp không phải ảnh.`)
      }
      if (heicFailedCount > 0) {
        notices.push(
          `Trình duyệt này chưa giải mã được ${heicFailedCount} ảnh HEIC/HEIF từ iPhone. Hãy chuyển sang JPG/PNG hoặc mở bằng Safari.`,
        )
      }
      if (failedCount > 0) {
        notices.push(`Không thể đọc ${failedCount} ảnh, hãy thử ảnh khác.`)
      }
      if (overflowCount > 0) {
        notices.push(`Khung hiện tại đã đủ ảnh, còn dư ${overflowCount} ảnh chưa ghép.`)
      }

      if (notices.length > 0) {
        setStatusMessage({
          kind: (failedCount > 0 || heicFailedCount > 0) && encoded.length === 0 ? 'error' : 'info',
          text: notices.join(' '),
        })
      }
    },
    [setSlots],
  )

  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items
      if (!items) return
      const pastedFiles: File[] = []
      for (const item of Array.from(items)) {
        if (item.kind === 'file' && item.type.startsWith('image/')) {
          const f = item.getAsFile()
          if (f) pastedFiles.push(f)
        }
      }
      if (pastedFiles.length > 0) {
        e.preventDefault()
        void handleFiles(pastedFiles)
      }
    }
    window.addEventListener('paste', onPaste)
    return () => window.removeEventListener('paste', onPaste)
  }, [handleFiles])

  const selectLayout = (nextId: string) => {
    const nextLayout = getLayout(nextId)
    const nextTotal = cellCount(nextLayout)
    setLayout(nextId, { keepPhotos: true })
    setSlots((prev) => resizeSlots(prev, nextTotal))
    setStatusMessage(null)
  }

  const scrollLayouts = (dir: -1 | 1) => {
    layoutScrollRef.current?.scrollBy({ left: dir * 280, behavior: 'smooth' })
  }

  const openSingleSlotPicker = (index: number) => {
    pendingTargetRef.current = index
    setPendingTargetCell(index)
    singleInputRef.current?.click()
  }

  const handleCellDrop = (e: DragEvent<HTMLDivElement>, targetIdx: number) => {
    e.preventDefault()
    e.stopPropagation()
    setFileOverCell(null)
    setDragOverCell(null)

    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      setDragFromCell(null)
      void handleFiles(e.dataTransfer.files, targetIdx)
      return
    }

    if (dragFromCell !== null && dragFromCell !== targetIdx) {
      setSlots((prev) => swapSlots(prev, dragFromCell, targetIdx))
    }
    setDragFromCell(null)
  }

  const handleContinue = () => {
    if (!allFilled) return
    const finalPhotos = slots.filter((x): x is string => Boolean(x))
    if (finalPhotos.length !== total) return
    setMode('upload')
    setLayout(layout.id, { keepPhotos: true })
    setPhotos(finalPhotos)
    nav('/edit')
  }

  return (
    <section className="space-y-6 pb-12">
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => nav('/')}
            aria-label="Trang chủ"
            title="Trang chủ"
            className="silver-panel inline-flex h-9 w-9 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-full text-xs font-bold transition hover:brightness-105 sm:h-auto sm:w-auto sm:px-4 sm:py-2"
          >
            <ArrowLeft className="h-3.5 w-3.5 shrink-0 text-[#3B2218]" />
            <span className="hidden sm:inline">Trang chủ</span>
          </button>

          <span className="silver-panel inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-bold">
            <UploadIcon className="h-3.5 w-3.5 text-[#3B2218]" />
            <span className="font-editorial text-lg leading-none font-bold tracking-[0.03em] text-[#2B1810]">
              Upload
            </span>
          </span>
        </div>

        <div className="space-y-2">
          <h1 className="font-display text-2xl leading-tight font-extrabold tracking-tight text-[#F1E6D6] sm:text-4xl">
            Ghép ảnh vào khung
          </h1>
          <p className="text-sm text-[#D8C4AE]">
            Chọn bố cục, tải ảnh từ thiết bị và sắp xếp thứ tự trước khi trang trí khung.
          </p>
        </div>
      </div>

      {/* 1. Top Long Card: Layout Selector */}
      <div className="silver-panel min-w-0 space-y-3 rounded-2xl p-4 sm:p-5">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-[#2B1810]">Bố cục dải ảnh</h2>
            <p className="text-xs text-[#63483B]">
              Kéo ngang để xem thêm {LAYOUTS.length} kiểu khung · Đổi khung vẫn giữ ảnh đã tải
            </p>
          </div>
          <div className="hidden items-center gap-1.5 sm:flex">
            <button
              type="button"
              aria-label="Cuộn trái"
              onClick={() => scrollLayouts(-1)}
              className="grid h-8 w-8 place-items-center rounded-full bg-[#FAF5ED] text-[#2B1810] ring-1 ring-[#3B2218]/12 transition hover:bg-[#FFF4D1]"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              aria-label="Cuộn phải"
              onClick={() => scrollLayouts(1)}
              className="grid h-8 w-8 place-items-center rounded-full bg-[#FAF5ED] text-[#2B1810] ring-1 ring-[#3B2218]/12 transition hover:bg-[#FFF4D1]"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div
          ref={layoutScrollRef}
          className="flex snap-x snap-mandatory gap-3 overflow-x-auto pt-1 pb-2 touch-pan-x"
        >
          {LAYOUTS.map((l) => {
            const active = l.id === layoutId
            const scale = Math.min(72 / l.width, 76 / l.height)
            const boxW = Math.round(l.width * scale)
            const boxH = Math.round(l.height * scale)

            return (
              <button
                key={l.id}
                type="button"
                aria-label={`${l.label} · ${l.tag}`}
                aria-pressed={active}
                onClick={() => selectLayout(l.id)}
                className={`flex w-[112px] shrink-0 snap-start flex-col items-center justify-between gap-2 rounded-xl border-2 p-2.5 transition duration-150 sm:w-[124px] ${
                  active
                    ? 'border-[#3B2218] bg-[#FFF8E6] ring-2 ring-[#FFC83D] shadow-sm'
                    : 'border-[#3B2218]/12 bg-[#FAF5ED]/80 hover:border-[#3B2218]/45 hover:bg-[#FAF5ED]'
                }`}
              >
                <div className="flex h-[82px] w-full items-center justify-center overflow-hidden">
                  <div
                    className="relative shrink-0 overflow-hidden rounded-[3px] bg-[#2B1810] shadow-xs"
                    style={{ width: `${boxW}px`, height: `${boxH}px` }}
                  >
                    {l.cells.map((c, idx) => (
                      <span
                        key={idx}
                        className={`absolute rounded-[1.5px] ${
                          active ? 'bg-[#FFC83D]/70' : 'bg-[#F1E6D6]/50'
                        }`}
                        style={{
                          left: `${c.x * scale}px`,
                          top: `${c.y * scale}px`,
                          width: `${Math.max(c.w * scale, 2)}px`,
                          height: `${Math.max(c.h * scale, 2)}px`,
                        }}
                      />
                    ))}
                  </div>
                </div>

                <div className="w-full text-center">
                  <div className="text-xs font-bold tabular-nums text-[#2B1810]">{l.tag}</div>
                </div>
              </button>
            )
          })}
        </div>
      </div>

      {/* 2. Left Upload Card + Right Large Frame Preview Card */}
      <div className="grid gap-6 md:grid-cols-[minmax(280px,340px)_minmax(0,1fr)] md:items-start lg:grid-cols-[360px_minmax(0,1fr)] lg:gap-7">
        {/* Left Card: Upload & Order Controls */}
        <aside className="silver-panel min-w-0 space-y-5 rounded-2xl p-4 sm:p-5">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-[#2B1810]">Tải ảnh từ thiết bị</h2>
                <p className="text-xs text-[#63483B]">
                  Chọn nhiều ảnh, kéo thả hoặc Ctrl+V.
                </p>
              </div>
              <span
                className={`rounded-full px-3 py-1 text-xs font-extrabold tabular-nums ${
                  allFilled
                    ? 'bg-[#FFC83D] text-[#3B2218]'
                    : 'bg-[#DFD0BC] text-[#2B1810]'
                }`}
              >
                {filledCount} / {total} ảnh
              </span>
            </div>

            <div
              onDragOver={(e) => {
                e.preventDefault()
                e.dataTransfer.dropEffect = 'copy'
                if (!dropZoneActive) setDropZoneActive(true)
              }}
              onDragLeave={(e) => {
                if (e.relatedTarget instanceof Node && e.currentTarget.contains(e.relatedTarget)) {
                  return
                }
                setDropZoneActive(false)
              }}
              onDrop={(e) => {
                e.preventDefault()
                setDropZoneActive(false)
                if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
                  void handleFiles(e.dataTransfer.files)
                }
              }}
              className={`flex flex-col items-center justify-center gap-2.5 rounded-2xl border-2 border-dashed p-4 text-center transition ${
                dropZoneActive
                  ? 'border-[#3B2218] bg-[#FFF4D1]'
                  : 'border-[#3B2218]/25 bg-[#FAF5ED]/75 hover:border-[#3B2218]/50'
              }`}
            >
              <div className="grid h-10 w-10 place-items-center rounded-full bg-[#3B2218] text-[#FFC83D]">
                <UploadIcon className="h-4.5 w-4.5" />
              </div>
              <div className="space-y-0.5">
                <p className="text-xs font-bold text-[#2B1810]">
                  {processing ? 'Đang xử lý ảnh...' : 'Kéo thả ảnh vào đây'}
                </p>
                <p className="text-[11px] text-[#63483B]">
                  JPG, PNG, WebP · Tự động căn vừa khung
                </p>
              </div>
              <button
                type="button"
                disabled={processing}
                onClick={() => multiInputRef.current?.click()}
                className="inline-flex items-center gap-2 rounded-full bg-[#FFC83D] px-5 py-2 text-xs font-bold text-[#3B2218] shadow-xs transition hover:bg-[#FFB703] hover:shadow-[0_6px_16px_-4px_rgba(245,180,17,0.5)] active:bg-[#E5A300] disabled:cursor-not-allowed disabled:bg-[#DFD0BC] disabled:text-[#63483B] disabled:shadow-none"
              >
                <ImagePlus className="h-4 w-4" />
                <span>Chọn ảnh từ máy</span>
              </button>
            </div>

            {statusMessage && (
              <p
                role="status"
                className={`rounded-xl px-3.5 py-2.5 text-xs font-semibold ${
                  statusMessage.kind === 'error'
                    ? 'bg-[#A62C1E]/12 text-[#A62C1E]'
                    : 'bg-[#FFF4D1] text-[#3B2218] ring-1 ring-[#FFC83D]'
                }`}
              >
                {statusMessage.text}
              </p>
            )}
          </div>

          {filledCount > 0 && (
            <div className="space-y-3 border-t border-[#3B2218]/12 pt-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-[#2B1810]">Thứ tự ảnh</h2>
                <button
                  type="button"
                  onClick={() => {
                    setSlots(resizeSlots([], total))
                    setStatusMessage(null)
                  }}
                  className="inline-flex items-center gap-1 rounded-full bg-[#FAF5ED] px-3 py-1 text-[11px] font-bold text-[#A62C1E] ring-1 ring-[#A62C1E]/20 transition hover:bg-[#A62C1E] hover:text-white"
                >
                  <Trash2 className="h-3 w-3" />
                  Xóa tất cả
                </button>
              </div>

              <div className="flex gap-2 overflow-x-auto pb-1">
                {slots.map((photo, idx) => (
                  <div
                    key={idx}
                    className="flex w-[80px] shrink-0 flex-col gap-1.5 rounded-xl bg-[#FAF5ED] p-1.5 ring-1 ring-[#3B2218]/12"
                  >
                    <button
                      type="button"
                      onClick={() => openSingleSlotPicker(idx)}
                      aria-label={photo ? `Đổi ảnh ô ${idx + 1}` : `Chọn ảnh cho ô ${idx + 1}`}
                      className="relative aspect-square w-full overflow-hidden rounded-lg bg-[#26150E]"
                    >
                      {photo ? (
                        <img
                          src={photo}
                          alt={`Ô ${idx + 1}`}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <span className="grid h-full w-full place-items-center text-[#FFC83D]">
                          <ImagePlus className="h-4 w-4" />
                        </span>
                      )}
                      <span className="absolute top-1 left-1 rounded bg-black/75 px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-[#F1E6D6]">
                        {idx + 1}
                      </span>
                    </button>

                    <div className="grid grid-cols-3 gap-1">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => setSlots((prev) => swapSlots(prev, idx, idx - 1))}
                        aria-label={`Chuyển ô ${idx + 1} sang trái`}
                        title="Sang trái"
                        className="grid h-6 place-items-center rounded bg-[#DFD0BC]/70 text-[#2B1810] transition hover:bg-[#FFC83D] disabled:opacity-35"
                      >
                        <ChevronLeft className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={!photo}
                        onClick={() => setSlots((prev) => clearSlot(prev, idx))}
                        aria-label={`Xóa ô ${idx + 1}`}
                        title="Xóa ô"
                        className="grid h-6 place-items-center rounded bg-[#DFD0BC]/70 text-[#A62C1E] transition hover:bg-[#A62C1E] hover:text-white disabled:opacity-35"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === total - 1}
                        onClick={() => setSlots((prev) => swapSlots(prev, idx, idx + 1))}
                        aria-label={`Chuyển ô ${idx + 1} sang phải`}
                        title="Sang phải"
                        className="grid h-6 place-items-center rounded bg-[#DFD0BC]/70 text-[#2B1810] transition hover:bg-[#FFC83D] disabled:opacity-35"
                      >
                        <ChevronRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="space-y-2.5 border-t border-[#3B2218]/12 pt-4">
            {!allFilled && (
              <p className="text-center text-xs font-medium text-[#63483B]">
                Còn thiếu <span className="font-bold text-[#2B1810]">{remainingCount} ảnh</span> để
                hoàn tất dải ảnh này.
              </p>
            )}
            <button
              type="button"
              disabled={!allFilled || processing}
              onClick={handleContinue}
              className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#FFC83D] px-5 py-3 text-sm font-bold text-[#3B2218] shadow-sm transition hover:bg-[#FFB703] hover:shadow-[0_6px_16px_-4px_rgba(245,180,17,0.5)] active:bg-[#E5A300] disabled:cursor-not-allowed disabled:bg-[#DFD0BC] disabled:text-[#63483B] disabled:shadow-none"
            >
              <span>Tiếp tục chọn khung &amp; bộ lọc</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </aside>

        {/* Right Column: Large Interactive Photostrip Frame */}
        <div className="flex flex-col items-center md:sticky md:top-20">
          <div className="silver-bezel rounded-2xl p-2.5 sm:p-3.5">
            <div className="rounded-xl bg-[#1D100B] p-3 shadow-[inset_0_8px_24px_rgba(0,0,0,0.78)] sm:p-4">
              <div
                className="relative overflow-hidden rounded-sm bg-white shadow-[0_14px_30px_rgba(0,0,0,0.55)]"
                style={{ width: previewWidth, height: previewHeight }}
              >
                {layout.cells.map((cell, i) => {
                  const photo = slots[i]
                  const isNextEmpty = !allFilled && i === nextEmptyCell
                  const isSwapTarget = dragOverCell === i && dragFromCell !== i
                  const isFileTarget = fileOverCell === i

                  return (
                    <div
                      key={i}
                      draggable={Boolean(photo)}
                      onDragStart={(e) => {
                        if (!photo) return
                        e.dataTransfer.effectAllowed = 'move'
                        e.dataTransfer.setData('text/plain', String(i))
                        setDragFromCell(i)
                      }}
                      onDragOver={(e) => {
                        e.preventDefault()
                        if (e.dataTransfer.types.includes('Files')) {
                          e.dataTransfer.dropEffect = 'copy'
                          if (fileOverCell !== i) setFileOverCell(i)
                        } else if (dragFromCell !== null) {
                          e.dataTransfer.dropEffect = 'move'
                          if (dragOverCell !== i) setDragOverCell(i)
                        }
                      }}
                      onDragLeave={(e) => {
                        if (
                          e.relatedTarget instanceof Node &&
                          e.currentTarget.contains(e.relatedTarget)
                        ) {
                          return
                        }
                        if (fileOverCell === i) setFileOverCell(null)
                        if (dragOverCell === i) setDragOverCell(null)
                      }}
                      onDrop={(e) => handleCellDrop(e, i)}
                      onDragEnd={() => {
                        setDragFromCell(null)
                        setDragOverCell(null)
                        setFileOverCell(null)
                      }}
                      className={`group absolute overflow-hidden rounded-[3px] select-none transition ${
                        photo ? 'cursor-grab bg-[#26150E] active:cursor-grabbing' : 'bg-[#26150E]'
                      } ${
                        isFileTarget || isSwapTarget
                          ? 'z-30 ring-2 ring-[#FFC83D] ring-offset-1 ring-offset-white'
                          : isNextEmpty
                            ? 'z-20 ring-2 ring-[#FFC83D]'
                            : 'z-10'
                      } ${dragFromCell === i ? 'opacity-50' : ''}`}
                      style={cellPositionPercent(layout, cell)}
                    >
                      {photo ? (
                        <>
                          <img
                            src={photo}
                            alt={`Ảnh ô ${i + 1}`}
                            draggable={false}
                            className="h-full w-full object-cover"
                          />
                          <span className="pointer-events-none absolute top-1.5 left-1.5 rounded bg-black/75 px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-[#F1E6D6]">
                            {i + 1}
                          </span>
                          <div className="absolute right-1.5 bottom-1.5 flex items-center gap-1 opacity-100 transition sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100">
                            <button
                              type="button"
                              onClick={() => openSingleSlotPicker(i)}
                              aria-label={`Đổi ảnh ô ${i + 1}`}
                              title="Đổi ảnh"
                              className="grid h-8 w-8 place-items-center rounded-full bg-black/80 text-[#F1E6D6] transition hover:bg-[#FFC83D] hover:text-[#3B2218]"
                            >
                              <ImagePlus className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setSlots((prev) => clearSlot(prev, i))}
                              aria-label={`Xóa ảnh ô ${i + 1}`}
                              title="Xóa ảnh"
                              className="grid h-8 w-8 place-items-center rounded-full bg-black/80 text-[#F1E6D6] transition hover:bg-[#A62C1E] hover:text-white"
                            >
                              <X className="h-4 w-4" />
                            </button>
                          </div>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => openSingleSlotPicker(i)}
                          aria-label={`Thêm ảnh vào ô ${i + 1}`}
                          className="flex h-full w-full flex-col items-center justify-center gap-1.5 p-2 text-center text-[#F1E6D6] transition hover:bg-[#3B2218]"
                        >
                          <span className="text-sm font-bold tabular-nums opacity-85">{i + 1}</span>
                          <ImagePlus className="h-5 w-5 text-[#FFC83D]" />
                          <span className="text-[11px] font-semibold">Thêm ảnh</span>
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
          <p className="mt-3 text-center text-xs font-medium text-[#D8C4AE]">
            Chạm vào ô để thêm hoặc đổi ảnh · Kéo thả để đổi vị trí.
          </p>
        </div>
      </div>

      {/* Hidden File Inputs */}
      <input
        ref={multiInputRef}
        type="file"
        accept="image/*"
        multiple
        className="sr-only"
        onChange={(e) => {
          if (e.target.files) void handleFiles(e.target.files)
          e.target.value = ''
        }}
      />
      <input
        ref={singleInputRef}
        type="file"
        accept="image/*"
        className="sr-only"
        onChange={(e) => {
          const idx = pendingTargetRef.current ?? pendingTargetCell ?? undefined
          if (e.target.files) void handleFiles(e.target.files, idx)
          pendingTargetRef.current = null
          setPendingTargetCell(null)
          e.target.value = ''
        }}
      />
    </section>
  )
}
