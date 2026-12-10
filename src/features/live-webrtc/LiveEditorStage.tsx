import { ArrowLeft, Check, Lock, Mic, MicOff, Shuffle } from 'lucide-react'
import type Konva from 'konva'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Image as KImage, Layer, Stage, Text } from 'react-konva'
import { DispenserRevealModal } from '../export-reveal/DispenserRevealModal'
import { FILTERS, getFilter, renderFilteredImage, type PhotoFilter } from '../../lib/filters'
import {
  drawFrameBackground,
  drawFrameForeground,
  getFrameGeometry,
  getFrameTheme,
  getSolidFrames,
  getSpecialFramesForLayout,
} from '../../lib/frames'
import { cellCount, FOOTER, type Layout, PAD } from '../../lib/layouts'
import { loadImageSafe } from '../../lib/stripRenderer'
import { useBooth } from '../../store'
import type { EditorDraft, EditorRole, FinalExportPayload, LiveRole } from './useLiveRoom'

interface LiveEditorStageProps {
  layout: Layout
  photos: string[]
  role: LiveRole | null
  editorRole: EditorRole
  localVideoRef: React.RefObject<HTMLVideoElement | null>
  attachLocalVideo: (el: HTMLVideoElement | null) => void
  mirrorLocal: boolean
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

function MiniRemoteMedia({ stream }: { stream: MediaStream }) {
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
      style={{ transform: 'scaleX(-1)' }}
    />
  )
}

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
  layout: Layout,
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

export function LiveEditorStage({
  layout,
  photos,
  role,
  editorRole,
  localVideoRef,
  attachLocalVideo,
  mirrorLocal,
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
  const { frameId, setFrameId, filterId, setFilter, caption, setCaption } = useBooth()
  const canEdit = editorRole === 'both' || editorRole === role

  const activeFrameId = !canEdit && editorDraft ? editorDraft.frameId : frameId
  const activeFilterId = !canEdit && editorDraft ? editorDraft.filterId : filterId
  const activeCaption = !canEdit && editorDraft ? editorDraft.caption : caption

  const [localOrder, setLocalOrder] = useState<number[]>(() => photos.map((_, i) => i))
  const [localDecorSeed, setLocalDecorSeed] = useState(() => Math.floor(Math.random() * 100000) + 1)
  const order = !canEdit && editorDraft?.order?.length === photos.length ? editorDraft.order : localOrder
  const activeDecorSeed =
    !canEdit && editorDraft?.decorSeed !== undefined ? editorDraft.decorSeed : localDecorSeed
  const [dateText] = useState(() => new Date().toLocaleDateString('vi-VN'))

  const theme = getFrameTheme(activeFrameId, layout.id)
  const solidFrames = getSolidFrames()
  const specialFrames = getSpecialFramesForLayout(layout.id)
  const filter = getFilter(activeFilterId)
  const n = cellCount(layout)
  const { width, height, cells } = getFrameGeometry(layout, theme)

  const stageRef = useRef<Konva.Stage>(null)
  const imgs = useFilteredCanvases(photos, filter)
  const overlayImg = useOverlayImage(theme.kind === 'special' ? theme.overlayUrl : undefined)
  const scale = Math.min(340 / width, 520 / height)

  const setLocalVideoNode = useCallback(
    (el: HTMLVideoElement | null) => {
      localVideoRef.current = el
      attachLocalVideo(el)
    },
    [attachLocalVideo, localVideoRef],
  )

  const { bgCanvas, fgCanvas } = useFrameCanvases(theme, layout, dateText, activeDecorSeed)

  useEffect(() => {
    document.fonts?.load('800 32px "Be Vietnam Pro"').then(() => stageRef.current?.batchDraw())
  }, [])

  const pushDraft = (next: Partial<EditorDraft>) => {
    onSyncDraft({
      frameId: next.frameId ?? frameId,
      filterId: next.filterId ?? filterId,
      caption: next.caption ?? caption,
      order: next.order ?? localOrder,
      decorSeed: next.decorSeed ?? localDecorSeed,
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
      const next = [...localOrder]
      ;[next[from], next[best]] = [next[best], next[from]]
      setLocalOrder(next)
      pushDraft({ order: next })
    }
  }

  const assignedEditorLabel =
    editorRole === 'host' ? 'Chủ phòng' : editorRole === 'guest' ? 'Bạn mời' : 'Cả hai'

  const revealFrame = finalExport ? getFrameTheme(finalExport.frameId, layout.id) : theme
  const revealFilter = finalExport ? getFilter(finalExport.filterId) : filter

  return (
    <div className="w-full space-y-5">
      {/* Persistent Voice & Video Call Bar while Editing */}
      <div className="silver-panel flex flex-wrap items-center justify-between gap-3 rounded-2xl p-3">
        <div className="flex items-center gap-2.5">
          <div className="h-11 w-14 overflow-hidden rounded-lg bg-[#171514] ring-1 ring-black/15">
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
            <div className="h-11 w-14 overflow-hidden rounded-lg bg-[#171514] ring-1 ring-black/15">
              <MiniRemoteMedia stream={remoteStream} />
            </div>
          )}
          <div>
            <div className="text-xs font-bold text-[#171514]">Cuộc gọi vẫn đang bật</div>
            <div className="text-[11px] text-[#4a433d]">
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
            className={`grid size-10 shrink-0 place-items-center rounded-full ring-1 ring-black/12 transition disabled:opacity-45 ${
              micEnabled ? 'bg-white text-[#9e1a22]' : 'bg-[#9e1a22] text-white'
            }`}
          >
            {micEnabled ? <Mic className="size-4" /> : <MicOff className="size-4" />}
          </button>

          {canEdit && (
            <button
              type="button"
              onClick={onReturnToBooth}
              className="inline-flex items-center gap-1 rounded-full bg-[#171514] px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-[#9e1a22]"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Chụp tiếp / Chụp lại
            </button>
          )}
        </div>
      </div>

      <div className="grid gap-8 lg:grid-cols-[auto_1fr] lg:items-start">
        {/* Left: Live Konva Photostrip */}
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
                            draggable={canEdit}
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
                          text={activeCaption || 'CHẠM · MEMORIES'}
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
          {canEdit && (
            <p className="mt-3 text-center text-xs font-medium text-[#f4ccd0]">
              Kéo ảnh giữa các ô để đổi vị trí.
            </p>
          )}
        </div>

        {/* Right: Inspector (for Editor) or Live Synced Waiting Status (for Viewer) */}
        {canEdit ? (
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
                    onClick={() => {
                      const nextSeed = localDecorSeed + 1
                      setLocalDecorSeed(nextSeed)
                      pushDraft({ decorSeed: nextSeed })
                    }}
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
                      onClick={() => {
                        setFrameId(t.id)
                        pushDraft({ frameId: t.id })
                      }}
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
                        onClick={() => {
                          setFrameId(t.id)
                          pushDraft({ frameId: t.id })
                        }}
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
                    onClick={() => {
                      setFilter(f.id)
                      pushDraft({ filterId: f.id })
                    }}
                    className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                      f.id === activeFilterId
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
                <label htmlFor="live-strip-caption" className="block text-sm font-bold text-[#171514]">
                  Chữ dưới khung
                </label>
                <input
                  id="live-strip-caption"
                  value={activeCaption}
                  maxLength={32}
                  onChange={(e) => {
                    setCaption(e.target.value)
                    pushDraft({ caption: e.target.value })
                  }}
                  className="w-full rounded-xl bg-white px-3.5 py-2.5 text-sm font-semibold text-[#171514] ring-1 ring-black/15"
                />
              </div>
            )}

            <div className="border-t border-black/10 pt-5">
              <button
                type="button"
                onClick={() =>
                  onCompleteEdit({
                    frameId: theme.id,
                    filterId: activeFilterId,
                    caption: activeCaption,
                    order: localOrder,
                    decorSeed: localDecorSeed,
                    dateText,
                  })
                }
                className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#9e1a22] px-6 py-3.5 text-sm font-bold text-white shadow-sm transition hover:bg-[#171514]"
              >
                <Check className="h-4 w-4" /> Hoàn tất và xuất ảnh cho cả hai
              </button>
            </div>
          </aside>
        ) : (
          <aside className="silver-panel space-y-4 rounded-2xl p-6">
            <div className="inline-flex items-center gap-2 rounded-full bg-white px-3.5 py-1.5 text-xs font-bold text-[#171514] ring-1 ring-black/10">
              <Lock className="h-3.5 w-3.5 text-[#9e1a22]" /> Đang xem bản trực tiếp
            </div>
            <h2 className="text-lg font-bold text-[#171514]">
              {assignedEditorLabel} đang chỉnh khung và xuất ảnh
            </h2>
            <p className="text-sm leading-relaxed text-[#4a433d]">
              Mọi thay đổi khung, bộ lọc màu và chú thích của {assignedEditorLabel} sẽ cập nhật
              ngay bên trái. Khi hoàn tất, khe máy in sẽ nhả ảnh để bạn tải về trực tiếp.
            </p>
          </aside>
        )}
      </div>

      {finalExport && (
        <DispenserRevealModal
          renderInput={{
            layout,
            frame: revealFrame,
            filter: revealFilter,
            photos,
            order: finalExport.order.length === n ? finalExport.order : order,
            caption: finalExport.caption,
            dateText: finalExport.dateText,
            decorSeed: finalExport.decorSeed ?? activeDecorSeed,
          }}
          onClose={onClearFinalExport}
        />
      )}
    </div>
  )
}
