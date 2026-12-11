import {
  ArrowLeft,
  Check,
  Copy,
  Download,
  History as HistoryIcon,
  Trash2,
  X,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { AutoSaveToggle } from '../components/AutoSaveToggle'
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
  const [confirmClearAll, setConfirmClearAll] = useState(false)
  const [copiedId, setCopiedId] = useState<string | null>(null)
  const [downloadingAll, setDownloadingAll] = useState(false)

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
    if (selectedId === id) setSelectedId(null)
  }

  const handleClearAll = async () => {
    await clearSavedStrips()
    for (const item of items) {
      URL.revokeObjectURL(item.stripUrl)
      for (const u of item.cellUrls) URL.revokeObjectURL(u)
    }
    setItems([])
    setSelectedId(null)
    setConfirmClearAll(false)
  }

  const downloadAllCells = async (item: SavedStripView) => {
    if (downloadingAll || item.record.cellBlobs.length === 0) return
    setDownloadingAll(true)
    const base = `cham-${item.record.createdAt}`
    try {
      for (let i = 0; i < item.record.cellBlobs.length; i++) {
        triggerBlobDownload(item.record.cellBlobs[i], `${base}-anh-${i + 1}.png`)
        if (i < item.record.cellBlobs.length - 1) {
          await new Promise((r) => window.setTimeout(r, 220))
        }
      }
    } finally {
      setDownloadingAll(false)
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
            className="silver-panel inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-bold transition hover:brightness-105"
          >
            <ArrowLeft className="h-3.5 w-3.5 text-[#9e1a22]" /> Trang chủ
          </button>

          {items.length > 0 && (
            <div className="flex items-center gap-2">
              {!confirmClearAll ? (
                <button
                  type="button"
                  onClick={() => setConfirmClearAll(true)}
                  className="inline-flex items-center gap-1.5 rounded-full bg-white/14 px-4 py-2 text-xs font-bold text-white ring-1 ring-white/25 transition hover:bg-white/24"
                >
                  <Trash2 className="h-3.5 w-3.5" /> Xóa tất cả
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
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-2">
            <h1 className="font-display text-2xl leading-tight font-extrabold tracking-tight text-white sm:text-4xl">
              Ảnh đã lưu trên máy
            </h1>
            <p className="text-sm text-[#f4ccd0]">
              Chỉ lưu cục bộ trong bộ nhớ trình duyệt trên thiết bị này.
            </p>
          </div>

          <AutoSaveToggle compact variant="dark" />
        </div>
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
            <HistoryIcon className="h-6 w-6" />
          </div>
          <div className="space-y-1">
            <h2 className="text-base font-bold text-[#171514]">Chưa có ảnh nào được lưu</h2>
            <p className="max-w-md text-xs leading-relaxed text-[#4a433d]">
              Sau khi chụp và chỉnh sửa xong, bấm nút Lưu lại để giữ ảnh trong lịch sử trên máy này.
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
                className="flex h-64 w-full items-center justify-center overflow-hidden rounded-xl bg-[#1b1817] p-3 shadow-[inset_0_6px_16px_rgba(0,0,0,0.65)] transition hover:brightness-105"
              >
                <img
                  src={item.stripUrl}
                  alt={item.record.caption || 'Ảnh đã lưu'}
                  className="h-full w-auto max-w-full rounded-[2px] object-contain shadow-md"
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
                    onClick={() =>
                      triggerBlobDownload(item.record.stripBlob, `cham-${item.record.createdAt}.png`)
                    }
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-full bg-[#9e1a22] px-3 py-2 text-xs font-bold text-white transition hover:bg-[#171514]"
                  >
                    <Download className="h-3.5 w-3.5" /> Tải PNG
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedId(item.record.id)}
                    className="inline-flex items-center justify-center rounded-full bg-white px-3.5 py-2 text-xs font-bold text-[#171514] ring-1 ring-black/12 transition hover:bg-[#171514] hover:text-white"
                  >
                    Xem ảnh nhỏ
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
          <div className="silver-panel max-h-[92dvh] w-full max-w-2xl space-y-5 overflow-y-auto rounded-2xl p-5 shadow-2xl">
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
                className="inline-flex items-center gap-1 rounded-full bg-white px-3 py-1.5 text-xs font-bold text-[#171514] ring-1 ring-black/10 hover:bg-[#171514] hover:text-white"
              >
                <X className="h-3.5 w-3.5" /> Đóng
              </button>
            </div>

            <div className="grid gap-5 md:grid-cols-[auto_1fr] md:items-start">
              <div className="mx-auto flex max-h-[420px] justify-center rounded-xl bg-[#1b1817] p-3 shadow-[inset_0_8px_20px_rgba(0,0,0,0.75)]">
                <img
                  src={selected.stripUrl}
                  alt={selected.record.caption || 'Dải ảnh đã lưu'}
                  className="max-h-[390px] w-auto rounded-[2px] object-contain"
                />
              </div>

              <div className="space-y-4">
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      triggerBlobDownload(
                        selected.record.stripBlob,
                        `cham-${selected.record.createdAt}.png`,
                      )
                    }
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-full bg-[#9e1a22] px-4 py-2.5 text-xs font-bold text-white transition hover:bg-[#171514]"
                  >
                    <Download className="h-3.5 w-3.5" /> Tải ảnh PNG
                  </button>

                  <button
                    type="button"
                    onClick={() => void copyStrip(selected)}
                    className="inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-2.5 text-xs font-bold text-[#171514] ring-1 ring-black/12 transition hover:bg-[#171514] hover:text-white"
                  >
                    {copiedId === selected.record.id ? (
                      <Check className="h-3.5 w-3.5 text-emerald-700" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                    {copiedId === selected.record.id ? 'Đã chép' : 'Sao chép'}
                  </button>
                </div>

                {selected.cellUrls.length > 0 && (
                  <div className="space-y-2.5 border-t border-black/10 pt-4">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[#171514]">
                        Ảnh nhỏ ({selected.cellUrls.length} tấm)
                      </span>
                      <button
                        type="button"
                        disabled={downloadingAll}
                        onClick={() => void downloadAllCells(selected)}
                        className="inline-flex items-center gap-1 rounded-full bg-white px-3 py-1 text-[11px] font-bold text-[#171514] ring-1 ring-black/12 transition hover:bg-[#171514] hover:text-white disabled:opacity-50"
                      >
                        <Download className="h-3 w-3" />
                        {downloadingAll ? 'Đang tải...' : 'Tải tất cả ảnh nhỏ'}
                      </button>
                    </div>

                    <div className="grid grid-cols-3 gap-2">
                      {selected.cellUrls.map((url, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() =>
                            triggerBlobDownload(
                              selected.record.cellBlobs[idx],
                              `cham-${selected.record.createdAt}-anh-${idx + 1}.png`,
                            )
                          }
                          aria-label={`Tải ảnh nhỏ ${idx + 1}`}
                          className="group relative aspect-square overflow-hidden rounded-xl bg-[#1b1817] ring-1 ring-black/15 transition hover:ring-2 hover:ring-[#9e1a22]"
                        >
                          <img src={url} alt={`Ảnh ${idx + 1}`} className="h-full w-full object-cover" />
                          <span className="absolute inset-0 flex items-center justify-center bg-black/0 transition group-hover:bg-black/35">
                            <Download className="h-4 w-4 text-white opacity-0 transition group-hover:opacity-100" />
                          </span>
                          <span className="absolute right-1 bottom-1 rounded bg-black/80 px-1 text-[10px] font-bold text-white tabular-nums">
                            #{idx + 1}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div className="border-t border-black/10 pt-4">
                  <button
                    type="button"
                    onClick={() => void handleDeleteOne(selected.record.id)}
                    className="inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-2 text-xs font-bold text-[#9e1a22] ring-1 ring-[#9e1a22]/25 transition hover:bg-[#9e1a22] hover:text-white"
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Xóa khỏi lịch sử
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  )
}
