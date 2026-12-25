import { FOOTER, HEADER_PAD, PAD, stripSize, type Layout } from './layouts.ts'

export interface FrameSlot {
  x: number
  y: number
  w: number
  h: number
}

export interface FrameTheme {
  id: string
  label: string
  kind: 'solid' | 'special'
  layoutId?: string
  bg: string
  fg: string
  accent: string
  cellRadius: number
  swatch: string
  overlayUrl?: string
  canvasSize?: { width: number; height: number }
  slots?: FrameSlot[]
}

export const DEFAULT_FRAME_ID = 'solid-white'

export function getFrameThumbUrl(theme: FrameTheme): string | undefined {
  if (!theme.overlayUrl) return undefined
  const m = theme.overlayUrl.match(/^\/frames\/([^/]+)\.webp$/i)
  return m ? `/frames/thumbs/${m[1]}.webp` : theme.overlayUrl
}

export const SOLID_FRAME_THEMES: FrameTheme[] = [
  {
    id: 'solid-white',
    label: 'Trắng',
    kind: 'solid',
    bg: '#ffffff',
    fg: '#171514',
    accent: '#9e1a22',
    cellRadius: 4,
    swatch: '#ffffff',
  },
  {
    id: 'solid-black',
    label: 'Đen',
    kind: 'solid',
    bg: '#161413',
    fg: '#f7f4ef',
    accent: '#e3b873',
    cellRadius: 4,
    swatch: '#161413',
  },
  {
    id: 'solid-red',
    label: 'Đỏ',
    kind: 'solid',
    bg: '#8c141b',
    fg: '#fff5f2',
    accent: '#ffd6a5',
    cellRadius: 4,
    swatch: '#8c141b',
  },
  {
    id: 'solid-pink',
    label: 'Hồng',
    kind: 'solid',
    bg: '#f9d8e6',
    fg: '#6b1d3d',
    accent: '#d94884',
    cellRadius: 6,
    swatch: '#f9d8e6',
  },
  {
    id: 'solid-green',
    label: 'Xanh lá',
    kind: 'solid',
    bg: '#245c3f',
    fg: '#f3f8f2',
    accent: '#b7e4c7',
    cellRadius: 4,
    swatch: '#245c3f',
  },
  {
    id: 'solid-blue',
    label: 'Xanh dương',
    kind: 'solid',
    bg: '#1d4c84',
    fg: '#f0f7ff',
    accent: '#bae6fd',
    cellRadius: 4,
    swatch: '#1d4c84',
  },
  {
    id: 'solid-butter',
    label: 'Vàng bơ',
    kind: 'solid',
    bg: '#fef0b8',
    fg: '#433010',
    accent: '#b45309',
    cellRadius: 6,
    swatch: '#fef0b8',
  },
  {
    id: 'solid-lavender',
    label: 'Tím pastel',
    kind: 'solid',
    bg: '#e8dff9',
    fg: '#3b2063',
    accent: '#7c3aed',
    cellRadius: 6,
    swatch: '#e8dff9',
  },
  {
    id: 'solid-cream',
    label: 'Kem be',
    kind: 'solid',
    bg: '#efe6d5',
    fg: '#3a2b1d',
    accent: '#8c5a32',
    cellRadius: 4,
    swatch: '#efe6d5',
  },
  {
    id: 'solid-matcha',
    label: 'Matcha',
    kind: 'solid',
    bg: '#dce9cb',
    fg: '#243a18',
    accent: '#4d7c0f',
    cellRadius: 6,
    swatch: '#dce9cb',
  },
  {
    id: 'solid-cocoa',
    label: 'Cacao',
    kind: 'solid',
    bg: '#3B2218',
    fg: '#F1E6D6',
    accent: '#FFC83D',
    cellRadius: 4,
    swatch: '#3B2218',
  },
  {
    id: 'solid-passion',
    label: 'Chanh dây',
    kind: 'solid',
    bg: '#FFC83D',
    fg: '#3B2218',
    accent: '#3B2218',
    cellRadius: 6,
    swatch: '#FFC83D',
  },
]

export const SPECIAL_FRAME_THEMES: FrameTheme[] = [
  {
    id: '1x4-old-ticket',
    layoutId: '1x4',
    label: 'Tem Bưu Điện',
    kind: 'special',
    bg: '#d8c3a2',
    fg: '#3e2c1c',
    accent: '#8c6b47',
    cellRadius: 0,
    swatch: '#d8c3a2',
    overlayUrl: '/frames/1x4-old-ticket.webp',
    canvasSize: { width: 341, height: 1024 },
    slots: [
      { x: 16, y: 23, w: 310, h: 215 },
      { x: 16, y: 248, w: 310, h: 214 },
      { x: 16, y: 473, w: 310, h: 214 },
      { x: 16, y: 698, w: 310, h: 210 },
    ],
  },
  {
    id: '1x4-social-white',
    layoutId: '1x4',
    label: 'Social Trắng',
    kind: 'special',
    bg: '#ffffff',
    fg: '#171514',
    accent: '#ef4444',
    cellRadius: 0,
    swatch: '#ffffff',
    overlayUrl: '/frames/1x4-social-white.webp',
    canvasSize: { width: 338, height: 1024 },
    slots: [
      { x: 29, y: 59, w: 282, h: 188 },
      { x: 30, y: 274, w: 281, h: 188 },
      { x: 30, y: 492, w: 282, h: 189 },
      { x: 30, y: 707, w: 281, h: 189 },
    ],
  },
  {
    id: '1x4-music-black',
    layoutId: '1x4',
    label: 'Music Player',
    kind: 'special',
    bg: '#050505',
    fg: '#ffffff',
    accent: '#d4d4d8',
    cellRadius: 0,
    swatch: '#050505',
    overlayUrl: '/frames/1x4-music-black.webp',
    canvasSize: { width: 344, height: 1024 },
    slots: [
      { x: 29, y: 60, w: 276, h: 187 },
      { x: 29, y: 277, w: 276, h: 186 },
      { x: 27, y: 496, w: 277, h: 186 },
      { x: 29, y: 713, w: 276, h: 185 },
    ],
  },
  {
    id: '1x4-exclusive',
    layoutId: '1x4',
    label: 'Tạp Chí Exclusive',
    kind: 'special',
    bg: '#f5f4f0',
    fg: '#111111',
    accent: '#111111',
    cellRadius: 0,
    swatch: '#f5f4f0',
    overlayUrl: '/frames/1x4-exclusive.webp',
    canvasSize: { width: 340, height: 1024 },
    slots: [
      { x: 21, y: 186, w: 297, h: 183 },
      { x: 21, y: 381, w: 297, h: 183 },
      { x: 21, y: 576, w: 297, h: 182 },
      { x: 21, y: 771, w: 297, h: 182 },
    ],
  },
  {
    id: '1x4-chrome-white',
    layoutId: '1x4',
    label: 'Chrome Trắng',
    kind: 'special',
    bg: '#ffffff',
    fg: '#171514',
    accent: '#171514',
    cellRadius: 0,
    swatch: '#ffffff',
    overlayUrl: '/frames/1x4-chrome-white.webp',
    canvasSize: { width: 407, height: 1024 },
    slots: [
      { x: 35, y: 38, w: 334, h: 196 },
      { x: 38, y: 260, w: 331, h: 193 },
      { x: 37, y: 480, w: 332, h: 193 },
      { x: 37, y: 699, w: 335, h: 194 },
    ],
  },
  {
    id: '1x3-vintage-wood',
    layoutId: '1x3',
    label: 'Gỗ Cổ Điển',
    kind: 'special',
    bg: '#3b1c0e',
    fg: '#f7efe4',
    accent: '#d6b88d',
    cellRadius: 0,
    swatch: '#3b1c0e',
    overlayUrl: '/frames/1x3-vintage-wood.webp',
    canvasSize: { width: 341, height: 1024 },
    slots: [
      { x: 30, y: 92, w: 283, h: 202 },
      { x: 30, y: 325, w: 283, h: 202 },
      { x: 30, y: 558, w: 283, h: 202 },
    ],
  },
  {
    id: '1x3-cinema-ticket',
    layoutId: '1x3',
    label: 'Vé Rạp Phim',
    kind: 'special',
    bg: '#1f2e43',
    fg: '#f6e7bd',
    accent: '#a92828',
    cellRadius: 0,
    swatch: '#1f2e43',
    overlayUrl: '/frames/1x3-cinema-ticket.webp',
    canvasSize: { width: 341, height: 1024 },
    slots: [
      { x: 30, y: 41, w: 278, h: 262 },
      { x: 30, y: 319, w: 278, h: 262 },
      { x: 30, y: 598, w: 278, h: 263 },
    ],
  },
  {
    id: '1x3-y2k-chrome',
    layoutId: '1x3',
    label: 'Y2K Chrome',
    kind: 'special',
    bg: '#b7b4ae',
    fg: '#1f1d1b',
    accent: '#71717a',
    cellRadius: 0,
    swatch: '#b7b4ae',
    overlayUrl: '/frames/1x3-y2k-chrome.webp',
    canvasSize: { width: 344, height: 1024 },
    slots: [
      { x: 20, y: 76, w: 305, h: 266 },
      { x: 20, y: 360, w: 305, h: 265 },
      { x: 20, y: 646, w: 305, h: 265 },
    ],
  },
  {
    id: '1x3-film-90s',
    layoutId: '1x3',
    label: 'Cuộn Film 90s',
    kind: 'special',
    bg: '#171717',
    fg: '#f5f5f4',
    accent: '#171717',
    cellRadius: 0,
    swatch: '#171717',
    overlayUrl: '/frames/1x3-film-90s.webp',
    canvasSize: { width: 366, height: 1024 },
    slots: [
      { x: 60, y: 47, w: 245, h: 265 },
      { x: 61, y: 367, w: 244, h: 258 },
      { x: 61, y: 680, w: 244, h: 260 },
    ],
  },
  {
    id: '1x3-sport-ticket',
    layoutId: '1x3',
    label: 'Vé Thể Thao',
    kind: 'special',
    bg: '#153d5c',
    fg: '#ffffff',
    accent: '#dbeafe',
    cellRadius: 0,
    swatch: '#153d5c',
    overlayUrl: '/frames/1x3-sport-ticket.webp',
    canvasSize: { width: 242, height: 729 },
    slots: [
      { x: 30, y: 54, w: 188, h: 160 },
      { x: 30, y: 232, w: 188, h: 159 },
      { x: 30, y: 410, w: 188, h: 159 },
    ],
  },
  {
    id: '1x3-denim-star',
    layoutId: '1x3',
    label: 'Denim Ngôi Sao',
    kind: 'special',
    bg: '#1c3252',
    fg: '#f8fafc',
    accent: '#93c5fd',
    cellRadius: 0,
    swatch: '#1c3252',
    overlayUrl: '/frames/1x3-denim-star.webp',
    canvasSize: { width: 356, height: 991 },
    slots: [
      { x: 53, y: 53, w: 251, h: 227 },
      { x: 52, y: 309, w: 250, h: 226 },
      { x: 52, y: 562, w: 251, h: 221 },
    ],
  },
  {
    id: '2x2-spider-web',
    layoutId: '2x2',
    label: 'Mạng Nhện Đỏ',
    kind: 'special',
    bg: '#070707',
    fg: '#dc2626',
    accent: '#991b1b',
    cellRadius: 0,
    swatch: '#070707',
    overlayUrl: '/frames/2x2-spider-web.webp',
    canvasSize: { width: 688, height: 1024 },
    slots: [
      { x: 42, y: 127, w: 285, h: 361 },
      { x: 361, y: 127, w: 285, h: 361 },
      { x: 42, y: 529, w: 285, h: 379 },
      { x: 361, y: 529, w: 285, h: 379 },
    ],
  },
  {
    id: '2x2-velvet-star',
    layoutId: '2x2',
    label: 'Nhung Đỏ Sao',
    kind: 'special',
    bg: '#3a0909',
    fg: '#f6eccb',
    accent: '#e9d48b',
    cellRadius: 0,
    swatch: '#3a0909',
    overlayUrl: '/frames/2x2-velvet-star.webp',
    canvasSize: { width: 683, height: 1024 },
    slots: [
      { x: 41, y: 58, w: 300, h: 416 },
      { x: 350, y: 59, w: 299, h: 415 },
      { x: 41, y: 482, w: 300, h: 416 },
      { x: 350, y: 483, w: 299, h: 415 },
    ],
  },
  {
    id: '2x2-best-friend-bears',
    layoutId: '2x2',
    label: 'Best Friend Gấu',
    kind: 'special',
    bg: '#f4e9d3',
    fg: '#3f3325',
    accent: '#768758',
    cellRadius: 0,
    swatch: '#f4e9d3',
    overlayUrl: '/frames/2x2-best-friend-bears.webp',
    canvasSize: { width: 1181, height: 1772 },
    slots: [
      { x: 91, y: 171, w: 493, h: 689 },
      { x: 597, y: 171, w: 492, h: 689 },
      { x: 89, y: 875, w: 494, h: 707 },
      { x: 596, y: 874, w: 496, h: 707 },
    ],
  },
  {
    id: '2x2-so-fresh',
    layoutId: '2x2',
    label: 'So Fresh Polaroid',
    kind: 'special',
    bg: '#882828',
    fg: '#ffffff',
    accent: '#ec4899',
    cellRadius: 0,
    swatch: '#882828',
    overlayUrl: '/frames/2x2-so-fresh.webp',
    // The 2× export uses the full 2400 × 3600 source resolution.
    canvasSize: { width: 1200, height: 1800 },
    slots: [
      { x: 68, y: 245, w: 501, h: 482 },
      { x: 713, y: 316, w: 396, h: 397 },
      { x: 111, y: 958, w: 383, h: 382 },
      { x: 617, y: 1079, w: 525, h: 505 },
    ],
  },
  {
    id: '2x3-happy-daisy',
    layoutId: '2x3',
    label: 'Hoa Cúc Smile',
    kind: 'special',
    bg: '#ffffff',
    fg: '#2e2d2b',
    accent: '#facc15',
    cellRadius: 0,
    swatch: '#ffffff',
    overlayUrl: '/frames/2x3-happy-daisy.webp',
    canvasSize: { width: 666, height: 880 },
    slots: [
      { x: 18, y: 49, w: 301, h: 228 },
      { x: 335, y: 49, w: 302, h: 228 },
      { x: 18, y: 292, w: 301, h: 228 },
      { x: 335, y: 292, w: 302, h: 228 },
      { x: 18, y: 536, w: 301, h: 227 },
      { x: 335, y: 536, w: 302, h: 227 },
    ],
  },
  {
    id: '2x3-good-morning',
    layoutId: '2x3',
    label: 'Bữa Sáng Trứng',
    kind: 'special',
    bg: '#fc8a6b',
    fg: '#ffffff',
    accent: '#fde047',
    cellRadius: 0,
    swatch: '#fc8a6b',
    overlayUrl: '/frames/2x3-good-morning.webp',
    canvasSize: { width: 681, height: 884 },
    slots: [
      { x: 34, y: 54, w: 296, h: 222 },
      { x: 351, y: 54, w: 297, h: 222 },
      { x: 34, y: 298, w: 296, h: 220 },
      { x: 351, y: 298, w: 297, h: 220 },
      { x: 34, y: 543, w: 296, h: 219 },
      { x: 351, y: 543, w: 297, h: 219 },
    ],
  },
  {
    id: '2x3-kaiju-yellow',
    layoutId: '2x3',
    label: 'Khủng Long Vàng',
    kind: 'special',
    bg: '#ffc20e',
    fg: '#171514',
    accent: '#22c55e',
    cellRadius: 0,
    swatch: '#ffc20e',
    overlayUrl: '/frames/2x3-kaiju-yellow.webp',
    canvasSize: { width: 684, height: 885 },
    slots: [
      { x: 32, y: 52, w: 298, h: 225 },
      { x: 349, y: 52, w: 300, h: 225 },
      { x: 32, y: 295, w: 298, h: 225 },
      { x: 349, y: 295, w: 300, h: 225 },
      { x: 32, y: 539, w: 298, h: 225 },
      { x: 349, y: 539, w: 300, h: 225 },
    ],
  },
  {
    id: '2x3-party-confetti',
    layoutId: '2x3',
    label: 'Tiệc Sắc Màu',
    kind: 'special',
    bg: '#151515',
    fg: '#ffffff',
    accent: '#60a5fa',
    cellRadius: 0,
    swatch: '#151515',
    overlayUrl: '/frames/2x3-party-confetti.webp',
    canvasSize: { width: 677, height: 880 },
    slots: [
      { x: 30, y: 50, w: 300, h: 226 },
      { x: 347, y: 50, w: 300, h: 226 },
      { x: 30, y: 293, w: 300, h: 226 },
      { x: 347, y: 293, w: 300, h: 226 },
      { x: 30, y: 537, w: 300, h: 226 },
      { x: 347, y: 537, w: 300, h: 226 },
    ],
  },
  {
    id: '2x3-kpop-scrapbook',
    layoutId: '2x3',
    label: 'Scrapbook Đen',
    kind: 'special',
    bg: '#141414',
    fg: '#ffffff',
    accent: '#22c55e',
    cellRadius: 0,
    swatch: '#141414',
    overlayUrl: '/frames/2x3-kpop-scrapbook.webp',
    canvasSize: { width: 461, height: 692 },
    slots: [
      { x: 16, y: 66, w: 201, h: 177 },
      { x: 248, y: 67, w: 197, h: 178 },
      { x: 14, y: 257, w: 199, h: 180 },
      { x: 244, y: 255, w: 200, h: 178 },
      { x: 16, y: 447, w: 196, h: 177 },
      { x: 249, y: 447, w: 195, h: 176 },
    ],
  },
  {
    id: '2x3-loopy-pink',
    layoutId: '2x3',
    label: 'Loopy Hồng',
    kind: 'special',
    bg: '#ffc2c9',
    fg: '#701d43',
    accent: '#ef709e',
    cellRadius: 0,
    swatch: '#ffc2c9',
    overlayUrl: '/frames/2x3-loopy-pink.webp',
    canvasSize: { width: 1120, height: 1368 },
    slots: [
      { x: 25, y: 25, w: 524, h: 393 },
      { x: 571, y: 25, w: 524, h: 393 },
      { x: 25, y: 440, w: 524, h: 392 },
      { x: 571, y: 440, w: 524, h: 392 },
      { x: 25, y: 854, w: 524, h: 390 },
      { x: 571, y: 854, w: 524, h: 390 },
    ],
  },
  {
    id: '2x3-hello-kitty-gingham',
    layoutId: '2x3',
    label: 'Hello Kitty Caro',
    kind: 'special',
    bg: '#ffdfeb',
    fg: '#72133b',
    accent: '#ec2178',
    cellRadius: 0,
    swatch: '#ffdfeb',
    overlayUrl: '/frames/2x3-hello-kitty-gingham.webp',
    canvasSize: { width: 1120, height: 1368 },
    slots: [
      { x: 26, y: 26, w: 522, h: 390 },
      { x: 572, y: 26, w: 522, h: 390 },
      { x: 26, y: 441, w: 522, h: 390 },
      { x: 572, y: 440, w: 522, h: 391 },
      { x: 26, y: 855, w: 522, h: 390 },
      { x: 572, y: 848, w: 522, h: 390 },
    ],
  },
  {
    id: '2x3-powerpuff-girls',
    layoutId: '2x3',
    label: 'Powerpuff Girls',
    kind: 'special',
    bg: '#b4d1ea',
    fg: '#233851',
    accent: '#ee5ea5',
    cellRadius: 0,
    swatch: '#b4d1ea',
    overlayUrl: '/frames/2x3-powerpuff-girls.webp',
    canvasSize: { width: 1120, height: 1368 },
    slots: [
      { x: 30, y: 30, w: 514, h: 383 },
      { x: 575, y: 30, w: 514, h: 383 },
      { x: 30, y: 444, w: 514, h: 384 },
      { x: 576, y: 444, w: 514, h: 383 },
      { x: 30, y: 859, w: 514, h: 383 },
      { x: 576, y: 859, w: 513, h: 383 },
    ],
  },
  {
    id: '2x3-lucky-charm',
    layoutId: '2x3',
    label: 'Lucky Charm',
    kind: 'special',
    bg: '#f8fff1',
    fg: '#184524',
    accent: '#51a43d',
    cellRadius: 0,
    swatch: '#83c653',
    overlayUrl: '/frames/2x3-lucky-charm.webp',
    canvasSize: { width: 1120, height: 1368 },
    slots: [
      { x: 26, y: 26, w: 522, h: 391 },
      { x: 572, y: 26, w: 522, h: 391 },
      { x: 26, y: 441, w: 522, h: 390 },
      { x: 572, y: 440, w: 522, h: 391 },
      { x: 26, y: 856, w: 521, h: 390 },
      { x: 572, y: 856, w: 521, h: 390 },
    ],
  },
  {
    id: '2x3-y2k-blue-gingham',
    layoutId: '2x3',
    label: 'Y2K Caro Xanh',
    kind: 'special',
    bg: '#d5e6f2',
    fg: '#0d416a',
    accent: '#407ba8',
    cellRadius: 0,
    swatch: '#91b7d6',
    overlayUrl: '/frames/2x3-y2k-blue-gingham.webp',
    canvasSize: { width: 1120, height: 1368 },
    slots: [
      { x: 25, y: 26, w: 524, h: 391 },
      { x: 571, y: 26, w: 524, h: 391 },
      { x: 25, y: 440, w: 524, h: 392 },
      { x: 571, y: 440, w: 524, h: 392 },
      { x: 25, y: 854, w: 524, h: 389 },
      { x: 571, y: 854, w: 524, h: 390 },
    ],
  },
]

export const FRAME_THEMES: FrameTheme[] = [...SOLID_FRAME_THEMES, ...SPECIAL_FRAME_THEMES]

export function getSolidFrames(): FrameTheme[] {
  return SOLID_FRAME_THEMES
}

export function getSpecialFramesForLayout(layoutId: string): FrameTheme[] {
  return SPECIAL_FRAME_THEMES.filter((f) => f.layoutId === layoutId)
}

export function getFrameTheme(id: string, layoutId?: string): FrameTheme {
  const found = FRAME_THEMES.find((f) => f.id === id)
  if (!found) return SOLID_FRAME_THEMES[0]
  if (found.kind === 'special' && layoutId && found.layoutId !== layoutId) {
    return SOLID_FRAME_THEMES[0]
  }
  return found
}

export function getFrameGeometry(
  layout: Layout,
  theme: FrameTheme,
): { width: number; height: number; cells: FrameSlot[] } {
  if (
    theme.kind === 'special' &&
    theme.canvasSize &&
    theme.slots &&
    theme.slots.length === layout.cells.length
  ) {
    return {
      width: theme.canvasSize.width,
      height: theme.canvasSize.height,
      cells: theme.slots,
    }
  }
  const { width, height } = stripSize(layout)
  return {
    width,
    height,
    cells: layout.cells,
  }
}

export function frameContainerStyle(theme: FrameTheme): Record<string, string> {
  return {
    backgroundColor: theme.bg,
    color: theme.fg,
  }
}

export function drawFrameBackground(
  ctx: CanvasRenderingContext2D,
  theme: FrameTheme,
  width: number,
  height: number,
) {
  ctx.fillStyle = theme.bg
  ctx.fillRect(0, 0, width, height)
}

function hashString(input: string): number {
  let h = 2166136261
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function pickRandom<T>(rng: () => number, list: readonly T[]): T {
  return list[Math.floor(rng() * list.length)]
}

export function drawFrameForeground(
  ctx: CanvasRenderingContext2D,
  theme: FrameTheme,
  width: number,
  height: number,
  layout: Layout,
  options?: { dateText?: string; seed?: number },
) {
  if (theme.kind === 'special') return

  const seedNum = hashString(`${theme.id}:${layout.id}:${options?.seed ?? 1}`)
  const rng = mulberry32(seedNum)
  const dateStr = options?.dateText || new Date().toLocaleDateString('vi-VN')

  const topPool = [
    'CHẠM PHOTOBOOTH',
    'CHẠM · STUDIO',
    dateStr,
    'MEMORY FRAME',
    'GOOD TIMES',
    'KEEP THIS MOMENT',
  ]
  const sidePool = [
    'CHẠM PHOTOBOOTH',
    'MEMORY',
    'MEMORIES',
    dateStr,
    'GOOD TIMES',
    'KEEP THIS MOMENT',
  ]
  const cornerPool = [
    'MEMORY',
    dateStr,
    'CHẠM ★',
    'KEEP THIS',
    'SNAPSHOT',
    'MEMORIES',
  ]

  const topLabel = pickRandom(rng, topPool)
  let sideLeftLabel = pickRandom(rng, sidePool)
  if (sideLeftLabel === topLabel) {
    sideLeftLabel = sidePool[(sidePool.indexOf(sideLeftLabel) + 1) % sidePool.length]
  }
  let sideRightLabel = pickRandom(rng, sidePool)
  if (sideRightLabel === sideLeftLabel) {
    sideRightLabel = sidePool[(sidePool.indexOf(sideRightLabel) + 2) % sidePool.length]
  }
  const bottomLeft = pickRandom(rng, cornerPool)
  let bottomRight = pickRandom(rng, cornerPool)
  if (bottomRight === bottomLeft) {
    bottomRight = cornerPool[(cornerPool.indexOf(bottomRight) + 1) % cornerPool.length]
  }

  ctx.save()
  ctx.fillStyle = theme.fg

  // 1. Top margin stamp (y strictly inside HEADER_PAD safe zone above first photo cell)
  const topMode = Math.floor(rng() * 3)
  const topY = Math.max(14, HEADER_PAD - 20)
  ctx.font = '700 11px "Be Vietnam Pro", sans-serif'
  ctx.textBaseline = 'middle'
  ctx.globalAlpha = 0.72
  if (topMode === 0) {
    ctx.textAlign = 'left'
    ctx.fillText(`✦ ${topLabel}`, PAD, topY)
    ctx.textAlign = 'right'
    ctx.fillText(dateStr, width - PAD, topY)
  } else if (topMode === 1) {
    ctx.textAlign = 'center'
    ctx.fillText(`★ ${topLabel} · ${dateStr} ★`, width / 2, topY)
  } else {
    ctx.textAlign = 'left'
    ctx.fillText(dateStr, PAD, topY)
    ctx.textAlign = 'right'
    ctx.fillText(`${topLabel} ✦`, width - PAD, topY)
  }

  // 2. Vertical side margin stamps (strictly in outer PAD margins, never touching cells)
  const midY = HEADER_PAD + (height - HEADER_PAD - FOOTER) * (0.28 + rng() * 0.44)
  const altY = HEADER_PAD + (height - HEADER_PAD - FOOTER) * (0.25 + rng() * 0.5)
  const showLeft = rng() > 0.22
  const showRight = rng() > 0.22

  ctx.font = '700 10px "Be Vietnam Pro", sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.globalAlpha = 0.58

  if (showLeft) {
    ctx.save()
    ctx.translate(PAD / 2 - 2, midY)
    ctx.rotate(-Math.PI / 2)
    ctx.fillText(`✦ ${sideLeftLabel}`, 0, 0)
    ctx.restore()
  }

  if (showRight) {
    ctx.save()
    ctx.translate(width - PAD / 2 + 2, altY)
    ctx.rotate(Math.PI / 2)
    ctx.fillText(`${sideRightLabel} ★`, 0, 0)
    ctx.restore()
  }

  // 3. Bottom corner micro-stamps inside footer edge (away from centered caption & date)
  const cornerY = height - 18
  ctx.font = '700 10px "Be Vietnam Pro", sans-serif'
  ctx.textBaseline = 'bottom'
  ctx.globalAlpha = 0.55

  if (rng() > 0.2) {
    ctx.textAlign = 'left'
    ctx.fillText(`✦ ${bottomLeft}`, PAD, cornerY)
  }
  if (rng() > 0.2) {
    ctx.textAlign = 'right'
    ctx.fillText(`${bottomRight} ★`, width - PAD, cornerY)
  }

  // 4. Subtle accent star/sparkle dots in safe top/bottom corners
  ctx.fillStyle = theme.accent
  ctx.globalAlpha = 0.85
  ctx.font = '700 12px "Be Vietnam Pro", sans-serif'
  ctx.textBaseline = 'middle'
  if (rng() > 0.35) {
    ctx.textAlign = 'center'
    const starX = rng() > 0.5 ? PAD / 2 : width - PAD / 2
    ctx.fillText('✦', starX, HEADER_PAD + 14)
  }

  ctx.restore()
}
