import { useEffect, useRef, useState } from 'react'

const CELL = '[data-turn-cell]'
const SCROLL_AREA = '[data-turn-scroll]'
const HOLD_MS = 150
const MOVE_LIMIT = 10

function scrollSpeed(position: number, start: number, end: number) {
  if (position < start - 12 || position > end + 12) return 0
  const edge = Math.min(40, (end - start) / 4)
  if (edge <= 0) return 0
  if (position < start + edge) return -Math.ceil(12 * Math.min(1, (start + edge - position) / edge))
  if (position > end - edge) return Math.ceil(12 * Math.min(1, (position - end + edge) / edge))
  return 0
}

export function useMobileTurnDrag(enabled: boolean, view: string, onSwap: (from: number, to: number) => void) {
  const rootRef = useRef<HTMLDivElement>(null)
  const ghostRef = useRef<HTMLDivElement>(null)
  const [drag, setDrag] = useState<{ from: number; to: number | null } | null>(null)

  useEffect(() => {
    const root = rootRef.current
    if (!enabled || !root) return

    let gesture: {
      id: number
      from: number
      x: number
      y: number
      area: HTMLElement
      active: boolean
      moving: boolean
    } | null = null
    let hold = 0
    let frame = 0
    let suppressClick = false

    const cellAt = (x: number, y: number, area: HTMLElement) => {
      const cell = document.elementFromPoint(x, y)?.closest<HTMLElement>(CELL)
      return cell && area.contains(cell) ? Number(cell.dataset.turnCell) : null
    }

    const clear = () => {
      window.clearTimeout(hold)
      window.cancelAnimationFrame(frame)
      frame = 0
      if (gesture?.active) setDrag(null)
      gesture = null
    }

    const updateDrag = () => {
      frame = 0
      if (!gesture?.active) return
      const { area, x, y, from, moving } = gesture
      const left = area.scrollLeft
      const top = area.scrollTop
      if (moving) {
        const bounds = area.getBoundingClientRect()
        if (area.scrollWidth > area.clientWidth && y >= bounds.top && y <= bounds.bottom) {
          area.scrollLeft += scrollSpeed(x, bounds.left, bounds.right)
        }
        if (area.scrollHeight > area.clientHeight && x >= bounds.left && x <= bounds.right) {
          area.scrollTop += scrollSpeed(y, bounds.top, bounds.bottom)
        }
      }
      if (ghostRef.current) {
        ghostRef.current.style.transform = `translate3d(${x}px, ${y}px, 0)`
        ghostRef.current.style.visibility = 'visible'
      }
      const to = cellAt(x, y, area)
      setDrag(previous => previous?.from === from && previous.to === to ? previous : { from, to })
      if (area.scrollLeft !== left || area.scrollTop !== top) queueFrame()
    }

    const queueFrame = () => {
      if (!frame) frame = window.requestAnimationFrame(updateDrag)
    }
    const start = (event: TouchEvent) => {
      suppressClick = false
      if (event.touches.length !== 1) {
        clear()
        return
      }
      if (!(event.target instanceof Element) || event.target.closest('[data-turn-retake]')) return
      const cell = event.target.closest<HTMLElement>(CELL)
      const area = cell?.closest<HTMLElement>(SCROLL_AREA)
      if (!cell || !area) return
      const touch = event.touches[0]
      clear()
      gesture = { id: touch.identifier, from: Number(cell.dataset.turnCell), x: touch.clientX, y: touch.clientY, area, active: false, moving: false }
      hold = window.setTimeout(() => {
        if (!gesture) return
        gesture.active = true
        setDrag({ from: gesture.from, to: gesture.from })
        queueFrame()
      }, HOLD_MS)
    }

    const move = (event: TouchEvent) => {
      if (!gesture) return
      const touch = Array.from(event.touches).find(({ identifier }) => identifier === gesture?.id)
      if (!touch) return
      if (!gesture.active) {
        if (Math.hypot(touch.clientX - gesture.x, touch.clientY - gesture.y) > MOVE_LIMIT) clear()
        return
      }
      if (event.cancelable) event.preventDefault()
      gesture.x = touch.clientX
      gesture.y = touch.clientY
      gesture.moving = true
      queueFrame()
    }

    const finish = (event: TouchEvent) => {
      if (!gesture) return
      const { active, id, from, area } = gesture
      const touch = Array.from(event.changedTouches).find(({ identifier }) => identifier === id)
      if (!touch) return
      const to = active ? cellAt(touch.clientX, touch.clientY, area) : null
      if (active) {
        suppressClick = true
        if (event.cancelable) event.preventDefault()
      }
      clear()
      if (to !== null && to !== from) onSwap(from, to)
    }

    const stopClick = (event: MouseEvent) => {
      if (!suppressClick || event.detail === 0) return
      suppressClick = false
      event.preventDefault()
      event.stopPropagation()
    }

    const stopContextMenu = (event: MouseEvent) => {
      if (gesture && event.target instanceof Element && event.target.closest(CELL)) event.preventDefault()
    }

    root.addEventListener('touchstart', start)
    root.addEventListener('touchmove', move, { passive: false })
    root.addEventListener('touchend', finish)
    root.addEventListener('touchcancel', clear)
    root.addEventListener('click', stopClick, true)
    root.addEventListener('contextmenu', stopContextMenu)

    return () => {
      clear()
      root.removeEventListener('touchstart', start)
      root.removeEventListener('touchmove', move)
      root.removeEventListener('touchend', finish)
      root.removeEventListener('touchcancel', clear)
      root.removeEventListener('click', stopClick, true)
      root.removeEventListener('contextmenu', stopContextMenu)
    }
  }, [enabled, onSwap, view])

  return { rootRef, ghostRef, drag }
}
