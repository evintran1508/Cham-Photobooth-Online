import type { Layout } from '../lib/layouts'

interface Props {
  layout: Layout
  /** cells that belong to person A */
  aCells: number[]
  /** photos already taken, by cell index */
  photos?: Record<number, string>
  /** when set, cells are clickable (A picks which ones are theirs) */
  onToggle?: (i: number) => void
  /** highlight B's cells (join page) */
  highlightB?: boolean
}

/** Proportional strip preview showing which cells belong to A and B. */
export default function CellPicker({ layout, aCells, photos, onToggle, highlightB }: Props) {
  return (
    <div
      className="relative w-full rounded-xl bg-[#26150E] shadow-sm"
      style={{ aspectRatio: `${layout.width} / ${layout.height}` }}
    >
      {layout.cells.map((cell, i) => {
        const isA = aCells.includes(i)
        const img = photos?.[i]
        const colorClass = isA
          ? 'bg-[#FFC83D] text-[#3B2218]'
          : highlightB
            ? 'bg-[#FFF4D1] text-[#3B2218] animate-pulse'
            : 'bg-[#4B2C1F] text-[#F1E6D6]'

        const posStyle = {
          left: `${(cell.x / layout.width) * 100}%`,
          top: `${(cell.y / layout.height) * 100}%`,
          width: `${(cell.w / layout.width) * 100}%`,
          height: `${(cell.h / layout.height) * 100}%`,
        }

        const content = img ? (
          <img
            src={img}
            alt=""
            crossOrigin={!img.startsWith('data:') ? 'anonymous' : undefined}
            className="h-full w-full object-cover"
          />
        ) : (
          <span>{isA ? 'A' : 'B'}</span>
        )

        return onToggle ? (
          <button
            key={i}
            type="button"
            className={`absolute grid place-items-center overflow-hidden rounded-[4px] p-0 text-xs font-bold transition duration-150 hover:opacity-90 ${colorClass}`}
            style={posStyle}
            onClick={() => onToggle(i)}
          >
            {content}
          </button>
        ) : (
          <div
            key={i}
            className={`absolute grid place-items-center overflow-hidden rounded-[4px] text-xs font-bold ${colorClass}`}
            style={posStyle}
          >
            {content}
          </div>
        )
      })}
    </div>
  )
}
