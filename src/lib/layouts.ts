export interface LayoutCell {
  x: number
  y: number
  w: number
  h: number
  aspect: number
}

export interface Layout {
  id: string
  label: string
  tag: string
  cols: number
  rows: number
  width: number
  height: number
  cells: LayoutCell[]
}

export function cellPositionPercent(layout: Layout, cell: LayoutCell) {
  return {
    left: `${(cell.x / layout.width) * 100}%`,
    top: `${(cell.y / layout.height) * 100}%`,
    width: `${(cell.w / layout.width) * 100}%`,
    height: `${(cell.h / layout.height) * 100}%`,
  }
}

export function desktopStripWidthCss(layout: Pick<Layout, 'cols' | 'width' | 'height'>): string {
  const ratio = layout.width / layout.height
  const minW = layout.cols === 1 ? 330 : 390
  const maxW = layout.cols === 1 ? 390 : 540
  return `min(100%, clamp(${minW}px, calc((100cqh - 16px) * ${ratio}), ${maxW}px))`
}

export const PAD = 42
export const GAP = 18
export const HEADER_PAD = 42
export const FOOTER = 108

function makeGridCells(
  cols: number,
  rows: number,
  cellW: number,
  cellH: number,
  topPad = HEADER_PAD,
): { width: number; height: number; cells: LayoutCell[] } {
  const cells: LayoutCell[] = []
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      cells.push({
        x: PAD + c * (cellW + GAP),
        y: topPad + r * (cellH + GAP),
        w: cellW,
        h: cellH,
        aspect: cellW / cellH,
      })
    }
  }
  return {
    width: PAD * 2 + cols * cellW + (cols - 1) * GAP,
    height: topPad + rows * cellH + (rows - 1) * GAP + FOOTER,
    cells,
  }
}

function make1Big3Small(): { width: number; height: number; cells: LayoutCell[] } {
  const contentW = 600
  const bigH = 380
  const smallW = (contentW - GAP * 2) / 3
  const smallH = 210
  const cells: LayoutCell[] = [
    { x: PAD, y: HEADER_PAD, w: contentW, h: bigH, aspect: contentW / bigH },
  ]
  for (let i = 0; i < 3; i++) {
    cells.push({
      x: PAD + i * (smallW + GAP),
      y: HEADER_PAD + bigH + GAP,
      w: smallW,
      h: smallH,
      aspect: smallW / smallH,
    })
  }
  return {
    width: PAD * 2 + contentW,
    height: HEADER_PAD + bigH + GAP + smallH + FOOTER,
    cells,
  }
}

function make1Big2SmallSide(): { width: number; height: number; cells: LayoutCell[] } {
  const smallW = 240
  const smallH = 220
  const bigW = 420
  const bigH = smallH * 2 + GAP
  const cells: LayoutCell[] = [
    { x: PAD, y: HEADER_PAD, w: bigW, h: bigH, aspect: bigW / bigH },
    { x: PAD + bigW + GAP, y: HEADER_PAD, w: smallW, h: smallH, aspect: smallW / smallH },
    {
      x: PAD + bigW + GAP,
      y: HEADER_PAD + smallH + GAP,
      w: smallW,
      h: smallH,
      aspect: smallW / smallH,
    },
  ]
  return {
    width: PAD * 2 + bigW + GAP + smallW,
    height: HEADER_PAD + bigH + FOOTER,
    cells,
  }
}

function make2Big4Small(): { width: number; height: number; cells: LayoutCell[] } {
  const contentW = 640
  const bigW = (contentW - GAP) / 2
  const bigH = 320
  const smallW = (contentW - GAP * 3) / 4
  const smallH = 180
  const cells: LayoutCell[] = [
    { x: PAD, y: HEADER_PAD, w: bigW, h: bigH, aspect: bigW / bigH },
    { x: PAD + bigW + GAP, y: HEADER_PAD, w: bigW, h: bigH, aspect: bigW / bigH },
  ]
  for (let i = 0; i < 4; i++) {
    cells.push({
      x: PAD + i * (smallW + GAP),
      y: HEADER_PAD + bigH + GAP,
      w: smallW,
      h: smallH,
      aspect: smallW / smallH,
    })
  }
  return {
    width: PAD * 2 + contentW,
    height: HEADER_PAD + bigH + GAP + smallH + FOOTER,
    cells,
  }
}

export const LAYOUTS: Layout[] = [
  (() => {
    const g = makeGridCells(1, 4, 500, 360)
    return { id: '1x4', label: '1×4 Dải dọc', tag: '4 tấm', cols: 1, rows: 4, ...g }
  })(),
  (() => {
    const g = makeGridCells(1, 3, 500, 375)
    return { id: '1x3', label: '1×3 Dải dọc', tag: '3 tấm', cols: 1, rows: 3, ...g }
  })(),
  (() => {
    const g = make1Big3Small()
    return { id: '1p3', label: '1 To · 3 Nhỏ', tag: '4 tấm', cols: 3, rows: 2, ...g }
  })(),
  (() => {
    const g = makeGridCells(1, 2, 540, 440)
    return { id: '2x1', label: '2 Ảnh To', tag: '2 tấm', cols: 1, rows: 2, ...g }
  })(),
  (() => {
    const g = make1Big2SmallSide()
    return { id: '1p2', label: '1 Lớn · 2 Nhỏ', tag: '3 tấm', cols: 2, rows: 2, ...g }
  })(),
  (() => {
    const g = make2Big4Small()
    return { id: '2p4', label: '2 To · 4 Nhỏ', tag: '6 tấm', cols: 4, rows: 2, ...g }
  })(),
  (() => {
    const g = makeGridCells(2, 2, 330, 330)
    return { id: '2x2', label: '2×2 Vuông', tag: '4 tấm', cols: 2, rows: 2, ...g }
  })(),
  (() => {
    const g = makeGridCells(2, 3, 320, 300)
    return { id: '2x3', label: '2×3 Lưới', tag: '6 tấm', cols: 2, rows: 3, ...g }
  })(),
  (() => {
    const g = makeGridCells(3, 3, 230, 230)
    return { id: '3x3', label: '3×3 Lưới', tag: '9 tấm', cols: 3, rows: 3, ...g }
  })(),
]

export const cellCount = (l: Layout) => l.cells.length

export const getLayout = (id: string) => LAYOUTS.find((l) => l.id === id) ?? LAYOUTS[0]

export function stripSize(l: Layout) {
  return {
    width: l.width,
    height: l.height,
  }
}

export function cellPos(l: Layout, i: number) {
  const c = l.cells[i] ?? l.cells[0]
  return { x: c.x, y: c.y, w: c.w, h: c.h }
}
