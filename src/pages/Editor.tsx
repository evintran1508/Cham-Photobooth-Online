import { ArrowLeft, Check, Shuffle } from 'lucide-react'
import type Konva from 'konva'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Image as KImage, Layer, Stage, Text } from 'react-konva'
import { Navigate, useNavigate } from 'react-router-dom'
import { DispenserRevealModal } from '../features/export-reveal/DispenserRevealModal'
import { FILTERS, getFilter, renderFilteredImage, type PhotoFilter } from '../lib/filters'
import {
  drawFrameBackground,
  drawFrameForeground,
  getFrameGeometry,
  getFrameTheme,
  getSolidFrames,
  getSpecialFramesForLayout,
} from '../lib/frames'
import { cellCount, FOOTER, getLayout, PAD } from '../lib/layouts'
import { loadImageSafe } from '../lib/stripRenderer'
import { useBooth } from '../store'

function useFilteredCanvases(photos: string[], filter: PhotoFilter) {
  const [imgs, setImgs] = useState<HTMLCanvasElement[]>([])
  useEffect(() => {
    let alive = true
    Promise.all(
      photos.map(async (src) => {
        const im = await loadImageSafe(src)
        const c = document.createElement('canvas')
        c.width = im.naturalWidth || 600
        c.height = im.naturalHeight || 450
        renderFilteredImage(im, c, filter)
        return c
      }),
    )
      .then((res) => {
        if (alive) setImgs(res)
      })
      .catch(() => {})
    return () => {
      alive = false
    }
  }, [photos, filter])
  return imgs
}

function useOverlayImage(url?: string) {
  const [loaded, setLoaded] = useState<{ url: string; img: HTMLImageElement } | null>(null)
  useEffect(() => {
    if (!url) return
    let alive = true
    loadImageSafe(url)
      .then((img) => {
        if (alive) setLoaded({ url, img })
      })
      .catch(() => {})
    return () => {
      alive = false
    }
  }, [url])
  return url && loaded?.url === url ? loaded.img : null
}

function useFrameCanvases(
  theme: ReturnType<typeof getFrameTheme>,
  layout: ReturnType<typeof getLayout>,
  dateText: string,
  decorSeed: number,
) {
  return useMemo(() => {
    const geom = getFrameGeometry(layout, theme)
    const bg = document.createElement('canvas')
    bg.width = geom.width
    bg.height = geom.height
    const bgCtx = bg.getContext('2d')
    if (bgCtx) drawFrameBackground(bgCtx, theme, geom.width, geom.height)

    const fg = document.createElement('canvas')
    fg.width = geom.width
    fg.height = geom.height
    const fgCtx = fg.getContext('2d')
    if (fgCtx) {
      drawFrameForeground(fgCtx, theme, geom.width, geom.height, layout, {
        dateText,
        seed: decorSeed,
      })
    }

    return { bgCanvas: bg, fgCanvas: fg }
  }, [theme, layout, dateText, decorSeed])
}

function computeCoverCrop(srcW: number, srcH: number, dstW: number, dstH: number) {
  const srcRatio = srcW / Math.max(srcH, 1)
  const dstRatio = dstW / Math.max(dstH, 1)
  if (srcRatio > dstRatio) {
    const cropW = srcH * dstRatio
    return { x: (srcW - cropW) / 2, y: 0, width: cropW, height: srcH }
  }
  const cropH = srcW / dstRatio
  return { x: 0, y: (srcH - cropH) / 2, width: srcW, height: cropH }
}

export default function Editor() {
  const nav = useNavigate()
  const { layoutId, frameId, setFrameId, photos, filterId, setFilter, caption, setCaption } =
    useBooth()

  const layout = getLayout(layoutId)
  const theme = getFrameTheme(frameId, layout.id)
  const solidFrames = getSolidFrames()
  const specialFrames = getSpecialFramesForLayout(layout.id)
  const filter = getFilter(filterId)
  const n = cellCount(layout)
  const { width, height, cells } = getFrameGeometry(layout, theme)

  const [order, setOrder] = useState(() => photos.map((_, i) => i))
  const [dateText] = useState(() => new Date().toLocaleDateString('vi-VN'))
  const [decorSeed, setDecorSeed] = useState(() => Math.floor(Math.random() * 100000) + 1)
  const [revealOpen, setRevealOpen] = useState(false)

  const stageRef = useRef<Konva.Stage>(null)
  const imgs = useFilteredCanvases(photos, filter)
  const overlayImg = useOverlayImage(theme.kind === 'special' ? theme.overlayUrl : undefined)
  const scale = Math.min(350 / width, 540 / height)

  const { bgCanvas, fgCanvas } = useFrameCanvases(theme, layout, dateText, decorSeed)

  useEffect(() => {
    document.fonts?.load('800 32px "Be Vietnam Pro"').then(() => stageRef.current?.batchDraw())
  }, [])

  if (photos.length !== n) return <Navigate to="/" replace />

  const swapCells = (from: number, node: Konva.Node) => {
    const fromCell = cells[from]
    if (!fromCell) return
    const cx = node.x() + fromCell.w / 2
    const cy = node.y() + fromCell.h / 2
    let best = from
    let bd = Infinity
    for (let i = 0; i < n; i++) {
      const p = cells[i]
      if (!p) continue
      const d = (p.x + p.w / 2 - cx) ** 2 + (p.y + p.h / 2 - cy) ** 2
      if (d < bd) {
        bd = d
        best = i
      }
    }
    node.position({ x: fromCell.x, y: fromCell.y })
    if (best !== from) {
      setOrder((o) => {
        const c = [...o]
        ;[c[from], c[best]] = [c[best], c[from]]
        return c
      })
    }
  }

  return (
    <section className="space-y-6 pb-12">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold tracking-[-0.025em] text-white sm:text-3xl">
            Trang trí ảnh của bạn
          </h1>
          <p className="text-sm text-[#f4ccd0]">
            Chọn khung màu hoặc khung đặc biệt, màu lọc và chú thích trước khi nhận ảnh.
          </p>
        </div>

        <button
          type="button"
          onClick={() => nav('/')}
          className="silver-panel inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-bold transition hover:brightness-105"
        >
          <ArrowLeft className="h-3.5 w-3.5 text-[#9e1a22]" /> Chụp bộ mới
        </button>
      </div>

      <div className="grid gap-8 lg:grid-cols-[auto_1fr] lg:items-start">
        {/* Left: Brushed Steel Recessed Preview Tray */}
        <div className="flex flex-col items-center lg:sticky lg:top-20">
          <div className="silver-bezel rounded-2xl p-3">
            <div className="rounded-xl bg-[#1b1817] p-3.5 shadow-[inset_0_8px_24px_rgba(0,0,0,0.78)]">
              <div
                className="relative overflow-hidden rounded-sm shadow-[0_14px_30px_rgba(0,0,0,0.55)]"
                style={{ width: width * scale, height: height * scale }}
              >
                <Stage
                  ref={stageRef}
                  width={width * scale}
                  height={height * scale}
                  scaleX={scale}
                  scaleY={scale}
                >
                  <Layer>
                    <KImage image={bgCanvas} x={0} y={0} width={width} height={height} listening={false} />
                    {imgs.length === n &&
                      cells.map((p, i) => {
                        const img = imgs[order[i]]
                        const crop = img
                          ? computeCoverCrop(img.width, img.height, p.w, p.h)
                          : undefined
                        return (
                          <KImage
                            key={i}
                            image={img}
                            x={p.x}
                            y={p.y}
                            width={p.w}
                            height={p.h}
                            crop={crop}
                            cornerRadius={theme.cellRadius}
                            draggable
                            onDragStart={(e) => e.target.moveToTop()}
                            onDragEnd={(e) => swapCells(i, e.target)}
                          />
                        )
                      })}
                    {theme.kind === 'special' ? (
                      overlayImg && (
                        <KImage
                          image={overlayImg}
                          x={0}
                          y={0}
                          width={width}
                          height={height}
                          listening={false}
                        />
                      )
                    ) : (
                      <>
                        <KImage
                          image={fgCanvas}
                          x={0}
                          y={0}
                          width={width}
                          height={height}
                          listening={false}
                        />
                        <Text
                          x={PAD}
                          y={height - FOOTER + 14}
                          width={width - PAD * 2}
                          align="center"
                          text={caption || 'CHẠM · MEMORIES'}
                          fontFamily="'Be Vietnam Pro', sans-serif"
                          fontStyle="800"
                          fontSize={32}
                          fill={theme.fg}
                          listening={false}
                        />
                        <Text
                          x={PAD}
                          y={height - FOOTER + 58}
                          width={width - PAD * 2}
                          align="center"
                          text={dateText}
                          fontFamily="'Be Vietnam Pro', sans-serif"
                          fontSize={18}
                          fill={theme.fg}
                          opacity={0.78}
                          listening={false}
                        />
                      </>
                    )}
                  </Layer>
                </Stage>
              </div>
            </div>
          </div>
          <p className="mt-3 text-center text-xs font-medium text-[#f4ccd0]">
            Kéo ảnh giữa các ô để đổi vị trí.
          </p>
        </div>

        {/* Right: Brushed Silver Studio Inspector */}
        <aside className="silver-panel space-y-6 rounded-2xl p-5 sm:p-6">
          {/* Default Solid Frames */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-[#171514]">Mặc định</h2>
                <p className="text-[11px] text-[#4a433d]">
                  Khung màu trơn kèm chữ Chạm photobooth, ngày chụp và memory
                </p>
              </div>
              {theme.kind === 'solid' && (
                <button
                  type="button"
                  onClick={() => setDecorSeed((s) => s + 1)}
                  className="inline-flex items-center gap-1 rounded-full bg-white px-3 py-1 text-[11px] font-bold text-[#171514] ring-1 ring-black/12 transition hover:bg-[#171514] hover:text-white"
                >
                  <Shuffle className="h-3 w-3" /> Đổi vị trí chữ
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {solidFrames.map((t) => {
                const active = t.id === theme.id
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setFrameId(t.id)}
                    className={`flex items-center gap-2 rounded-xl p-2 text-left transition ${
                      active
                        ? 'bg-white shadow-sm ring-2 ring-[#9e1a22]'
                        : 'bg-white/70 ring-1 ring-black/10 hover:bg-white'
                    }`}
                  >
                    <span
                      className="h-5 w-5 shrink-0 rounded-full ring-1 ring-black/15"
                      style={{ background: t.swatch }}
                    />
                    <span className="truncate text-xs font-semibold text-[#171514]">{t.label}</span>
                  </button>
                )
              })}
            </div>
          </div>

          {/* Special Uploaded Frames (only for layouts that have special frames) */}
          {specialFrames.length > 0 && (
            <div className="space-y-3 border-t border-black/10 pt-5">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-[#171514]">Đặc biệt</h2>
                <span className="text-xs font-semibold text-[#4a433d]">
                  {specialFrames.length} mẫu cho khổ {layout.label}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                {specialFrames.map((t) => {
                  const active = t.id === theme.id
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setFrameId(t.id)}
                      className={`flex flex-col items-center gap-2 rounded-xl p-2.5 text-center transition ${
                        active
                          ? 'bg-white shadow-sm ring-2 ring-[#9e1a22]'
                          : 'bg-white/70 ring-1 ring-black/10 hover:bg-white'
                      }`}
                    >
                      <div className="flex h-20 w-full items-center justify-center overflow-hidden rounded-lg bg-[#d9d3cb]/70 p-1">
                        {t.overlayUrl && (
                          <img
                            src={t.overlayUrl}
                            alt={t.label}
                            className="h-full w-auto max-w-full object-contain"
                          />
                        )}
                      </div>
                      <span className="w-full truncate text-xs font-semibold text-[#171514]">
                        {t.label}
                      </span>
                    </button>
                  )
                })}
              </div>
            </div>
          )}

          <div className="space-y-2.5 border-t border-black/10 pt-5">
            <h2 className="text-sm font-bold text-[#171514]">Bộ lọc màu</h2>
            <div className="flex flex-wrap gap-1.5">
              {FILTERS.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setFilter(f.id)}
                  className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                    f.id === filterId
                      ? 'bg-[#171514] text-white'
                      : 'bg-white/75 text-[#171514] ring-1 ring-black/10 hover:bg-white'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {theme.kind === 'solid' && (
            <div className="space-y-1.5 border-t border-black/10 pt-5">
              <label htmlFor="strip-caption-input" className="block text-sm font-bold text-[#171514]">
                Chữ dưới khung
              </label>
              <input
                id="strip-caption-input"
                value={caption}
                maxLength={32}
                onChange={(e) => setCaption(e.target.value)}
                className="w-full rounded-xl bg-white px-3.5 py-2.5 text-sm font-semibold text-[#171514] ring-1 ring-black/15"
              />
            </div>
          )}

          {/* Complete & Reveal in Dispenser */}
          <div className="border-t border-black/10 pt-5">
            <button
              type="button"
              onClick={() => setRevealOpen(true)}
              className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#9e1a22] px-6 py-3.5 text-sm font-bold text-white shadow-sm transition hover:bg-[#171514]"
            >
              <Check className="h-4 w-4" /> Hoàn tất và nhận ảnh
            </button>
          </div>
        </aside>
      </div>

      {revealOpen && (
        <DispenserRevealModal
          renderInput={{
            layout,
            frame: theme,
            filter,
            photos,
            order,
            caption,
            dateText,
            decorSeed,
          }}
          onClose={() => setRevealOpen(false)}
        />
      )}
    </section>
  )
}
