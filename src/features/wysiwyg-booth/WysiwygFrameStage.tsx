import { RotateCcw } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { StripCaption } from '../../components/StripCaption'
import { getFilter } from '../../lib/filters'
import { frameContainerStyle, getFrameTheme } from '../../lib/frames'
import { FOOTER, type Layout } from '../../lib/layouts'
import { useBooth } from '../../store'
import { FrameDecorationOverlay } from '../frames-filters/FrameDecorationOverlay'

interface WysiwygFrameStageProps {
  layout: Layout
  frameId: string
  filterId: string
  /** Cells owned by the current shooter (interactive/retakable). */
  editableIndices: number[]
  /** Index of the cell currently showing live camera preview. */
  activeCell: number | null
  /** Already captured photos mapped by cell index. */
  shots: Record<number, string>
  /** Live countdown number inside active cell (0 when not counting down). */
  countdownValue: number
  /** White camera flash overlay inside active cell. */
  flash: boolean
  /** Ref for the active local video element. */
  localVideoRef: React.RefObject<HTMLVideoElement | null>
  attachLocalVideo: (el: HTMLVideoElement | null) => void
  mirrorLocal?: boolean
  /** Optional remote stream for Live Mode */
  remoteStream?: MediaStream | null
  liveStyle?: 'split' | 'alternating'
  /** Optional active cell for peer in alternating mode */
  peerActiveCell?: number | null
  onRetakeCell?: (cellIndex: number) => void
  onSelectCell?: (cellIndex: number) => void
  /** Label shown on cells owned by another participant. */
  otherOwnerLabel?: string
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
    if (el && el.srcObject !== stream) {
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

export function WysiwygFrameStage({
  layout,
  frameId,
  filterId,
  editableIndices,
  activeCell,
  shots,
  countdownValue,
  flash,
  localVideoRef,
  attachLocalVideo,
  mirrorLocal = true,
  remoteStream,
  liveStyle,
  peerActiveCell,
  onRetakeCell,
  onSelectCell,
  otherOwnerLabel = 'Ô của bạn kia',
}: WysiwygFrameStageProps) {
  const { caption } = useBooth()
  const theme = getFrameTheme(frameId, layout.id)
  const filter = getFilter(filterId)
  const cellRefs = useRef<Record<number, HTMLDivElement | null>>({})

  const maxStageWidth = layout.width <= 630 ? 350 : 470
  const footerPct = (FOOTER / layout.height) * 100

  const setVideoNode = (el: HTMLVideoElement | null) => {
    localVideoRef.current = el
    attachLocalVideo(el)
  }

  // Smoothly scroll the active capture cell into comfortable view on tall strips
  useEffect(() => {
    if (activeCell === null) return
    const target = cellRefs.current[activeCell]
    if (!target) return
    target.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' })
  }, [activeCell])

  return (
    <div className="flex w-full flex-col items-center">
      <div
        className="relative w-full overflow-hidden rounded-sm shadow-[0_14px_32px_rgba(0,0,0,0.45)] ring-1 ring-black/15 transition-colors duration-200"
        style={{
          maxWidth: `${maxStageWidth}px`,
          aspectRatio: `${layout.width} / ${layout.height}`,
          ...frameContainerStyle(theme),
        }}
      >
        <FrameDecorationOverlay theme={theme} />

        {layout.cells.map((cell, i) => {
          const isEditable = editableIndices.includes(i)
          const isActive = activeCell === i
          const isPeerActive = !isActive && peerActiveCell === i
          const shot = shots[i]

          return (
            <div
              key={i}
              ref={(el) => {
                cellRefs.current[i] = el
              }}
              className={`absolute overflow-hidden bg-[#1a1817] transition ${
                isActive ? 'z-20 ring-2 ring-[#ff4655] ring-offset-2 ring-offset-transparent' : 'z-10'
              }`}
              style={{
                left: `${(cell.x / layout.width) * 100}%`,
                top: `${(cell.y / layout.height) * 100}%`,
                width: `${(cell.w / layout.width) * 100}%`,
                height: `${(cell.h / layout.height) * 100}%`,
                borderRadius: `${theme.cellRadius}px`,
              }}
            >
              {isActive ? (
                <>
                  {liveStyle === 'split' && remoteStream ? (
                    <div className="grid h-full w-full grid-cols-2">
                      <div className="relative h-full w-full overflow-hidden">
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
                      </div>
                      <div className="relative h-full w-full overflow-hidden border-l border-white/60">
                        <RemoteVideo stream={remoteStream} filterCss={filter.css} />
                      </div>
                    </div>
                  ) : (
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
                  )}

                  {/* Cell Index Badge */}
                  <span className="pointer-events-none absolute top-2 left-2 z-20 rounded-full bg-black/65 px-2.5 py-0.5 text-[11px] font-semibold tabular-nums text-white backdrop-blur-sm">
                    #{i + 1}
                  </span>

                  {/* Countdown Overlay */}
                  {countdownValue > 0 && (
                    <div className="pointer-events-none absolute inset-0 z-30 grid place-items-center bg-black/25">
                      <span className="font-display text-6xl font-black tabular-nums text-white drop-shadow-[0_4px_24px_rgba(0,0,0,0.7)] sm:text-7xl">
                        {countdownValue}
                      </span>
                    </div>
                  )}

                  {/* Camera Flash */}
                  {flash && <div className="pointer-events-none absolute inset-0 z-40 bg-white" />}
                </>
              ) : shot ? (
                <>
                  <img
                    src={shot}
                    alt={`Ô ${i + 1}`}
                    crossOrigin={!shot.startsWith('data:') ? 'anonymous' : undefined}
                    className="h-full w-full object-cover"
                    style={{ filter: filter.css }}
                  />
                  {isEditable && onRetakeCell && (
                    <button
                      type="button"
                      onClick={() => onRetakeCell(i)}
                      className="absolute right-1.5 bottom-1.5 z-20 inline-flex items-center gap-1 rounded-full bg-black/75 px-2.5 py-1 text-[11px] font-semibold text-white transition hover:bg-[#ff4655]"
                    >
                      <RotateCcw className="h-3 w-3" /> Chụp lại
                    </button>
                  )}
                  {!isEditable && (
                    <span className="pointer-events-none absolute bottom-1.5 left-1.5 z-20 rounded-full bg-black/65 px-2 py-0.5 text-[10px] font-semibold text-white">
                      Đã chụp
                    </span>
                  )}
                </>
              ) : isPeerActive && remoteStream ? (
                <>
                  <RemoteVideo stream={remoteStream} filterCss={filter.css} />
                  <span className="pointer-events-none absolute top-2 left-2 z-20 rounded-full bg-black/65 px-2.5 py-0.5 text-[10px] font-semibold text-white">
                    Bạn cùng phòng
                  </span>
                </>
              ) : (
                <button
                  type="button"
                  disabled={!isEditable || !onSelectCell}
                  onClick={() => isEditable && onSelectCell?.(i)}
                  className={`flex h-full w-full flex-col items-center justify-center gap-1 p-2 text-center transition ${
                    isEditable
                      ? 'bg-[#2a2724] text-[#f6f1eb] hover:bg-[#37332f]'
                      : 'cursor-default bg-[#1f1d1b] text-[#a39a90]'
                  }`}
                >
                  <span className="text-sm font-bold tabular-nums sm:text-base">#{i + 1}</span>
                  <span className="text-[10px] font-medium sm:text-[11px]">
                    {isEditable ? 'Chạm để chụp' : otherOwnerLabel}
                  </span>
                </button>
              )}
            </div>
          )
        })}

        {/* Strip Footer */}
        <div
          className="pointer-events-none absolute inset-x-0 bottom-0 z-10 flex items-center justify-center px-3 text-center"
          style={{ height: `${footerPct}%`, color: theme.fg }}
        >
          <div className="truncate text-xs font-extrabold tracking-wide uppercase sm:text-sm">
            <StripCaption caption={caption} />
          </div>
        </div>
      </div>
    </div>
  )
}
