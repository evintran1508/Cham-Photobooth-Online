import { Download, Minus, Plus, X } from 'lucide-react'
import { useEffect, useRef, useState, type PointerEvent } from 'react'

type Point = { x: number; y: number }
const fitted = { scale: 1, x: 0, y: 0 }
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)
const center = (a: Point, b: Point) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })

export function PhotoViewer({ src, title, onClose, onDownload }: {
  src: string
  title: string
  onClose: () => void
  onDownload?: () => void
}) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const areaRef = useRef<HTMLDivElement>(null)
  const imageRef = useRef<HTMLImageElement>(null)
  const transformRef = useRef(fitted)
  const [transform, setTransform] = useState(fitted)
  const pointers = useRef(new Map<number, Point>())
  const start = useRef<Point | null>(null)
  const startedOnBackdrop = useRef(false)
  const lastTap = useRef<{ at: number; point: Point } | null>(null)

  useEffect(() => {
    const dialog = dialogRef.current
    const area = areaRef.current
    const opener = document.activeElement
    dialog?.showModal()
    const resize = new ResizeObserver(() => {
      transformRef.current = fitted
      setTransform(fitted)
    })
    if (area) resize.observe(area)
    return () => {
      resize.disconnect()
      dialog?.close()
      if (opener instanceof HTMLElement) opener.focus({ preventScroll: true })
    }
  }, [])

  const update = (scale: number, from?: Point, to = from) => {
    const area = areaRef.current
    const image = imageRef.current
    if (!area || !image) return
    const current = transformRef.current
    scale = Math.min(4, Math.max(1, scale))
    const ratio = scale / current.scale
    const rect = area.getBoundingClientRect()
    const bounded = (value: number, size: number, available: number) => {
      const limit = Math.max(0, (size * scale - available) / 2)
      return Math.min(limit, Math.max(-limit, value))
    }
    const midpoint = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 }
    const origin = from ?? midpoint
    const destination = to ?? midpoint
    const x = destination.x - midpoint.x - (origin.x - midpoint.x - current.x) * ratio
    const y = destination.y - midpoint.y - (origin.y - midpoint.y - current.y) * ratio
    const next = { scale, x: bounded(x, image.offsetWidth, rect.width), y: bounded(y, image.offsetHeight, rect.height) }
    transformRef.current = next
    setTransform(next)
  }

  const pointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return
    const point = { x: event.clientX, y: event.clientY }
    if (pointers.current.size === 0) startedOnBackdrop.current = event.target === event.currentTarget
    start.current = pointers.current.size === 0 ? point : null
    pointers.current.set(event.pointerId, point)
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  const pointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const before = pointers.current.get(event.pointerId)
    if (!before) return
    const after = { x: event.clientX, y: event.clientY }
    const other = [...pointers.current].find(([id]) => id !== event.pointerId)?.[1]
    pointers.current.set(event.pointerId, after)
    if (start.current && distance(start.current, after) > 8) start.current = null
    const { scale } = transformRef.current
    if (other) {
      update(scale * distance(after, other) / Math.max(1, distance(before, other)), center(before, other), center(after, other))
    } else if (scale > 1) {
      update(scale, before, after)
    }
  }

  const pointerUp = (event: PointerEvent<HTMLDivElement>) => {
    if (!pointers.current.delete(event.pointerId)) return
    const point = start.current
    start.current = null
    if (!point) {
      lastTap.current = null
      return
    }
    if (startedOnBackdrop.current) {
      onClose()
      return
    }
    const at = performance.now()
    const tap = lastTap.current
    lastTap.current = { at, point }
    if (tap && at - tap.at < 320 && distance(tap.point, point) < 32) {
      update(transformRef.current.scale > 1 ? 1 : 2.5, point)
      lastTap.current = null
    }
  }

  return (
    <dialog
      ref={dialogRef}
      aria-label={title}
      onCancel={(event) => { event.preventDefault(); onClose() }}
      className="fixed inset-0 m-0 h-dvh max-h-none w-screen max-w-none overflow-hidden bg-[#1D100B]/95 text-[#F1E6D6] backdrop:bg-black/70"
    >
      <div className="grid h-full grid-rows-[auto_minmax(0,1fr)]">
        <header className="relative z-10 flex flex-wrap items-center justify-center gap-2 bg-[#2B1710] px-2 pt-[max(0.5rem,env(safe-area-inset-top))] pb-2">
          <button type="button" aria-label="Thu nhỏ" disabled={transform.scale === 1} onClick={() => update(transform.scale / 1.5)} className="grid size-11 place-items-center rounded-full bg-[#F1E6D6]/15 disabled:opacity-40"><Minus className="size-5" /></button>
          <button type="button" aria-label="Phóng to" disabled={transform.scale === 4} onClick={() => update(transform.scale * 1.5)} className="grid size-11 place-items-center rounded-full bg-[#F1E6D6]/15 disabled:opacity-40"><Plus className="size-5" /></button>
          {onDownload && (
            <button type="button" onClick={onDownload} className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-[#FFC83D] px-3 text-xs font-bold text-[#3B2218] transition hover:bg-[#FFB703] active:bg-[#E5A300]">
              <Download className="size-4" /> Tải ảnh này
            </button>
          )}
          <button type="button" autoFocus aria-label="Đóng xem phóng to" onClick={onClose} className="grid size-11 place-items-center rounded-full bg-[#F1E6D6]/15"><X className="size-5" /></button>
        </header>
        <div
          ref={areaRef}
          onPointerDown={pointerDown}
          onPointerMove={pointerMove}
          onPointerUp={pointerUp}
          onPointerCancel={(event) => {
            pointers.current.delete(event.pointerId)
            start.current = null
            lastTap.current = null
          }}
          className="flex min-h-0 touch-none select-none items-center justify-center overflow-hidden p-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]"
        >
          <img ref={imageRef} src={src} alt={title} draggable={false} className="max-h-full max-w-full object-contain"
            style={{ transform: `translate(${transform.x}px, ${transform.y}px) scale(${transform.scale})`, cursor: transform.scale > 1 ? 'grab' : 'zoom-in' }} />
        </div>
      </div>
    </dialog>
  )
}
