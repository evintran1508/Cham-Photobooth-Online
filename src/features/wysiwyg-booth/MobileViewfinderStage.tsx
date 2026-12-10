import { LayoutGrid, RotateCcw } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { getFilter } from '../../lib/filters'
import { cellCount, type Layout } from '../../lib/layouts'

interface MobileViewfinderStageProps {
  layout: Layout
  filterId: string
  editableIndices: number[]
  activeCell: number | null
  peerActiveCell?: number | null
  shots: Record<number, string>
  countdownValue: number
  flash: boolean
  localVideoRef: React.RefObject<HTMLVideoElement | null>
  attachLocalVideo: (el: HTMLVideoElement | null) => void
  mirrorLocal?: boolean
  remoteStream?: MediaStream | null
  onSelectCell?: (cellIndex: number) => void
  onRetakeCell?: (cellIndex: number) => void
  onToggleFullStrip: () => void
  poseUrl?: string | null
  poseFlipped?: boolean
}

function RemoteVideo({
  stream,
  filterCss,
}: {
  stream: MediaStream
  filterCss: string
}) {
  const ref = useRef<HTMLVideoElement>(null)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    el.playsInline = true
    el.setAttribute('playsinline', 'true')
    el.muted = true
    if (el.srcObject !== stream) {
      el.srcObject = stream
      el.play().catch(() => {})
    }
  }, [stream])

  return (
    <video
      ref={ref}
      autoPlay
      playsInline
      muted
      className="h-full w-full object-cover"
      style={{ transform: 'scaleX(-1)', filter: filterCss }}
    />
  )
}

export function MobileViewfinderStage({
  layout,
  filterId,
  editableIndices,
  activeCell,
  peerActiveCell = null,
  shots,
  countdownValue,
  flash,
  localVideoRef,
  attachLocalVideo,
  mirrorLocal = true,
  remoteStream,
  onSelectCell,
  onRetakeCell,
  onToggleFullStrip,
  poseUrl,
  poseFlipped = false,
}: MobileViewfinderStageProps) {
  const filter = getFilter(filterId)
  const total = cellCount(layout)
  const displayCell = activeCell ?? peerActiveCell ?? editableIndices[0] ?? 0
  const cellAspect = layout.cells[displayCell]?.aspect ?? 4 / 3
  const shot = shots[displayCell]

  const setVideoNode = (el: HTMLVideoElement | null) => {
    localVideoRef.current = el
    attachLocalVideo(el)
  }

  return (
    <div className="flex w-full flex-col items-center gap-2.5">
      {/* Uncropped natural pose guide without card background */}
      {poseUrl && (
        <img
          src={poseUrl}
          alt=""
          className="mx-auto block max-h-[21dvh] w-auto max-w-full rounded-xl shadow-[0_10px_22px_rgba(0,0,0,0.4)]"
          style={{ transform: poseFlipped ? 'scaleX(-1)' : undefined }}
        />
      )}

      {/* Large Focused Viewfinder */}
      <div className="silver-bezel w-full max-w-md rounded-2xl p-2">
        <div
          className="relative mx-auto overflow-hidden rounded-xl bg-[#1a1817] shadow-[inset_0_8px_22px_rgba(0,0,0,0.75)]"
          style={{
            aspectRatio: String(cellAspect),
            width: `min(100%, calc(42dvh * ${cellAspect}))`,
          }}
        >
          {activeCell !== null ? (
            <>
              <video
                ref={setVideoNode}
                autoPlay
                playsInline
                muted
                className="h-full w-full object-cover"
                style={{
                  transform: mirrorLocal ? 'scaleX(-1)' : undefined,
                  filter: filter.css,
                }}
              />
              <span className="pointer-events-none absolute top-2.5 left-2.5 z-20 rounded-full bg-black/70 px-2.5 py-0.5 text-[11px] font-bold tabular-nums text-white backdrop-blur-sm">
                Ô #{activeCell + 1}/{total}
              </span>
            </>
          ) : peerActiveCell !== null && remoteStream ? (
            <>
              <RemoteVideo stream={remoteStream} filterCss={filter.css} />
              <span className="pointer-events-none absolute top-2.5 left-2.5 z-20 rounded-full bg-black/70 px-2.5 py-0.5 text-[11px] font-bold tabular-nums text-white backdrop-blur-sm">
                Bạn kia · Ô #{peerActiveCell + 1}
              </span>
            </>
          ) : shot ? (
            <>
              <img
                src={shot}
                alt={`Ô ${displayCell + 1}`}
                crossOrigin={!shot.startsWith('data:') ? 'anonymous' : undefined}
                className="h-full w-full object-cover"
                style={{ filter: filter.css }}
              />
              {editableIndices.includes(displayCell) && onRetakeCell && (
                <button
                  type="button"
                  onClick={() => onRetakeCell(displayCell)}
                  className="absolute right-2.5 bottom-2.5 z-20 inline-flex items-center gap-1 rounded-full bg-black/75 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[#ff4655]"
                >
                  <RotateCcw className="h-3.5 w-3.5" /> Chụp lại
                </button>
              )}
            </>
          ) : (
            <div className="flex h-full w-full items-center justify-center text-xs font-semibold text-white/75">
              Ô #{displayCell + 1}
            </div>
          )}

          <button
            type="button"
            onClick={onToggleFullStrip}
            className="absolute top-2.5 right-2.5 z-20 inline-flex items-center gap-1 rounded-full bg-black/70 px-2.5 py-1 text-[11px] font-semibold text-white backdrop-blur-sm transition hover:bg-black/90"
          >
            <LayoutGrid className="h-3 w-3" /> Xem khung
          </button>

          {countdownValue > 0 && (
            <div className="pointer-events-none absolute inset-0 z-30 grid place-items-center bg-black/25">
              <span className="font-display text-7xl font-black tabular-nums text-white drop-shadow-[0_4px_24px_rgba(0,0,0,0.75)]">
                {countdownValue}
              </span>
            </div>
          )}

          {flash && <div className="pointer-events-none absolute inset-0 z-40 bg-white" />}
        </div>
      </div>

      {/* Horizontal Filmstrip Thumbnails Row */}
      <div className="flex w-full items-center justify-center gap-2 overflow-x-auto py-0.5">
        {layout.cells.map((_, i) => {
          const isEditable = editableIndices.includes(i)
          const isActive = activeCell === i
          const isPeer = !isActive && peerActiveCell === i
          const thumb = shots[i]

          return (
            <button
              key={i}
              type="button"
              disabled={!isEditable}
              onClick={() => {
                if (!isEditable) return
                if (thumb && onRetakeCell) onRetakeCell(i)
                else onSelectCell?.(i)
              }}
              className={`relative h-14 w-14 shrink-0 overflow-hidden rounded-xl transition ${
                isActive
                  ? 'bg-[#9e1a22] text-white ring-2 ring-white shadow-sm'
                  : thumb
                    ? 'bg-[#1a1817] text-white ring-1 ring-white/40'
                    : isEditable
                      ? 'bg-white/16 text-white ring-1 ring-white/30'
                      : 'cursor-default bg-black/30 text-white/55 ring-1 ring-white/15'
              }`}
            >
              {thumb ? (
                <>
                  <img src={thumb} alt="" className="h-full w-full object-cover" />
                  <span className="absolute right-1 bottom-1 rounded bg-black/75 px-1 text-[10px] font-bold tabular-nums text-white">
                    #{i + 1}
                  </span>
                </>
              ) : (
                <div className="flex h-full w-full flex-col items-center justify-center leading-tight">
                  <span className="text-xs font-bold tabular-nums">#{i + 1}</span>
                  {!isEditable && (
                    <span className="text-[9px]">{isPeer ? 'Đang chụp' : 'Bạn'}</span>
                  )}
                </div>
              )}
            </button>
          )
        })}
      </div>
    </div>
  )
}
