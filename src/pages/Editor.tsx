import { ArrowLeft, Check, Home } from 'lucide-react'
import type Konva from 'konva'
import { useEffect, useRef, useState } from 'react'
import { Image as KImage, Layer, Stage, Text } from 'react-konva'
import { Navigate, useNavigate } from 'react-router-dom'
import { SaveSettingsButton } from '../components/SaveSettingsButton'
import { DispenserRevealModal } from '../features/export-reveal/DispenserRevealModal'
import { DoodleSection } from '../features/frames-filters/DoodleSection'
import { FilterPickerSection } from '../features/frames-filters/FilterPickerSection'
import { FramePickerSections } from '../features/frames-filters/FramePickerSections'
import { KonvaDoodleLayer } from '../features/frames-filters/KonvaDoodleLayer'
import {
  computeCoverCrop,
  useFilteredCanvases,
  useFrameCanvases,
  useOverlayImage,
} from '../features/frames-filters/useStripPreviewCanvases'
import type { DoodleStroke } from '../lib/doodle'
import { getFilter } from '../lib/filters'
import {
  getFrameGeometry,
  getFrameTheme,
  getSolidFrames,
  getSpecialFramesForLayout,
} from '../lib/frames'
import { cellCount, FOOTER, getLayout, PAD } from '../lib/layouts'
import { getNextDefaultPhotoTitle } from '../lib/savedHistory'
import { unlockAudio } from '../lib/sound'
import { DEFAULT_STRIP_CAPTION } from '../lib/stripCaption'
import { useStripBrand } from '../lib/useStripBrand'
import { computePreviewScale, useViewportSize } from '../lib/useViewportSize'
import { useBooth } from '../store'

export default function Editor() {
  const nav = useNavigate()
  const {
    layoutId,
    mode,
    frameId,
    setFrameId,
    photos,
    photosHydrated,
    setPhotos,
    motionClips,
    setMotionClips,
    filterId,
    setFilter,
    filterIntensity,
    setFilterIntensity,
  } = useBooth()

  const layout = getLayout(layoutId)
  const theme = getFrameTheme(frameId, layout.id)
  const solidFrames = getSolidFrames()
  const specialFrames = getSpecialFramesForLayout(layout.id)
  const filter = getFilter(filterId)
  const n = cellCount(layout)
  const { width, height, cells } = getFrameGeometry(layout, theme)

  const [order, setOrder] = useState(() => photos.map((_, i) => i))
  const resolvedOrder = order.length === n ? order : Array.from({ length: n }, (_, i) => i)
  const [dateText] = useState(() => new Date().toLocaleDateString('vi-VN'))
  const [decorSeed, setDecorSeed] = useState(() => Math.floor(Math.random() * 100000) + 1)
  const [photoTitle, setPhotoTitle] = useState('')
  const [defaultPhotoTitle, setDefaultPhotoTitle] = useState('Chạm Photobooth #1')
  const [revealOpen, setRevealOpen] = useState(false)
  const [hasExported, setHasExported] = useState(false)
  const [sessionRecordId, setSessionRecordId] = useState<string | null>(null)

  const [strokes, setStrokes] = useState<DoodleStroke[]>([])
  const [activeStroke, setActiveStroke] = useState<DoodleStroke | null>(null)
  const [drawingMode, setDrawingMode] = useState(false)
  const [brushColor, setBrushColor] = useState(theme.fg)
  const [brushWidth, setBrushWidth] = useState(4)
  const isDrawingRef = useRef(false)

  const stageRef = useRef<Konva.Stage>(null)
  const imgs = useFilteredCanvases(photos, filter, filterIntensity)
  const overlayImg = useOverlayImage(theme.kind === 'special' ? theme.overlayUrl : undefined)
  const viewport = useViewportSize()
  const scale = computePreviewScale(
    width,
    height,
    viewport.width < 768
      ? { width: viewport.width, height: Math.min(viewport.height, 560) }
      : viewport,
    350,
  )

  const brand = useStripBrand()
  const { bgCanvas, fgCanvas } = useFrameCanvases(theme, layout, dateText, decorSeed, brand)

  useEffect(() => {
    document.fonts?.load('800 32px "Be Vietnam Pro"').then(() => stageRef.current?.batchDraw())
  }, [])

  useEffect(() => {
    let alive = true
    getNextDefaultPhotoTitle().then((next) => {
      if (alive) setDefaultPhotoTitle(next)
    })
    return () => {
      alive = false
    }
  }, [revealOpen])

  if (!photosHydrated) {
    return (
      <section className="mx-auto max-w-5xl space-y-6 pb-12">
        <div className="h-10 w-64 animate-pulse rounded-xl bg-white/15" />
        <div className="grid gap-6 md:grid-cols-[320px_minmax(0,1fr)]">
          <div className="h-[440px] animate-pulse rounded-2xl bg-white/15" />
          <div className="h-80 animate-pulse rounded-2xl bg-white/15" />
        </div>
      </section>
    )
  }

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
        const base = o.length === n ? [...o] : Array.from({ length: n }, (_, i) => i)
        ;[base[from], base[best]] = [base[best], base[from]]
        return base
      })
    }
  }

  const getStagePointer = () => {
    const pos = stageRef.current?.getPointerPosition()
    if (!pos) return null
    return { x: pos.x / scale, y: pos.y / scale }
  }

  const handleDrawStart = () => {
    if (!drawingMode) return
    const pt = getStagePointer()
    if (!pt) return
    isDrawingRef.current = true
    setActiveStroke({
      id: `stroke-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      color: brushColor,
      width: brushWidth,
      points: [pt.x, pt.y, pt.x + 0.1, pt.y + 0.1],
    })
  }

  const handleDrawMove = () => {
    if (!drawingMode || !isDrawingRef.current) return
    const pt = getStagePointer()
    if (!pt) return
    setActiveStroke((prev) =>
      prev ? { ...prev, points: [...prev.points, pt.x, pt.y] } : null,
    )
  }

  const handleDrawEnd = () => {
    if (!isDrawingRef.current) return
    isDrawingRef.current = false
    if (activeStroke && activeStroke.points.length >= 4) {
      setStrokes((prev) => [...prev, activeStroke])
    }
    setActiveStroke(null)
  }

  const commitOrderIfChanged = () => {
    const orderChanged = resolvedOrder.some((srcIdx, cellIdx) => srcIdx !== cellIdx)
    if (!orderChanged) return
    const reorderedPhotos = resolvedOrder.map((srcIdx) => photos[srcIdx])
    const reorderedClips: Record<number, string[]> = {}
    resolvedOrder.forEach((srcIdx, cellIdx) => {
      if (motionClips[srcIdx]) reorderedClips[cellIdx] = motionClips[srcIdx]
    })
    setMotionClips(reorderedClips)
    setPhotos(reorderedPhotos)
  }

  const handleReturnToBooth = () => {
    commitOrderIfChanged()
    setSessionRecordId(null)
    nav('/booth')
  }

  const handleReturnToUpload = () => {
    commitOrderIfChanged()
    setSessionRecordId(null)
    nav('/upload')
  }

  const handleNewSession = () => {
    if (!hasExported) {
      const ok = window.confirm('Bạn chưa hoàn tất nhận ảnh bộ này. Vẫn quay về chụp bộ mới?')
      if (!ok) return
    }
    setSessionRecordId(null)
    setPhotos([])
    setMotionClips({})
    nav('/')
  }

  return (
    <section className="space-y-6 pb-12">
      <div className="space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-2">
            <h1 className="font-display text-2xl leading-tight font-extrabold tracking-tight text-[#F1E6D6] sm:text-4xl">
              Trang trí ảnh của bạn
            </h1>
            <p className="text-sm text-[#D8C4AE]">
              Chọn khung màu hoặc khung đặc biệt, bộ lọc màu và ký tay trước khi nhận ảnh.
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <SaveSettingsButton />
            {mode === 'solo' && (
              <button
                type="button"
                onClick={handleReturnToBooth}
                aria-label="Quay lại phòng chụp"
                title="Quay lại phòng chụp"
                className="silver-panel inline-flex h-9 w-9 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-full text-xs font-bold transition hover:brightness-105 sm:h-auto sm:w-auto sm:px-4 sm:py-2"
              >
                <ArrowLeft className="h-3.5 w-3.5 shrink-0 text-[#3B2218]" />
                <span className="hidden sm:inline">Quay lại phòng chụp</span>
              </button>
            )}
            {mode === 'upload' && (
              <button
                type="button"
                onClick={handleReturnToUpload}
                aria-label="Quay lại chọn ảnh"
                title="Quay lại chọn ảnh"
                className="silver-panel inline-flex h-9 w-9 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-full text-xs font-bold transition hover:brightness-105 sm:h-auto sm:w-auto sm:px-4 sm:py-2"
              >
                <ArrowLeft className="h-3.5 w-3.5 shrink-0 text-[#3B2218]" />
                <span className="hidden sm:inline">Quay lại chọn ảnh</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleNewSession}
              aria-label="Chụp bộ mới"
              title="Chụp bộ mới"
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-full bg-[#FFC83D] text-xs font-bold text-[#3B2218] shadow-sm transition hover:bg-[#FFB703] sm:h-auto sm:w-auto sm:px-4 sm:py-2"
            >
              <Home className="h-3.5 w-3.5 shrink-0 text-[#3B2218]" />
              <span className="hidden sm:inline">Chụp bộ mới</span>
            </button>
          </div>
        </div>
      </div>

      <div className="grid gap-6 md:grid-cols-[auto_minmax(0,1fr)] md:items-start lg:gap-8">
        {/* Left: Sticky Preview Tray */}
        <div className="sticky top-[54px] z-20 -mx-3.5 flex flex-col items-center bg-[#3B2218]/92 px-3.5 py-2 backdrop-blur-md md:top-20 md:mx-0 md:bg-transparent md:p-0 md:backdrop-blur-none">
          <div className="silver-bezel rounded-2xl p-2 sm:p-3">
            <div className="rounded-xl bg-[#1D100B] p-2 shadow-[inset_0_8px_24px_rgba(0,0,0,0.78)] sm:p-3.5">
              <div
                className={`relative overflow-hidden rounded-sm shadow-[0_14px_30px_rgba(0,0,0,0.55)] ${
                  drawingMode ? 'cursor-crosshair touch-none' : ''
                }`}
                style={{ width: width * scale, height: height * scale }}
              >
                <Stage
                  ref={stageRef}
                  width={width * scale}
                  height={height * scale}
                  scaleX={scale}
                  scaleY={scale}
                  onMouseDown={handleDrawStart}
                  onMouseMove={handleDrawMove}
                  onMouseUp={handleDrawEnd}
                  onMouseLeave={handleDrawEnd}
                  onTouchStart={handleDrawStart}
                  onTouchMove={handleDrawMove}
                  onTouchEnd={handleDrawEnd}
                >
                  <Layer>
                    <KImage image={bgCanvas} x={0} y={0} width={width} height={height} listening={false} />
                    {imgs.length === n &&
                      cells.map((p, i) => {
                        const img = imgs[resolvedOrder[i]]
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
                            draggable={!drawingMode}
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
                            text={DEFAULT_STRIP_CAPTION}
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
                    <KonvaDoodleLayer strokes={strokes} activeStroke={activeStroke} />
                  </Layer>
                </Stage>
              </div>
            </div>
          </div>
          <p className="mt-2 hidden text-center text-xs font-medium text-[#D8C4AE] md:block">
            {drawingMode ? 'Kéo trực tiếp lên dải ảnh để ký tay.' : 'Kéo ảnh giữa các ô để đổi vị trí.'}
          </p>
        </div>

        {/* Right: Cream Studio Inspector */}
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
            samplePhoto={photos[0]}
            intensity={filterIntensity}
            onChangeIntensity={setFilterIntensity}
          />

          <DoodleSection
            frameFgColor={theme.fg}
            drawingMode={drawingMode}
            onToggleDrawingMode={setDrawingMode}
            brushColor={brushColor}
            onChangeBrushColor={setBrushColor}
            brushWidth={brushWidth}
            onChangeBrushWidth={setBrushWidth}
            strokesCount={strokes.length}
            onUndoStroke={() => setStrokes((prev) => prev.slice(0, -1))}
            onClearStrokes={() => setStrokes([])}
          />

          {/* Photo Title Input + Complete & Reveal in Dispenser */}
          <div className="space-y-4 border-t border-[#3B2218]/12 pt-5">
            <div className="space-y-1.5">
              <label
                htmlFor="editor-photo-title"
                className="block text-xs font-bold tracking-wide text-[#2B1810]"
              >
                Tên bộ ảnh
              </label>
              <input
                id="editor-photo-title"
                type="text"
                value={photoTitle}
                onChange={(e) => setPhotoTitle(e.target.value)}
                placeholder={defaultPhotoTitle}
                maxLength={60}
                className="w-full rounded-xl bg-[#FAF5ED] px-3.5 py-2.5 text-sm font-medium text-[#2B1810] ring-1 ring-[#3B2218]/15 placeholder:text-[#63483B]/65"
              />
            </div>

            <button
              type="button"
              onClick={() => {
                unlockAudio()
                setDrawingMode(false)
                setHasExported(true)
                setRevealOpen(true)
              }}
              className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#FFC83D] px-6 py-3.5 text-sm font-bold text-[#3B2218] shadow-sm transition hover:bg-[#FFB703] hover:shadow-[0_6px_16px_-4px_rgba(245,180,17,0.5)] active:bg-[#E5A300]"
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
            filterIntensity,
            photos,
            order: resolvedOrder,
            caption: DEFAULT_STRIP_CAPTION,
            dateText,
            decorSeed,
            strokes,
          }}
          photoTitle={photoTitle.trim() || undefined}
          motionClips={motionClips}
          existingRecordId={sessionRecordId}
          onSavedRecord={setSessionRecordId}
          onClose={() => setRevealOpen(false)}
        />
      )}
    </section>
  )
}
