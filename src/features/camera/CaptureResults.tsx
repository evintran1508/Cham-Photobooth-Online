import { useEffect, useRef } from 'react'
import { CaptureTurnIndicator } from './CaptureTurnIndicator'

export interface CaptureResult {
  photo?: string
  mine: boolean
  enabled: boolean
  label: string
  turnOwner?: 'host' | 'guest' | 'both'
}

export function CaptureResults({ cells, activeCell, reorderable, turnDrag, onSelect }: {
  cells: CaptureResult[]
  activeCell: number | null
  reorderable?: boolean
  turnDrag?: { from: number; to: number | null } | null
  onSelect: (index: number) => void
}) {
  const railRef = useRef<HTMLDivElement>(null)
  const activeRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    const rail = railRef.current
    const button = activeRef.current
    if (!rail || !button) return
    const railBounds = rail.getBoundingClientRect()
    const buttonBounds = button.getBoundingClientRect()
    if (buttonBounds.left < railBounds.left) rail.scrollLeft -= railBounds.left - buttonBounds.left + 3
    if (buttonBounds.right > railBounds.right) rail.scrollLeft += buttonBounds.right - railBounds.right + 3
  }, [activeCell])

  return (
    <div ref={railRef} role="group" aria-label="Ảnh trong khung" data-turn-scroll={reorderable ? '' : undefined} className="capture-result-rail flex min-w-0 items-center gap-1 overflow-x-auto px-0.5 py-1">
      {cells.map(({ photo, mine, enabled, label, turnOwner }, index) => {
        const active = index === activeCell
        const source = index === turnDrag?.from
        const target = index === turnDrag?.to && !source

        return (
          <button
            key={index}
            ref={active ? activeRef : undefined}
            type="button"
            aria-label={label}
            aria-current={active ? 'step' : undefined}
            data-turn-cell={reorderable ? index : undefined}
            disabled={!enabled && !reorderable}
            aria-keyshortcuts={reorderable ? 'Alt+ArrowLeft Alt+ArrowRight' : undefined}
            onClick={() => { if (enabled) onSelect(index) }}
            className={`relative grid size-11 shrink-0 place-items-center overflow-hidden rounded-md text-xs font-bold tabular-nums transition-opacity duration-150 min-[375px]:size-12 ${
              turnOwner
                ? 'bg-[#26150E]'
                : `border-2 ${active ? 'border-[#FFC83D]' : 'border-[#F1E6D6]/20'} ${mine ? 'bg-[#3B2218] text-[#F1E6D6]' : 'bg-[#4B2C1F] text-[#FFC83D]'}`
            } ${source ? 'opacity-50' : ''}`}
          >
            {photo && <img src={photo} alt="" draggable={false} className="pointer-events-none absolute inset-0 h-full w-full object-cover" />}
            {turnOwner
              ? <CaptureTurnIndicator number={index + 1} owner={turnOwner} active={active} target={target} />
              : <span className={photo ? 'absolute right-0 bottom-0 rounded-tl bg-black/75 px-1 text-[10px]' : undefined}>{index + 1}</span>}
          </button>
        )
      })}
    </div>
  )
}
