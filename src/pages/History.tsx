import {
  ArrowLeft,
  Check,
  Copy,
  Download,
  Images,
  Trash2,
  X,
  ZoomIn,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { SaveSettingsButton } from '../components/SaveSettingsButton'
import {
  clearSavedStrips,
  deleteSavedStrip,
  listSavedStrips,
  type SavedStripRecord,
} from '../lib/savedHistory'
import { triggerBlobDownload } from '../lib/stripRenderer'

interface SavedStripView {
  record: SavedStripRecord
  stripUrl: string
  cellUrls: string[]
}

interface ZoomedPhotoView {
  url: string
  title: string
  blob: Blob
  filename: string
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
  const [zoomedPhoto, setZoomedPhoto] = useState<ZoomedPhotoView | null>(null)
  const [confirmClearAll, setConfirmClearAll] = useState(false)
  const [copiedId, setCopiedId] = useState<string | null>(null)
  const [downloadingId, setDownloadingId] = useState<string | null>(null)

  useEffect(() => {
    let alive = true
    const createdUrls: string[] = []

    listSavedStrips()
      .then((records) => {
        if (!alive) return
        const mapped = records.map((record) => {
          const stripUrl = URL.createObjectURL(record.stripBlob)
          createdUrls.push(stripUrl)
          const cellUrls = record.cellBlobs.map((b) => {
            const url = URL.createObjectURL(b)
            createdUrls.push(url)
            return url
          })
          return { record, stripUrl, cellUrls }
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

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      if (zoomedPhoto) setZoomedPhoto(null)
      else if (selectedId) setSelectedId(null)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [selectedId, zoomedPhoto])

  const selected = items.find((item) => item.record.id === selectedId) ?? null

  const handleDeleteOne = async (id: string) => {
    await deleteSavedStrip(id)
    setItems((prev) => {
      const target = prev.find((item) => item.record.id === id)
      if (target) {
        URL.revokeObjectURL(target.stripUrl)
        for (const u of target.cellUrls) URL.revokeObjectURL(u)
      }
      return prev.filter((item) => item.record.id !== id)
    })
    setZoomedPhoto(null)
    if (selectedId === id) setSelectedId(null)
  }

  const handleClearAll = async () => {
    await clearSavedStrips()
    for (const item of items) {
      URL.revokeObjectURL(item.stripUrl)
      for (const u of item.cellUrls) URL.revokeObjectURL(u)
    }
    setItems([])
    setZoomedPhoto(null)
    setSelectedId(null)
    setConfirmClearAll(false)
  }

  const downloadStripAndCells = async (item: SavedStripView) => {
    if (downloadingId) return
    setDownloadingId(item.record.id)
    const base = `cham-${item.record.createdAt}`
    try {
      triggerBlobDownload(item.record.stripBlob, `${base}.png`)
      for (let i = 0; i < item.record.cellBlobs.length; i++) {
        await new Promise((r) => window.setTimeout(r, 200))
        triggerBlobDownload(item.record.cellBlobs[i], `${base}-anh-${i + 1}.png`)
      }
    } finally {
      setDownloadingId(null)
    }
  }

  const copyStrip = async (item: SavedStripView) => {
    if (!navigator.clipboard?.write) return
    try {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': item.record.stripBlob })])
      setCopiedId(item.record.id)
      window.setTimeout(() => setCopiedId((cur) => (cur === item.record.id ? null : cur)), 2000)
    } catch {
      // Ignore clipboard write errors cleanly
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
            <ArrowLeft className="h-3.5 w-3.5 shrink-0 text-[#9e1a22]" />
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
                    className="inline-flex h-9 w-9 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-full bg-white/14 text-xs font-bold text-white ring-1 ring-white/25 transition hover:bg-white/24 sm:h-auto sm:w-auto sm:px-4 sm:py-2"
                  >
                    <Trash2 className="h-3.5 w-3.5 shrink-0" />
                    <span className="hidden sm:inline">Xóa tất cả</span>
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => void handleClearAll()}
                      className="inline-flex items-center gap-1.5 rounded-full bg-[#171514] px-4 py-2 text-xs font-bold text-white ring-1 ring-white/30 transition hover:bg-black"
                    >
                      Xác nhận xóa hết
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmClearAll(false)}
                      className="inline-flex items-center gap-1 rounded-full bg-white/15 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-white/25"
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

        <h1 className="font-display text-2xl leading-tight font-extrabold tracking-tight text-white sm:text-4xl">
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
          <div className="grid h-12 w-12 place-items-center rounded-full bg-[#171514]/8 text-[#9e1a22]">
            <Images className="h-6 w-6" />
          </div>
          <div className="space-y-1">
            <h2 className="text-base font-bold text-[#171514]">Kho ảnh đang trống</h2>
            <p className="max-w-md text-xs leading-relaxed text-[#4a433d]">
              Sau khi chụp và chỉnh sửa xong, ảnh sẽ được lưu vào kho ảnh trên máy này.
            </p>
          </div>
          <button
            type="button"
            onClick={() => nav('/')}
            className="rounded-full bg-[#9e1a22] px-6 py-2.5 text-xs font-bold text-white transition hover:bg-[#171514]"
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
                onClick={() => setSelectedId(item.record.id)}
                className="flex h-64 w-full items-center justify-center overflow-hidden rounded-xl bg-white/50 p-3 ring-1 ring-black/8 transition hover:bg-white/75"
              >
                <img
                  src={item.stripUrl}
                  alt={item.record.caption || 'Ảnh đã lưu'}
                  className="h-full w-auto max-w-full rounded-[2px] object-contain shadow-[0_8px_20px_rgba(0,0,0,0.2)]"
                />
              </button>

              <div className="space-y-2.5 px-1">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="truncate text-sm font-bold text-[#171514]">
                      {item.record.caption || 'CHẠM · MEMORIES'}
                    </div>
                    <div className="text-[11px] font-medium text-[#4a433d]">
                      {formatSavedTime(item.record.createdAt)} · {item.record.cellBlobs.length} ảnh nhỏ
                    </div>
                  </div>
                  <button
                    type="button"
                    aria-label="Xóa ảnh này"
                    title="Xóa ảnh này"
                    onClick={() => void handleDeleteOne(item.record.id)}
                    className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-white text-[#9e1a22] ring-1 ring-black/10 transition hover:bg-[#9e1a22] hover:text-white"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>

                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={downloadingId === item.record.id}
                    onClick={() => void downloadStripAndCells(item)}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-full bg-[#9e1a22] px-3 py-2 text-xs font-bold text-white transition hover:bg-[#171514] disabled:opacity-65"
                  >
                    <Download className="h-3.5 w-3.5 shrink-0" />
                    {downloadingId === item.record.id ? 'Đang tải...' : 'Tải PNG'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedId(item.record.id)}
                    aria-label="Xem ảnh nhỏ"
                    title="Xem ảnh nhỏ"
                    className="inline-flex h-9 w-9 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-full bg-white text-xs font-bold text-[#171514] ring-1 ring-black/12 transition hover:bg-[#171514] hover:text-white sm:h-auto sm:w-auto sm:px-3.5 sm:py-2"
                  >
                    <ZoomIn className="h-3.5 w-3.5 shrink-0" />
                    <span className="hidden sm:inline">Xem ảnh nhỏ</span>
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {selected && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/70 p-4 backdrop-blur-xs"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSelectedId(null)
          }}
        >
          <div className="silver-panel max-h-[92dvh] w-full max-w-2xl space-y-5 overflow-y-auto rounded-2xl p-4 shadow-2xl sm:p-5">
            <div className="flex items-center justify-between gap-3 border-b border-black/10 pb-3">
              <div className="min-w-0">
                <h2 className="truncate text-base font-bold text-[#171514]">
                  {selected.record.caption || 'CHẠM · MEMORIES'}
                </h2>
                <p className="text-xs text-[#4a433d]">{formatSavedTime(selected.record.createdAt)}</p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedId(null)}
                aria-label="Đóng"
                title="Đóng"
                className="inline-flex size-8 shrink-0 items-center justify-center gap-1 whitespace-nowrap rounded-full bg-white text-xs font-bold text-[#171514] ring-1 ring-black/10 hover:bg-[#171514] hover:text-white sm:h-auto sm:w-auto sm:px-3 sm:py-1.5"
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
                    title: selected.record.caption || 'Dải ảnh photobooth',
                    blob: selected.record.stripBlob,
                    filename: `cham-${selected.record.createdAt}.png`,
                  })
                }
                aria-label="Phóng to dải ảnh photobooth"
                className="group relative mx-auto flex max-h-[44dvh] justify-center p-1 transition md:max-h-[420px]"
              >
                <img
                  src={selected.stripUrl}
                  alt={selected.record.caption || 'Dải ảnh đã lưu'}
                  className="max-h-[42dvh] w-auto rounded-[2px] object-contain shadow-[0_12px_28px_rgba(0,0,0,0.22)] ring-1 ring-black/10 transition group-hover:brightness-95 md:max-h-[390px]"
                />
                <span className="pointer-events-none absolute right-2.5 bottom-2.5 grid h-7 w-7 place-items-center rounded-full bg-black/70 text-white opacity-0 transition group-hover:opacity-100">
                  <ZoomIn className="h-3.5 w-3.5" />
                </span>
              </button>

              <div className="space-y-4">
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={downloadingId === selected.record.id}
                    onClick={() => void downloadStripAndCells(selected)}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-full bg-[#9e1a22] px-4 py-2.5 text-xs font-bold text-white transition hover:bg-[#171514] disabled:opacity-65"
                  >
                    <Download className="h-3.5 w-3.5 shrink-0" />
                    {downloadingId === selected.record.id ? 'Đang tải...' : 'Tải ảnh PNG'}
                  </button>

                  <button
                    type="button"
                    onClick={() => void copyStrip(selected)}
                    aria-label={copiedId === selected.record.id ? 'Đã chép' : 'Sao chép'}
                    title={copiedId === selected.record.id ? 'Đã chép' : 'Sao chép'}
                    className="inline-flex h-10 w-10 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-full bg-white text-xs font-bold text-[#171514] ring-1 ring-black/12 transition hover:bg-[#171514] hover:text-white sm:h-auto sm:w-auto sm:px-4 sm:py-2.5"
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

                {selected.cellUrls.length > 0 && (
                  <div className="border-t border-black/10 pt-4">
                    <div className="grid grid-cols-3 gap-2">
                      {selected.cellUrls.map((url, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() =>
                            setZoomedPhoto({
                              url,
                              title: `Ảnh #${idx + 1}`,
                              blob: selected.record.cellBlobs[idx],
                              filename: `cham-${selected.record.createdAt}-anh-${idx + 1}.png`,
                            })
                          }
                          aria-label={`Phóng to ảnh nhỏ ${idx + 1}`}
                          className="group relative aspect-square overflow-hidden rounded-xl bg-white/75 ring-1 ring-black/12 transition hover:ring-2 hover:ring-[#9e1a22]"
                        >
                          <img src={url} alt={`Ảnh ${idx + 1}`} className="h-full w-full object-cover" />
                          <span className="absolute inset-0 flex items-center justify-center bg-black/0 transition group-hover:bg-black/25">
                            <ZoomIn className="h-4 w-4 text-white opacity-0 transition group-hover:opacity-100" />
                          </span>
                          <span className="absolute right-1 bottom-1 rounded bg-black/75 px-1 text-[10px] font-bold text-white tabular-nums">
                            #{idx + 1}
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
                className="group inline-flex h-10 items-center overflow-hidden rounded-full bg-white px-3 text-xs font-bold text-[#9e1a22] ring-1 ring-[#9e1a22]/25 transition-all duration-300 ease-out hover:bg-[#9e1a22] hover:text-white"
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
        <div
          className="fixed inset-0 z-[60] flex flex-col items-center justify-center gap-4 bg-black/82 p-4 backdrop-blur-xs"
          onClick={(e) => {
            if (e.target === e.currentTarget) setZoomedPhoto(null)
          }}
        >
          <div className="flex w-full max-w-3xl items-center justify-between gap-3">
            <span className="truncate text-sm font-bold text-white">{zoomedPhoto.title}</span>
            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={() => triggerBlobDownload(zoomedPhoto.blob, zoomedPhoto.filename)}
                aria-label="Tải ảnh này"
                title="Tải ảnh này"
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-full bg-[#9e1a22] text-xs font-bold text-white transition hover:bg-white hover:text-[#171514] sm:h-auto sm:w-auto sm:px-4 sm:py-2"
              >
                <Download className="h-4 w-4 shrink-0 sm:h-3.5 sm:w-3.5" />
                <span className="hidden sm:inline">Tải ảnh này</span>
              </button>
              <button
                type="button"
                onClick={() => setZoomedPhoto(null)}
                aria-label="Đóng xem phóng to"
                title="Đóng"
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center gap-1 whitespace-nowrap rounded-full bg-white/15 text-xs font-bold text-white ring-1 ring-white/25 transition hover:bg-white hover:text-[#171514] sm:h-auto sm:w-auto sm:px-3.5 sm:py-2"
              >
                <X className="h-4 w-4 shrink-0 sm:h-3.5 sm:w-3.5" />
                <span className="hidden sm:inline">Đóng</span>
              </button>
            </div>
          </div>

          <img
            src={zoomedPhoto.url}
            alt={zoomedPhoto.title}
            className="max-h-[82dvh] max-w-[92vw] rounded-lg object-contain shadow-2xl"
          />
        </div>
      )}
    </section>
  )
}
