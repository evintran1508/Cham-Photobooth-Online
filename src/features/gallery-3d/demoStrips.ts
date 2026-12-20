import { formatGalleryDate, formatGalleryDateShort, type Gallery3DItem } from './types'

interface MockMemeSpec {
  id: string
  title: string
  layoutId: '1x4' | '1x3' | '2x2'
  bg: string
  fg: string
  accent: string
  daysAgo: number
  sources: string[]
}

const MOCK_SPECS: MockMemeSpec[] = [
  {
    id: 'mock-1',
    title: 'Chạm Photobooth #1',
    layoutId: '1x4',
    bg: '#1D1410',
    fg: '#F3E8D8',
    accent: '#FFC83D',
    daysAgo: 1,
    sources: [
      '/memes/pose-01.jpg',
      '/memes/pose-02.jpg',
      '/memes/pose-03.jpg',
      '/memes/pose-04.jpg',
    ],
  },
  {
    id: 'mock-2',
    title: 'Chạm Photobooth #2',
    layoutId: '2x2',
    bg: '#F3E8D6',
    fg: '#2B1810',
    accent: '#B8893E',
    daysAgo: 2,
    sources: [
      '/memes/pose-05.jpg',
      '/memes/pose-06.jpg',
      '/memes/pose-07.jpg',
      '/memes/pose-08.jpg',
    ],
  },
  {
    id: 'mock-3',
    title: 'Chạm Photobooth #3',
    layoutId: '1x3',
    bg: '#F8F1E7',
    fg: '#261812',
    accent: '#8E5B32',
    daysAgo: 3,
    sources: ['/memes/pose-09.jpg', '/memes/pose-10.jpg', '/memes/pose-11.jpg'],
  },
  {
    id: 'mock-4',
    title: 'Chạm Photobooth #4',
    layoutId: '2x2',
    bg: '#3B2218',
    fg: '#F5EADB',
    accent: '#F3B562',
    daysAgo: 4,
    sources: [
      '/memes/pose-12.jpg',
      '/memes/pose-13.jpg',
      '/memes/pose-14.jpg',
      '/memes/pose-15.jpg',
    ],
  },
  {
    id: 'mock-5',
    title: 'Chạm Photobooth #5',
    layoutId: '1x4',
    bg: '#EDE0CD',
    fg: '#332016',
    accent: '#B8893E',
    daysAgo: 5,
    sources: [
      '/memes/pose-16.jpg',
      '/memes/pose-17.jpg',
      '/memes/pose-18.jpg',
      '/memes/pose-19.jpg',
    ],
  },
]

const imageCache = new Map<string, Promise<HTMLImageElement | null>>()

function loadOptionalImage(src: string): Promise<HTMLImageElement | null> {
  const existing = imageCache.get(src)
  if (existing) return existing

  const promise = new Promise<HTMLImageElement | null>((resolve) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => resolve(img)
    img.onerror = () => resolve(null)
    img.src = src
  })
  imageCache.set(src, promise)
  return promise
}

function drawCoverImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number,
) {
  const imgRatio = img.naturalWidth / Math.max(1, img.naturalHeight)
  const boxRatio = w / Math.max(1, h)
  let sx = 0
  let sy = 0
  let sw = img.naturalWidth
  let sh = img.naturalHeight

  if (imgRatio > boxRatio) {
    sw = sh * boxRatio
    sx = (img.naturalWidth - sw) / 2
  } else {
    sh = sw / boxRatio
    sy = (img.naturalHeight - sh) / 2
  }

  ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h)
}

function drawFallbackCell(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  seed: number,
  accent: string,
) {
  const grad = ctx.createLinearGradient(x, y, x + w, y + h)
  const palettes = [
    ['#543222', '#26150E'],
    ['#6B4229', '#311B12'],
    ['#472A1E', '#1E110C'],
    ['#754C30', '#2E1A11'],
  ]
  const [c1, c2] = palettes[seed % palettes.length]
  grad.addColorStop(0, c1)
  grad.addColorStop(1, c2)
  ctx.fillStyle = grad
  ctx.fillRect(x, y, w, h)

  ctx.strokeStyle = accent
  ctx.globalAlpha = 0.35
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.arc(x + w / 2, y + h / 2, Math.min(w, h) * 0.16, 0, Math.PI * 2)
  ctx.stroke()
  ctx.globalAlpha = 1
}

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const radius = Math.min(r, w / 2, h / 2)
  ctx.beginPath()
  ctx.moveTo(x + radius, y)
  ctx.lineTo(x + w - radius, y)
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius)
  ctx.lineTo(x + w, y + h - radius)
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h)
  ctx.lineTo(x + radius, y + h)
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius)
  ctx.lineTo(x, y + radius)
  ctx.quadraticCurveTo(x, y, x + radius, y)
  ctx.closePath()
}

function canvasToBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob)
        else reject(new Error('Không tạo được ảnh mẫu.'))
      },
      'image/png',
      0.92,
    )
  })
}

async function renderCellBlob(
  img: HTMLImageElement | null,
  seed: number,
  accent: string,
): Promise<Blob> {
  const size = 480
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')!

  if (img) {
    drawCoverImage(ctx, img, 0, 0, size, size)
  } else {
    drawFallbackCell(ctx, 0, 0, size, size, seed, accent)
  }
  return canvasToBlob(canvas)
}

async function renderMockMemeSet(spec: MockMemeSpec, index: number): Promise<Gallery3DItem> {
  const pad = 28
  const gap = 14
  const footer = 90
  const cols = spec.layoutId === '2x2' ? 2 : 1
  const rows = spec.layoutId === '1x4' ? 4 : spec.layoutId === '1x3' ? 3 : 2
  const cellW = cols === 1 ? 390 : 244
  const cellH = spec.layoutId === '1x4' ? 248 : spec.layoutId === '1x3' ? 286 : 244

  const width = pad * 2 + cols * cellW + (cols - 1) * gap
  const height = pad + rows * cellH + (rows - 1) * gap + footer

  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')!

  ctx.fillStyle = spec.bg
  ctx.fillRect(0, 0, width, height)

  ctx.strokeStyle = spec.accent
  ctx.globalAlpha = 0.35
  ctx.lineWidth = 1.5
  ctx.strokeRect(10, 10, width - 20, height - 20)
  ctx.globalAlpha = 1

  const loaded = await Promise.all(spec.sources.map((src) => loadOptionalImage(src)))

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const cellIndex = r * cols + c
      const x = pad + c * (cellW + gap)
      const y = pad + r * (cellH + gap)
      const img = loaded[cellIndex]

      ctx.save()
      roundRectPath(ctx, x, y, cellW, cellH, 6)
      ctx.clip()
      if (img) {
        drawCoverImage(ctx, img, x, y, cellW, cellH)
      } else {
        drawFallbackCell(ctx, x, y, cellW, cellH, index * 4 + cellIndex, spec.accent)
      }
      ctx.restore()
    }
  }

  const createdAt = Date.now() - spec.daysAgo * 86_400_000
  const shortDate = formatGalleryDateShort(createdAt)

  ctx.fillStyle = spec.fg
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.font = '700 26px "Cormorant Garamond", Georgia, serif'
  ctx.fillText(spec.title, width / 2, height - 52)

  ctx.globalAlpha = 0.72
  ctx.font = '600 12px "Be Vietnam Pro", system-ui, sans-serif'
  ctx.fillText(`CHẠM GALLERIES · ${shortDate}`, width / 2, height - 25)
  ctx.globalAlpha = 1

  const [stripBlob, cellBlobs] = await Promise.all([
    canvasToBlob(canvas),
    Promise.all(
      spec.sources.map((_, cellIndex) =>
        renderCellBlob(loaded[cellIndex], index * 4 + cellIndex, spec.accent),
      ),
    ),
  ])

  return {
    id: spec.id,
    isMock: true,
    title: spec.title,
    createdAt,
    dateLabel: formatGalleryDate(createdAt),
    shortDate,
    stripBlob,
    stripUrl: URL.createObjectURL(stripBlob),
    cellBlobs,
  }
}

export async function createMockMemeItems(): Promise<Gallery3DItem[]> {
  return Promise.all(MOCK_SPECS.map((spec, idx) => renderMockMemeSet(spec, idx)))
}
