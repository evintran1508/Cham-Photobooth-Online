import { ArrowLeft, Check } from 'lucide-react'
import type Konva from 'konva'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Image as KImage, Layer, Stage, Text } from 'react-konva'
import { Navigate, useNavigate } from 'react-router-dom'
import { SaveSettingsButton } from '../components/SaveSettingsButton'
import { DispenserRevealModal } from '../features/export-reveal/DispenserRevealModal'
import { FilterPickerSection } from '../features/frames-filters/FilterPickerSection'
import { FramePickerSections } from '../features/frames-filters/FramePickerSections'
import { ensureFilterLoaded, getFilter, renderFilteredImage, type PhotoFilter } from '../lib/filters'
import {
  drawFrameBackground,
  drawFrameForeground,
  getFrameGeometry,
  getFrameTheme,
  getSolidFrames,
  getSpecialFramesForLayout,
} from '../lib/frames'
import { cellCount, FOOTER, getLayout, PAD } from '../lib/layouts'
import { unlockAudio } from '../lib/sound'
import { DEFAULT_STRIP_CAPTION, drawStripBrand, stripCaptionText } from '../lib/stripCaption'
import { loadImageSafe } from '../lib/stripRenderer'
import { useStripBrand } from '../lib/useStripBrand'
import { computePreviewScale, useViewportSize } from '../lib/useViewportSize'
import { useBooth } from '../store'

function useFilteredCanvases(photos: string[], filter: PhotoFilter) {
  const [imgs, setImgs] = useState<HTMLCanvasElement[]>([])
  useEffect(() => {
    let alive = true
    ensureFilterLoaded(filter)
      .catch(() => {})
      .then(() =>
        Promise.all(
          photos.map(async (src) => {
            const im = await loadImageSafe(src)
            const c = document.createElement('canvas')
            c.width = im.naturalWidth || 600
            c.height = im.naturalHeight || 450
            renderFilteredImage(im, c, filter)
            return c
          }),
        ),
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
  brand?: HTMLImageElement[],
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
      if (theme.kind !== 'special' && brand) {
        drawStripBrand(fgCtx, brand, theme.fg, geom.width / 2, geom.height - FOOTER + 32)
      }
    }

    return { bgCanvas: bg, fgCanvas: fg }
  }, [theme, layout, dateText, decorSeed, brand])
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
  const viewport = useViewportSize()
  const scale = computePreviewScale(width, height, viewport, 350)

  const brandImages = useStripBrand()
  const captionText = stripCaptionText(caption)
  const brand = captionText === DEFAULT_STRIP_CAPTION ? brandImages : undefined
  const { bgCanvas, fgCanvas } = useFrameCanvases(theme, layout, dateText, decorSeed, brand)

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
      <div className="space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-2">
            <h1 className="font-display text-2xl leading-tight font-extrabold tracking-tight text-white sm:text-4xl">
              Trang trí ảnh của bạn
            </h1>
            <p className="text-sm text-[#f4ccd0]">
              Chọn khung màu hoặc khung đặc biệt, màu lọc và chú thích trước khi nhận ảnh.
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <SaveSettingsButton />
            <button
              type="button"
              onClick={() => nav('/')}
              aria-label="Chụp bộ mới"
              title="Chụp bộ mới"
              className="silver-panel inline-flex h-9 w-9 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-full text-xs font-bold transition hover:brightness-105 sm:h-auto sm:w-auto sm:px-4 sm:py-2"
            >
              <ArrowLeft className="h-3.5 w-3.5 shrink-0 text-[#9e1a22]" />
              <span className="hidden sm:inline">Chụp bộ mới</span>
            </button>
          </div>
        </div>
      </div>

      <div className="grid gap-6 md:grid-cols-[auto_minmax(0,1fr)] md:items-start lg:gap-8">
        {/* Left: Brushed Steel Recessed Preview Tray */}
        <div className="flex flex-col items-center md:sticky md:top-20">
          <div className="silver-bezel rounded-2xl p-2 sm:p-3">
            <div className="rounded-xl bg-[#1b1817] p-2.5 shadow-[inset_0_8px_24px_rgba(0,0,0,0.78)] sm:p-3.5">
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
                        {!brand && (
                          <Text
                            x={PAD}
                            y={height - FOOTER + 14}
                            width={width - PAD * 2}
                            align="center"
                            text={captionText}
                            fontFamily="'Be Vietnam Pro', sans-serif"
                            fontStyle="800"
                            fontSize={32}
                            fill={theme.fg}
                            listening={false}
                          />
                        )}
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
        <aside className="silver-panel min-w-0 space-y-6 rounded-2xl p-4 sm:p-5 lg:p-6">
          <FramePickerSections
            layout={layout}
            selectedTheme={theme}
            solidFrames={solidFrames}
            specialFrames={specialFrames}
            onSelectFrame={setFrameId}
            onShuffleDecor={() => setDecorSeed((s) => s + 1)}
          />

          <FilterPickerSection
            activeFilterId={filterId}
            onSelectFilter={setFilter}
          />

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
              onClick={() => {
                unlockAudio()
                setRevealOpen(true)
              }}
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
