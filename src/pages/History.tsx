import {
  ArrowLeft,
  Check,
  Copy,
  Images,
  Trash2,
  X,
  ZoomIn,
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { PhotoDownloads } from '../components/PhotoDownloads'
import { PhotoViewer } from '../components/PhotoViewer'
import { SaveSettingsButton } from '../components/SaveSettingsButton'
import {
  copyPngBlobToClipboard,
  supportsClipboardImageWrite,
  triggerBlobDownload,
} from '../lib/photoDownload'
import { stripCaptionText } from '../lib/stripCaption'
import {
  clearSavedStrips,
  deleteSavedStrip,
  listSavedStrips,
  type SavedStripRecord,
} from '../lib/savedHistory'

interface SavedStripView {
  record: SavedStripRecord
  stripUrl: string
}

interface ZoomedPhotoView {
  url: string
  title: string
  blob: Blob
  filename: string
}

function SavedPhotoDownloads({ record }: { record: SavedStripRecord }) {
  return <PhotoDownloads
    base={`cham-${record.createdAt}`}
    stripBlob={record.stripBlob}
  />
}

function formatSavedTime(ts: number): string {
  return new Date(ts).toLocaleString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export default function History() {
  const nav = useNavigate()
  const [items, setItems] = useState<SavedStripView[]>([])
  const [loading, setLoading] = useState(true)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [selectedCellUrls, setSelectedCellUrls] = useState<string[]>([])
  const selectedCellUrlsRef = useRef<string[]>([])
  const [zoomedPhoto, setZoomedPhoto] = useState<ZoomedPhotoView | null>(null)
  const [confirmClearAll, setConfirmClearAll] = useState(false)
  const [copiedId, setCopiedId] = useState<string | null>(null)
  const canCopyImage = supportsClipboardImageWrite()

  const revokeSelectedCellUrls = () => {
    for (const u of selectedCellUrlsRef.current) URL.revokeObjectURL(u)
    selectedCellUrlsRef.current = []
  }

  const openSelected = (item: SavedStripView) => {
    revokeSelectedCellUrls()
    const urls = item.record.cellBlobs.map((b) => URL.createObjectURL(b))
    selectedCellUrlsRef.current = urls
    setSelectedCellUrls(urls)
    setSelectedId(item.record.id)
  }

  const closeSelected = () => {
    revokeSelectedCellUrls()
    setSelectedCellUrls([])
    setSelectedId(null)
  }

  useEffect(() => () => revokeSelectedCellUrls(), [])

  useEffect(() => {
    let alive = true
    const createdUrls: string[] = []

    listSavedStrips()
      .then((records) => {
        if (!alive) return
        const mapped = records.map((record) => {
          const stripUrl = URL.createObjectURL(record.stripBlob)
          createdUrls.push(stripUrl)
          const cellBlobs = (record.cellBlobs ?? []).filter(
            (blob) => blob instanceof Blob && blob.size > 0,
          )
          return { record: { ...record, cellBlobs }, stripUrl }
        })
        setItems(mapped)
        setLoading(false)
      })
      .catch(() => {
        if (alive) setLoading(false)
      })

    return () => {
      alive = false
      for (const u of createdUrls) URL.revokeObjectURL(u)
    }
  }, [])

  const selected = useMemo(
    () => items.find((item) => item.record.id === selectedId) ?? null,
    [items, selectedId],
  )

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      if (!zoomedPhoto && selectedId) {
        revokeSelectedCellUrls()
        setSelectedCellUrls([])
        setSelectedId(null)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [selectedId, zoomedPhoto])

  const handleDeleteOne = async (id: string) => {
    await deleteSavedStrip(id)
    setItems((prev) => {
      const target = prev.find((item) => item.record.id === id)
      if (target) {
        URL.revokeObjectURL(target.stripUrl)
      }
      return prev.filter((item) => item.record.id !== id)
    })
    setZoomedPhoto(null)
    if (selectedId === id) closeSelected()
  }

  const handleClearAll = async () => {
    await clearSavedStrips()
    for (const item of items) {
      URL.revokeObjectURL(item.stripUrl)
    }
    revokeSelectedCellUrls()
    setSelectedCellUrls([])
    setItems([])
    setZoomedPhoto(null)
    setSelectedId(null)
    setConfirmClearAll(false)
  }

  const copyStrip = async (item: SavedStripView) => {
    if (!canCopyImage) {
      toast.error('Trình duyệt chưa hỗ trợ sao chép ảnh trực tiếp. Hãy dùng nút Tải Ảnh.')
      return
    }
    try {
      await copyPngBlobToClipboard(item.record.stripBlob)
      setCopiedId(item.record.id)
      window.setTimeout(() => setCopiedId((cur) => (cur === item.record.id ? null : cur)), 2000)
    } catch {
      toast.error('Không thể sao chép ảnh. Hãy dùng nút Tải Ảnh.')
    }
  }

  return (
    <section className="space-y-6 pb-12">
      <div className="space-y-5">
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

          <div className="flex items-center gap-2">
            {items.length > 0 && (
              <>
                {!confirmClearAll ? (
                  <button
                    type="button"
                    onClick={() => setConfirmClearAll(true)}
                    aria-label="Xóa tất cả"
                    title="Xóa tất cả"
                    className="inline-flex h-9 w-9 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-full bg-[#F1E6D6]/14 text-xs font-bold text-[#F1E6D6] ring-1 ring-[#F1E6D6]/25 transition hover:bg-[#F1E6D6]/24 sm:h-auto sm:w-auto sm:px-4 sm:py-2"
                  >
                    <Trash2 className="h-3.5 w-3.5 shrink-0" />
                    <span className="hidden sm:inline">Xóa tất cả</span>
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => void handleClearAll()}
                      className="inline-flex items-center gap-1.5 rounded-full bg-[#FFC83D] px-4 py-2 text-xs font-bold text-[#3B2218] ring-1 ring-[#3B2218]/20 transition hover:bg-[#FFB703] hover:shadow-[0_6px_16px_-4px_rgba(245,180,17,0.5)] active:bg-[#E5A300]"
                    >
                      Xác nhận xóa hết
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmClearAll(false)}
                      className="inline-flex items-center gap-1 rounded-full bg-[#F1E6D6]/15 px-3.5 py-2 text-xs font-semibold text-[#F1E6D6] transition hover:bg-[#F1E6D6]/25"
                    >
                      Hủy
                    </button>
                  </>
                )}
              </>
            )}
            <SaveSettingsButton />
          </div>
        </div>

        <h1 className="font-display text-2xl leading-tight font-extrabold tracking-tight text-[#F1E6D6] sm:text-4xl">
          Kho ảnh
        </h1>
      </div>

      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-72 animate-pulse rounded-2xl bg-white/15" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="silver-panel flex flex-col items-center gap-4 rounded-2xl p-8 text-center">
          <div className="grid h-12 w-12 place-items-center rounded-full bg-[#3B2218]/10 text-[#3B2218]">
            <Images className="h-6 w-6" />
          </div>
          <div className="space-y-1">
            <h2 className="text-base font-bold text-[#2B1810]">Kho ảnh đang trống</h2>
            <p className="max-w-md text-xs leading-relaxed text-[#63483B]">
              Sau khi chụp và chỉnh sửa xong, ảnh sẽ được lưu vào kho ảnh trên máy này.
            </p>
          </div>
          <button
            type="button"
            onClick={() => nav('/')}
            className="rounded-full bg-[#FFC83D] px-6 py-2.5 text-xs font-bold text-[#3B2218] shadow-xs transition hover:bg-[#FFB703] hover:shadow-[0_6px_16px_-4px_rgba(245,180,17,0.5)] active:bg-[#E5A300]"
          >
            Bắt đầu chụp ảnh
          </button>
        </div>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((item) => (
            <div
              key={item.record.id}
              className="silver-panel flex flex-col justify-between gap-3 rounded-2xl p-3.5"
            >
              <button
                type="button"
                aria-label={`Mở bộ ảnh ${stripCaptionText(item.record.caption)}`}
                onClick={() => openSelected(item)}
                className="flex h-64 w-full items-center justify-center overflow-hidden rounded-xl bg-white/50 p-3 ring-1 ring-black/8 transition hover:bg-white/75"
              >
                <img
                  src={item.stripUrl}
                  alt={stripCaptionText(item.record.caption)}
                  loading="lazy"
                  decoding="async"
                  className="h-full w-auto max-w-full rounded-[2px] object-contain shadow-[0_8px_20px_rgba(0,0,0,0.2)]"
                />
              </button>

              <div className="space-y-2.5 px-1">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="truncate text-sm font-bold text-[#2B1810]">
                      {stripCaptionText(item.record.caption)}
                    </div>
                    <div className="text-[11px] font-medium text-[#63483B]">
                      {formatSavedTime(item.record.createdAt)}
                      {item.record.cellBlobs.length > 0 && ` · ${item.record.cellBlobs.length} ảnh nhỏ`}
                    </div>
                  </div>
                  <button
                    type="button"
                    aria-label="Xóa ảnh này"
                    title="Xóa ảnh này"
                    onClick={() => void handleDeleteOne(item.record.id)}
                    className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[#FAF5ED] text-[#A62C1E] ring-1 ring-[#3B2218]/12 transition hover:bg-[#A62C1E] hover:text-white"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>

                <SavedPhotoDownloads record={item.record} />
              </div>
            </div>
          ))}
        </div>
      )}

      {selected && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/70 p-4 backdrop-blur-xs"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeSelected()
          }}
        >
          <div className="silver-panel max-h-[92dvh] w-full max-w-2xl space-y-5 overflow-y-auto rounded-2xl p-4 shadow-2xl sm:p-5">
            <div className="flex items-center justify-between gap-3 border-b border-[#3B2218]/12 pb-3">
              <div className="min-w-0">
                <h2 className="truncate text-base font-bold text-[#2B1810]">
                  {stripCaptionText(selected.record.caption)}
                </h2>
                <p className="text-xs text-[#63483B]">{formatSavedTime(selected.record.createdAt)}</p>
              </div>
              <button
                type="button"
                onClick={closeSelected}
                aria-label="Đóng"
                title="Đóng"
                className="inline-flex size-8 shrink-0 items-center justify-center gap-1 whitespace-nowrap rounded-full bg-[#FAF5ED] text-xs font-bold text-[#2B1810] ring-1 ring-[#3B2218]/12 hover:bg-[#FFF4D1] sm:h-auto sm:w-auto sm:px-3 sm:py-1.5"
              >
                <X className="h-3.5 w-3.5 shrink-0" />
                <span className="hidden sm:inline">Đóng</span>
              </button>
            </div>

            <div className="grid gap-5 md:grid-cols-[auto_1fr] md:items-start">
              <button
                type="button"
                onClick={() =>
                  setZoomedPhoto({
                    url: selected.stripUrl,
                    title: stripCaptionText(selected.record.caption),
                    blob: selected.record.stripBlob,
                    filename: `cham-${selected.record.createdAt}.png`,
                  })
                }
                aria-label="Phóng to dải ảnh photobooth"
                className="group relative mx-auto flex max-h-[44dvh] justify-center p-1 transition md:max-h-[420px]"
              >
                <img
                  src={selected.stripUrl}
                  alt={stripCaptionText(selected.record.caption)}
                  className="max-h-[42dvh] w-auto rounded-[2px] object-contain shadow-[0_12px_28px_rgba(0,0,0,0.22)] ring-1 ring-black/10 transition group-hover:brightness-95 md:max-h-[390px]"
                />
                <span className="pointer-events-none absolute right-2.5 bottom-2.5 grid h-7 w-7 place-items-center rounded-full bg-black/70 text-white opacity-0 transition group-hover:opacity-100">
                  <ZoomIn className="h-3.5 w-3.5" />
                </span>
              </button>

              <div className="space-y-4">
                <SavedPhotoDownloads key={selected.record.id} record={selected.record} />
                {canCopyImage && (
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => void copyStrip(selected)}
                      aria-label={copiedId === selected.record.id ? 'Đã chép' : 'Sao chép'}
                      title={copiedId === selected.record.id ? 'Đã chép' : 'Sao chép'}
                      className="inline-flex h-10 w-10 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-full bg-[#FAF5ED] text-xs font-bold text-[#2B1810] ring-1 ring-[#3B2218]/12 transition hover:bg-[#FFF4D1] sm:h-auto sm:w-auto sm:px-4 sm:py-2.5"
                    >
                      {copiedId === selected.record.id ? (
                        <Check className="h-3.5 w-3.5 shrink-0 text-emerald-700" />
                      ) : (
                        <Copy className="h-3.5 w-3.5 shrink-0" />
                      )}
                      <span className="hidden sm:inline">
                        {copiedId === selected.record.id ? 'Đã chép' : 'Sao chép'}
                      </span>
                    </button>
                  </div>
                )}

                {selectedCellUrls.length > 0 && (
                  <div className="border-t border-[#3B2218]/12 pt-4">
                    <div className="grid grid-cols-3 gap-2">
                      {selectedCellUrls.map((url, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() =>
                            setZoomedPhoto({
                              url,
                              title: `Ảnh ${idx + 1}`,
                              blob: selected.record.cellBlobs[idx],
                              filename: `cham-${selected.record.createdAt}-anh-${idx + 1}.png`,
                            })
                          }
                          aria-label={`Phóng to ảnh nhỏ ${idx + 1}`}
                          className="group relative aspect-square overflow-hidden rounded-xl bg-[#FAF5ED] ring-1 ring-[#3B2218]/12 transition hover:ring-2 hover:ring-[#FFC83D]"
                        >
                          <img src={url} alt={`Ảnh ${idx + 1}`} className="h-full w-full object-cover" />
                          <span className="absolute inset-0 flex items-center justify-center bg-black/0 transition group-hover:bg-black/25">
                            <ZoomIn className="h-4 w-4 text-white opacity-0 transition group-hover:opacity-100" />
                          </span>
                          <span className="absolute right-1 bottom-1 rounded bg-black/75 px-1 text-[10px] font-bold text-white tabular-nums">
                            {idx + 1}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div className="flex justify-end pt-1">
              <button
                type="button"
                onClick={() => void handleDeleteOne(selected.record.id)}
                aria-label="Xóa khỏi kho ảnh"
                className="group inline-flex h-10 items-center overflow-hidden rounded-full bg-[#FAF5ED] px-3 text-xs font-bold text-[#A62C1E] ring-1 ring-[#A62C1E]/25 transition-all duration-300 ease-out hover:bg-[#A62C1E] hover:text-white"
              >
                <Trash2 className="h-4 w-4 shrink-0" />
                <span className="max-w-0 overflow-hidden whitespace-nowrap opacity-0 transition-all duration-300 ease-out group-hover:ml-1.5 group-hover:max-w-[140px] group-hover:opacity-100 group-focus-visible:ml-1.5 group-focus-visible:max-w-[140px] group-focus-visible:opacity-100">
                  Xóa khỏi kho ảnh
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

      {zoomedPhoto && (
        <PhotoViewer
          src={zoomedPhoto.url}
          title={zoomedPhoto.title}
          onClose={() => setZoomedPhoto(null)}
          onDownload={() => triggerBlobDownload(zoomedPhoto.blob, zoomedPhoto.filename)}
        />
      )}
    </section>
  )
}
