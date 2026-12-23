import { ArrowLeft, Check, Lock, Mic, MicOff } from 'lucide-react'
import type Konva from 'konva'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Image as KImage, Layer, Stage, Text } from 'react-konva'
import { DispenserRevealModal } from '../export-reveal/DispenserRevealModal'
import { DoodleSection } from '../frames-filters/DoodleSection'
import { FilterPickerSection } from '../frames-filters/FilterPickerSection'
import { FramePickerSections } from '../frames-filters/FramePickerSections'
import { KonvaDoodleLayer } from '../frames-filters/KonvaDoodleLayer'
import {
  computeCoverCrop,
  useFilteredCanvases,
  useFrameCanvases,
  useOverlayImage,
} from '../frames-filters/useStripPreviewCanvases'
import type { DoodleStroke } from '../../lib/doodle'
import { getFilter } from '../../lib/filters'
import {
  getFrameGeometry,
  getFrameTheme,
  getSolidFrames,
  getSpecialFramesForLayout,
} from '../../lib/frames'
import { cellCount, FOOTER, type Layout, PAD } from '../../lib/layouts'
import { getNextDefaultPhotoTitle } from '../../lib/savedHistory'
import { DEFAULT_STRIP_CAPTION } from '../../lib/stripCaption'
import { useStripBrand } from '../../lib/useStripBrand'
import { unlockAudio } from '../../lib/sound'
import { computePreviewScale, useViewportSize } from '../../lib/useViewportSize'
import { useBooth } from '../../store'
import type { EditorDraft, EditorRole, FinalExportPayload, LiveRole } from './useLiveRoom'

interface LiveEditorStageProps {
  layout: Layout
  photos: string[]
  motionClips?: Record<number, string[]>
  role: LiveRole | null
  editorRole: EditorRole
  localVideoRef: React.RefObject<HTMLVideoElement | null>
  attachLocalVideo: (el: HTMLVideoElement | null) => void
  mirrorLocal: boolean
  mirrorPeer: boolean
  remoteStream: MediaStream | null
  hasAudio: boolean
  micEnabled: boolean
  peerMicEnabled: boolean
  onToggleMic: () => void
  editorDraft: EditorDraft | null
  finalExport: FinalExportPayload | null
  onSyncDraft: (draft: EditorDraft) => void
  onCompleteEdit: (payload: FinalExportPayload) => void
  onClearFinalExport: () => void
  onReturnToBooth: () => void
}

function MiniRemoteMedia({ stream, mirror }: { stream: MediaStream; mirror: boolean }) {
  const ref = useRef<HTMLVideoElement>(null)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    el.playsInline = true
    el.setAttribute('playsinline', 'true')
    el.muted = true
    if (el.srcObject !== stream) el.srcObject = stream
    el.play().catch(() => {})
  }, [stream])

  return (
    <video
      ref={ref}
      autoPlay
      playsInline
      muted
      onLoadedMetadata={() => ref.current?.play().catch(() => {})}
      onCanPlay={() => ref.current?.play().catch(() => {})}
      className="h-full w-full object-cover"
      style={{ transform: mirror ? 'scaleX(-1)' : undefined }}
    />
  )
}

export function LiveEditorStage({
  layout,
  photos,
  motionClips,
  role,
  editorRole,
  localVideoRef,
  attachLocalVideo,
  mirrorLocal,
  mirrorPeer,
  remoteStream,
  hasAudio,
  micEnabled,
  peerMicEnabled,
  onToggleMic,
  editorDraft,
  finalExport,
  onSyncDraft,
  onCompleteEdit,
  onClearFinalExport,
  onReturnToBooth,
}: LiveEditorStageProps) {
  const { frameId, setFrameId, filterId, setFilter, filterIntensity, setFilterIntensity } =
    useBooth()
  const canEdit = editorRole === 'both' || editorRole === role

  const activeFrameId = !canEdit && editorDraft ? editorDraft.frameId : frameId
  const activeFilterId = !canEdit && editorDraft ? editorDraft.filterId : filterId
  const activeFilterIntensity =
    !canEdit && editorDraft?.filterIntensity !== undefined
      ? editorDraft.filterIntensity
      : filterIntensity

  const theme = getFrameTheme(activeFrameId, layout.id)
  const solidFrames = getSolidFrames()
  const specialFrames = getSpecialFramesForLayout(layout.id)
  const filter = getFilter(activeFilterId)
  const n = cellCount(layout)
  const { width, height, cells } = getFrameGeometry(layout, theme)

  const [localOrder, setLocalOrder] = useState<number[]>(() => photos.map((_, i) => i))
  const resolvedLocalOrder = localOrder.length === n ? localOrder : Array.from({ length: n }, (_, i) => i)
  const [localDecorSeed, setLocalDecorSeed] = useState(() => Math.floor(Math.random() * 100000) + 1)
  const [localPhotoTitle, setLocalPhotoTitle] = useState('')
  const [defaultPhotoTitle, setDefaultPhotoTitle] = useState('Chạm Photobooth #1')
  const [sessionRecordId, setSessionRecordId] = useState<string | null>(null)
  const [localStrokes, setLocalStrokes] = useState<DoodleStroke[]>([])
  const [activeStroke, setActiveStroke] = useState<DoodleStroke | null>(null)
  const [drawingMode, setDrawingMode] = useState(false)
  const [brushColor, setBrushColor] = useState(theme.fg)
  const [brushWidth, setBrushWidth] = useState(4)
  const isDrawingRef = useRef(false)

  const order = !canEdit && editorDraft?.order?.length === n ? editorDraft.order : resolvedLocalOrder
  const activeDecorSeed =
    !canEdit && editorDraft?.decorSeed !== undefined ? editorDraft.decorSeed : localDecorSeed
  const activeStrokes = !canEdit && editorDraft?.strokes ? editorDraft.strokes : localStrokes
  const [dateText] = useState(() => new Date().toLocaleDateString('vi-VN'))

  const stageRef = useRef<Konva.Stage>(null)
  const imgs = useFilteredCanvases(photos, filter, activeFilterIntensity)
  const overlayImg = useOverlayImage(theme.kind === 'special' ? theme.overlayUrl : undefined)
  const viewport = useViewportSize()
  const scale = computePreviewScale(
    width,
    height,
    viewport.width < 768
      ? { width: viewport.width, height: Math.min(viewport.height, 560) }
      : viewport,
    340,
  )

  const setLocalVideoNode = useCallback(
    (el: HTMLVideoElement | null) => {
      localVideoRef.current = el
      attachLocalVideo(el)
    },
    [attachLocalVideo, localVideoRef],
  )

  const brand = useStripBrand()
  const { bgCanvas, fgCanvas } = useFrameCanvases(theme, layout, dateText, activeDecorSeed, brand)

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
  }, [finalExport])

  const pushDraft = (next: Partial<EditorDraft>) => {
    onSyncDraft({
      frameId: next.frameId ?? frameId,
      filterId: next.filterId ?? filterId,
      filterIntensity: next.filterIntensity ?? filterIntensity,
      caption: DEFAULT_STRIP_CAPTION,
      photoTitle: 'photoTitle' in next ? next.photoTitle : localPhotoTitle.trim() || undefined,
      order: next.order ?? localOrder,
      decorSeed: next.decorSeed ?? localDecorSeed,
      strokes: next.strokes ?? localStrokes,
    })
  }

  const swapCells = (from: number, node: Konva.Node) => {
    const fromCell = cells[from]
    if (!fromCell) return
    if (!canEdit) {
      node.position({ x: fromCell.x, y: fromCell.y })
      return
    }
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
      const next = [...resolvedLocalOrder]
      ;[next[from], next[best]] = [next[best], next[from]]
      setLocalOrder(next)
      pushDraft({ order: next })
    }
  }

  const getStagePointer = () => {
    const pos = stageRef.current?.getPointerPosition()
    if (!pos) return null
    return { x: pos.x / scale, y: pos.y / scale }
  }

  const handleDrawStart = () => {
    if (!canEdit || !drawingMode) return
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
    if (!canEdit || !drawingMode || !isDrawingRef.current) return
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
      const next = [...localStrokes, activeStroke]
      setLocalStrokes(next)
      pushDraft({ strokes: next })
    }
    setActiveStroke(null)
  }

  const assignedEditorLabel =
    editorRole === 'host' ? 'Chủ phòng' : editorRole === 'guest' ? 'Khách' : 'Cả hai'

  const revealFrame = finalExport ? getFrameTheme(finalExport.frameId, layout.id) : theme
  const revealFilter = finalExport ? getFilter(finalExport.filterId) : filter

  return (
    <div className="w-full space-y-5">
      {/* Persistent Voice & Video Call Bar while Editing */}
      <div className="silver-panel flex flex-wrap items-center justify-between gap-3 rounded-2xl p-3">
        <div className="flex items-center gap-2.5">
          <div className="h-11 w-14 overflow-hidden rounded-lg bg-[#26150E] ring-1 ring-[#3B2218]/15">
            <video
              ref={setLocalVideoNode}
              autoPlay
              playsInline
              muted
              className="h-full w-full object-cover"
              style={{ transform: mirrorLocal ? 'scaleX(-1)' : undefined }}
            />
          </div>
          {remoteStream && (
            <div className="h-11 w-14 overflow-hidden rounded-lg bg-[#26150E] ring-1 ring-[#3B2218]/15">
              <MiniRemoteMedia stream={remoteStream} mirror={mirrorPeer} />
            </div>
          )}
          <div>
            <div className="text-xs font-bold text-[#2B1810]">Cuộc gọi vẫn đang bật</div>
            <div className="text-[11px] text-[#63483B]">
              {peerMicEnabled ? 'Có thể trò chuyện khi chỉnh khung' : 'Bạn kia đang tắt mic'}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={!hasAudio}
            onClick={onToggleMic}
            aria-label={!hasAudio ? 'Không có mic' : micEnabled ? 'Tắt mic' : 'Bật mic'}
            title={!hasAudio ? 'Không có mic' : micEnabled ? 'Tắt mic' : 'Bật mic'}
            className={`grid size-10 shrink-0 place-items-center rounded-full ring-1 ring-[#3B2218]/12 transition disabled:opacity-45 ${
              micEnabled ? 'bg-[#FAF5ED] text-[#3B2218]' : 'bg-[#3B2218] text-[#F1E6D6]'
            }`}
          >
            {micEnabled ? <Mic className="size-4" /> : <MicOff className="size-4" />}
          </button>

          {canEdit && (
            <button
              type="button"
              onClick={() => {
                setSessionRecordId(null)
                onReturnToBooth()
              }}
              aria-label="Quay lại phòng chụp"
              title="Quay lại phòng chụp"
              className="inline-flex size-10 shrink-0 items-center justify-center gap-1 whitespace-nowrap rounded-full bg-[#3B2218] text-xs font-semibold text-[#F1E6D6] transition hover:bg-[#4B2C1F] sm:h-auto sm:w-auto sm:px-3.5 sm:py-1.5"
            >
              <ArrowLeft className="h-4 w-4 shrink-0 sm:h-3.5 sm:w-3.5" />
              <span className="hidden sm:inline">Quay lại phòng chụp</span>
            </button>
          )}
        </div>
      </div>

      <div className="grid gap-6 md:grid-cols-[auto_minmax(0,1fr)] md:items-start lg:gap-8">
        {/* Left: Live Sticky Konva Photostrip */}
        <div className="sticky top-[54px] z-20 -mx-3.5 flex flex-col items-center bg-[#3B2218]/92 px-3.5 py-2 backdrop-blur-md md:top-20 md:mx-0 md:bg-transparent md:p-0 md:backdrop-blur-none">
          <div className="silver-bezel rounded-2xl p-2 sm:p-3">
            <div className="rounded-xl bg-[#1D100B] p-2 shadow-[inset_0_8px_24px_rgba(0,0,0,0.78)] sm:p-3.5">
              <div
                className={`relative overflow-hidden rounded-sm shadow-[0_14px_30px_rgba(0,0,0,0.55)] ${
                  canEdit && drawingMode ? 'cursor-crosshair touch-none' : ''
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
                            draggable={canEdit && !drawingMode}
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
                    <KonvaDoodleLayer strokes={activeStrokes} activeStroke={activeStroke} />
                  </Layer>
                </Stage>
              </div>
            </div>
          </div>
          {canEdit && (
            <p className="mt-2 hidden text-center text-xs font-medium text-[#D8C4AE] md:block">
              {drawingMode ? 'Kéo trực tiếp lên dải ảnh để ký tay.' : 'Kéo ảnh giữa các ô để đổi vị trí.'}
            </p>
          )}
        </div>

        {/* Right: Inspector (for Editor) or Live Synced Waiting Status (for Viewer) */}
        {canEdit ? (
          <aside className="silver-panel min-w-0 space-y-6 rounded-2xl p-4 sm:p-5 lg:p-6">
            <FramePickerSections
              layout={layout}
              selectedTheme={theme}
              solidFrames={solidFrames}
              specialFrames={specialFrames}
              onSelectFrame={(id) => {
                setFrameId(id)
                pushDraft({ frameId: id })
              }}
              onShuffleDecor={() => {
                const nextSeed = localDecorSeed + 1
                setLocalDecorSeed(nextSeed)
                pushDraft({ decorSeed: nextSeed })
              }}
            />

            <FilterPickerSection
              activeFilterId={activeFilterId}
              onSelectFilter={(id) => {
                setFilter(id)
                pushDraft({ filterId: id })
              }}
              samplePhoto={photos[0]}
              intensity={activeFilterIntensity}
              onChangeIntensity={(v) => {
                setFilterIntensity(v)
                pushDraft({ filterIntensity: v })
              }}
            />

            <DoodleSection
              frameFgColor={theme.fg}
              drawingMode={drawingMode}
              onToggleDrawingMode={setDrawingMode}
              brushColor={brushColor}
              onChangeBrushColor={setBrushColor}
              brushWidth={brushWidth}
              onChangeBrushWidth={setBrushWidth}
              strokesCount={localStrokes.length}
              onUndoStroke={() => {
                const next = localStrokes.slice(0, -1)
                setLocalStrokes(next)
                pushDraft({ strokes: next })
              }}
              onClearStrokes={() => {
                setLocalStrokes([])
                pushDraft({ strokes: [] })
              }}
            />

            <div className="space-y-4 border-t border-[#3B2218]/12 pt-5">
              <div className="space-y-1.5">
                <label
                  htmlFor="live-editor-photo-title"
                  className="block text-xs font-bold tracking-wide text-[#2B1810]"
                >
                  Tên bộ ảnh
                </label>
                <input
                  id="live-editor-photo-title"
                  type="text"
                  value={localPhotoTitle}
                  onChange={(e) => {
                    const value = e.target.value
                    setLocalPhotoTitle(value)
                    pushDraft({ photoTitle: value.trim() || undefined })
                  }}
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
                  onCompleteEdit({
                    frameId: theme.id,
                    filterId: activeFilterId,
                    filterIntensity: activeFilterIntensity,
                    caption: DEFAULT_STRIP_CAPTION,
                    photoTitle: localPhotoTitle.trim() || undefined,
                    order: resolvedLocalOrder,
                    decorSeed: localDecorSeed,
                    dateText,
                    strokes: localStrokes,
                  })
                }}
                className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#FFC83D] px-6 py-3.5 text-sm font-bold text-[#3B2218] shadow-sm transition hover:bg-[#FFB703] hover:shadow-[0_6px_16px_-4px_rgba(245,180,17,0.5)] active:bg-[#E5A300]"
              >
                <Check className="h-4 w-4" /> Hoàn tất và xuất ảnh cho cả hai
              </button>
            </div>
          </aside>
        ) : (
          <aside className="silver-panel space-y-4 rounded-2xl p-6">
            <div className="inline-flex items-center gap-2 rounded-full bg-[#FAF5ED] px-3.5 py-1.5 text-xs font-bold text-[#2B1810] ring-1 ring-[#3B2218]/12">
              <Lock className="h-3.5 w-3.5 text-[#3B2218]" /> Đang xem bản trực tiếp
            </div>
            <h2 className="text-lg font-bold text-[#2B1810]">
              {assignedEditorLabel} đang chỉnh khung và xuất ảnh
            </h2>
            <p className="text-sm leading-relaxed text-[#63483B]">
              Mọi thay đổi khung, bộ lọc màu và nét ký tay của {assignedEditorLabel} sẽ cập nhật
              ngay bên trái. Khi hoàn tất, khe máy in sẽ nhả ảnh để bạn tải về trực tiếp.
            </p>
            {editorDraft?.photoTitle && (
              <div className="rounded-xl bg-[#FAF5ED] px-3.5 py-2.5 text-xs ring-1 ring-[#3B2218]/12">
                <span className="font-semibold text-[#63483B]">Tên bộ ảnh: </span>
                <span className="font-bold text-[#2B1810]">{editorDraft.photoTitle}</span>
              </div>
            )}
          </aside>
        )}
      </div>

      {finalExport && (
        <DispenserRevealModal
          renderInput={{
            layout,
            frame: revealFrame,
            filter: revealFilter,
            filterIntensity: finalExport.filterIntensity ?? activeFilterIntensity,
            photos,
            order: finalExport.order.length === n ? finalExport.order : order,
            caption: finalExport.caption || DEFAULT_STRIP_CAPTION,
            dateText: finalExport.dateText,
            decorSeed: finalExport.decorSeed ?? activeDecorSeed,
            strokes: finalExport.strokes ?? activeStrokes,
          }}
          photoTitle={finalExport.photoTitle}
          motionClips={motionClips}
          existingRecordId={sessionRecordId}
          backLabel={canEdit ? 'Chỉnh sửa lại' : 'Quay lại'}
          onSavedRecord={setSessionRecordId}
          onClose={onClearFinalExport}
        />
      )}
    </div>
  )
}
