import type { Layout } from './layouts'

export type FramePattern =
  | 'minimal-white'
  | 'kodak-film'
  | 'velvet-crimson'
  | 'coquette-ribbon'
  | 'y2k-chrome'
  | 'denim-stitch'
  | 'matcha-daisy'
  | 'sky-dream'
  | 'checker-pop'
  | 'newspaper-zine'
  | 'sunset-aura'
  | 'midnight-star'

export interface FrameTheme {
  id: string
  label: string
  bg: string
  bgSecondary?: string
  fg: string
  accent: string
  pattern: FramePattern
  cellRadius: number
  swatch: string
}

export const FRAME_THEMES: FrameTheme[] = [
  {
    id: 'classic-white',
    label: 'Trắng Minimal',
    bg: '#ffffff',
    fg: '#171514',
    accent: '#d8d2ca',
    pattern: 'minimal-white',
    cellRadius: 4,
    swatch: '#ffffff',
  },
  {
    id: 'kodak-film',
    label: 'Cuộn Film 35mm',
    bg: '#181615',
    fg: '#f5b841',
    accent: '#e7e2da',
    pattern: 'kodak-film',
    cellRadius: 5,
    swatch: 'linear-gradient(135deg, #181615 62%, #f5b841 100%)',
  },
  {
    id: 'velvet-crimson',
    label: 'Nhung Đỏ Booth',
    bg: '#781016',
    bgSecondary: '#4d080d',
    fg: '#f7ead9',
    accent: '#e3b873',
    pattern: 'velvet-crimson',
    cellRadius: 6,
    swatch: 'linear-gradient(145deg, #9b1a22 0%, #5b090e 100%)',
  },
  {
    id: 'coquette-ribbon',
    label: 'Nơ Coquette',
    bg: '#fff0f5',
    bgSecondary: '#ffd6e6',
    fg: '#7a1f47',
    accent: '#f45d96',
    pattern: 'coquette-ribbon',
    cellRadius: 14,
    swatch: 'linear-gradient(135deg, #fff0f5 45%, #ff9ec4 100%)',
  },
  {
    id: 'y2k-chrome',
    label: 'Y2K Chrome',
    bg: '#dce4ee',
    bgSecondary: '#9aa9bd',
    fg: '#172554',
    accent: '#ff3b8b',
    pattern: 'y2k-chrome',
    cellRadius: 10,
    swatch: 'linear-gradient(135deg, #eef2f7 0%, #98a8bc 55%, #ff78b4 100%)',
  },
  {
    id: 'denim-stitch',
    label: 'Denim Chỉ Vàng',
    bg: '#27436e',
    bgSecondary: '#1b3052',
    fg: '#fef3c7',
    accent: '#fbbf24',
    pattern: 'denim-stitch',
    cellRadius: 8,
    swatch: 'linear-gradient(135deg, #33568a 0%, #1d3356 75%, #fbbf24 100%)',
  },
  {
    id: 'matcha-daisy',
    label: 'Matcha Hoa Cúc',
    bg: '#e5f0d8',
    bgSecondary: '#c7dca9',
    fg: '#253b17',
    accent: '#ffffff',
    pattern: 'matcha-daisy',
    cellRadius: 14,
    swatch: 'linear-gradient(135deg, #eef6e4 0%, #a5c882 100%)',
  },
  {
    id: 'sky-dream',
    label: 'Mây Trời Pastel',
    bg: '#cfe7ff',
    bgSecondary: '#eff7ff',
    fg: '#153a5b',
    accent: '#ffffff',
    pattern: 'sky-dream',
    cellRadius: 16,
    swatch: 'linear-gradient(180deg, #9fd0ff 0%, #eef7ff 100%)',
  },
  {
    id: 'checker-pop',
    label: 'Caro Retro Pop',
    bg: '#fbf5ec',
    bgSecondary: '#221c18',
    fg: '#1d1815',
    accent: '#ff4655',
    pattern: 'checker-pop',
    cellRadius: 4,
    swatch: 'repeating-conic-gradient(#221c18 0% 25%, #fbf5ec 0% 50%) 50% / 14px 14px',
  },
  {
    id: 'newspaper-zine',
    label: 'Tạp Chí Vintage',
    bg: '#efe7d6',
    fg: '#1d1a16',
    accent: '#8a2323',
    pattern: 'newspaper-zine',
    cellRadius: 0,
    swatch: 'linear-gradient(160deg, #f3ecdd 55%, #cfc4ae 100%)',
  },
  {
    id: 'sunset-aura',
    label: 'Hoàng Hôn Aura',
    bg: '#ff758c',
    bgSecondary: '#ff9e75',
    fg: '#ffffff',
    accent: '#ffe8b6',
    pattern: 'sunset-aura',
    cellRadius: 16,
    swatch: 'linear-gradient(150deg, #ff6b8b 0%, #ff9b70 50%, #ffd298 100%)',
  },
  {
    id: 'midnight-star',
    label: 'Đêm Đầy Sao',
    bg: '#0f172a',
    bgSecondary: '#1e293b',
    fg: '#fef08a',
    accent: '#fde047',
    pattern: 'midnight-star',
    cellRadius: 10,
    swatch: 'linear-gradient(145deg, #0f172a 45%, #334155 100%)',
  },
]

export const getFrameTheme = (id: string) =>
  FRAME_THEMES.find((f) => f.id === id) ?? FRAME_THEMES[0]

export function frameContainerStyle(theme: FrameTheme): Record<string, string> {
  if (theme.bgSecondary) {
    return { background: `linear-gradient(165deg, ${theme.bg} 0%, ${theme.bgSecondary} 100%)` }
  }
  return { backgroundColor: theme.bg }
}

function drawFourPointStar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  color: string,
) {
  ctx.save()
  ctx.translate(cx, cy)
  ctx.fillStyle = color
  ctx.beginPath()
  for (let i = 0; i < 8; i++) {
    const rad = i % 2 === 0 ? r : r * 0.32
    const a = (i * Math.PI) / 4
    const x = Math.cos(a) * rad
    const y = Math.sin(a) * rad
    if (i === 0) ctx.moveTo(x, y)
    else ctx.lineTo(x, y)
  }
  ctx.closePath()
  ctx.fill()
  ctx.restore()
}

function drawHeart(ctx: CanvasRenderingContext2D, cx: number, cy: number, size: number, color: string) {
  ctx.save()
  ctx.translate(cx, cy)
  ctx.fillStyle = color
  ctx.beginPath()
  const s = size * 0.5
  ctx.moveTo(0, s * 0.35)
  ctx.bezierCurveTo(-s, -s * 0.35, -s * 1.1, s * 0.65, 0, s * 1.1)
  ctx.bezierCurveTo(s * 1.1, s * 0.65, s, -s * 0.35, 0, s * 0.35)
  ctx.fill()
  ctx.restore()
}

function drawRibbonBow(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  scale: number,
  color: string,
  rot = 0,
) {
  ctx.save()
  ctx.translate(cx, cy)
  ctx.rotate(rot)
  ctx.scale(scale, scale)
  ctx.fillStyle = color
  ctx.strokeStyle = '#ffffff'
  ctx.lineWidth = 1.5

  // Left & Right loops
  ctx.beginPath()
  ctx.ellipse(-12, -2, 11, 7, -0.35, 0, Math.PI * 2)
  ctx.ellipse(12, -2, 11, 7, 0.35, 0, Math.PI * 2)
  ctx.fill()
  ctx.stroke()

  // Tails
  ctx.beginPath()
  ctx.moveTo(-2, 2)
  ctx.lineTo(-12, 18)
  ctx.lineTo(-5, 16)
  ctx.lineTo(0, 4)
  ctx.lineTo(5, 16)
  ctx.lineTo(12, 18)
  ctx.lineTo(2, 2)
  ctx.closePath()
  ctx.fill()

  // Center knot
  ctx.beginPath()
  ctx.arc(0, 0, 4.5, 0, Math.PI * 2)
  ctx.fill()
  ctx.stroke()
  ctx.restore()
}

function drawDaisy(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number) {
  ctx.save()
  ctx.translate(cx, cy)
  ctx.fillStyle = '#ffffff'
  for (let i = 0; i < 8; i++) {
    ctx.save()
    ctx.rotate((i * Math.PI) / 4)
    ctx.beginPath()
    ctx.ellipse(0, -r * 0.62, r * 0.28, r * 0.48, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()
  }
  ctx.fillStyle = '#facc15'
  ctx.beginPath()
  ctx.arc(0, 0, r * 0.32, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
}

function drawCloud(ctx: CanvasRenderingContext2D, cx: number, cy: number, scale: number, alpha = 0.92) {
  ctx.save()
  ctx.translate(cx, cy)
  ctx.scale(scale, scale)
  ctx.fillStyle = `rgba(255,255,255,${alpha})`
  ctx.beginPath()
  ctx.arc(-16, 4, 12, 0, Math.PI * 2)
  ctx.arc(-2, -4, 16, 0, Math.PI * 2)
  ctx.arc(14, 2, 13, 0, Math.PI * 2)
  ctx.arc(0, 8, 12, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
}

function drawCrescentMoon(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, color: string) {
  ctx.save()
  ctx.translate(cx, cy)
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.arc(0, 0, r, 0, Math.PI * 2)
  ctx.fill()
  ctx.globalCompositeOperation = 'destination-out'
  ctx.beginPath()
  ctx.arc(r * 0.42, -r * 0.18, r * 0.84, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
}

export function drawFrameBackground(
  ctx: CanvasRenderingContext2D,
  theme: FrameTheme,
  width: number,
  height: number,
) {
  ctx.save()

  if (theme.bgSecondary) {
    const grad = ctx.createLinearGradient(0, 0, width * 0.4, height)
    grad.addColorStop(0, theme.bg)
    grad.addColorStop(1, theme.bgSecondary)
    ctx.fillStyle = grad
    ctx.fillRect(0, 0, width, height)
  } else {
    ctx.fillStyle = theme.bg
    ctx.fillRect(0, 0, width, height)
  }

  if (theme.pattern === 'minimal-white') {
    ctx.strokeStyle = 'rgba(23,21,20,0.09)'
    ctx.lineWidth = 2
    ctx.strokeRect(14, 14, width - 28, height - 28)
  } else if (theme.pattern === 'velvet-crimson') {
    ctx.strokeStyle = 'rgba(227, 184, 115, 0.7)'
    ctx.lineWidth = 3
    ctx.strokeRect(14, 14, width - 28, height - 28)
    ctx.lineWidth = 1.2
    ctx.strokeRect(21, 21, width - 42, height - 42)
  } else if (theme.pattern === 'coquette-ribbon') {
    // Soft gingham background squares
    ctx.fillStyle = 'rgba(255, 165, 200, 0.22)'
    const sq = 28
    for (let y = 0; y < height; y += sq * 2) {
      ctx.fillRect(0, y, width, sq)
    }
    for (let x = 0; x < width; x += sq * 2) {
      ctx.fillRect(x, 0, sq, height)
    }
    // Inner scalloped/dashed cream mat
    ctx.fillStyle = 'rgba(255, 246, 250, 0.86)'
    ctx.beginPath()
    ctx.roundRect(18, 18, width - 36, height - 36, 18)
    ctx.fill()
    ctx.setLineDash([7, 5])
    ctx.strokeStyle = theme.accent
    ctx.lineWidth = 2
    ctx.strokeRect(23, 23, width - 46, height - 46)
    ctx.setLineDash([])
  } else if (theme.pattern === 'y2k-chrome') {
    // Subtle metallic diagonal sheen + retro grid
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)'
    ctx.lineWidth = 1
    for (let x = 0; x < width; x += 32) {
      ctx.beginPath()
      ctx.moveTo(x, 0)
      ctx.lineTo(x, height)
      ctx.stroke()
    }
    for (let y = 0; y < height; y += 32) {
      ctx.beginPath()
      ctx.moveTo(0, y)
      ctx.lineTo(width, y)
      ctx.stroke()
    }
    ctx.strokeStyle = theme.accent
    ctx.lineWidth = 3
    ctx.strokeRect(14, 14, width - 28, height - 28)
  } else if (theme.pattern === 'denim-stitch') {
    // Diagonal denim twill lines
    ctx.strokeStyle = 'rgba(255,255,255,0.06)'
    ctx.lineWidth = 2
    for (let i = -height; i < width + height; i += 14) {
      ctx.beginPath()
      ctx.moveTo(i, 0)
      ctx.lineTo(i + height * 0.6, height)
      ctx.stroke()
    }
    // Golden denim double stitch
    ctx.setLineDash([10, 6])
    ctx.strokeStyle = theme.accent
    ctx.lineWidth = 2.5
    ctx.strokeRect(14, 14, width - 28, height - 28)
    ctx.strokeRect(20, 20, width - 40, height - 40)
    ctx.setLineDash([])
  } else if (theme.pattern === 'matcha-daisy') {
    ctx.strokeStyle = 'rgba(37, 59, 23, 0.2)'
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.roundRect(16, 16, width - 32, height - 32, 18)
    ctx.stroke()
  } else if (theme.pattern === 'checker-pop') {
    const size = 22
    ctx.fillStyle = theme.bgSecondary || '#221c18'
    for (let y = 0; y < height; y += size) {
      for (let x = 0; x < width; x += size) {
        if (((x / size + y / size) & 1) === 0) {
          ctx.fillRect(x, y, size, size)
        }
      }
    }
    ctx.fillStyle = theme.bg
    ctx.fillRect(22, 22, width - 44, height - 44)
    ctx.strokeStyle = theme.accent
    ctx.lineWidth = 3
    ctx.strokeRect(22, 22, width - 44, height - 44)
  } else if (theme.pattern === 'newspaper-zine') {
    ctx.strokeStyle = '#1d1a16'
    ctx.lineWidth = 3.5
    ctx.strokeRect(14, 14, width - 28, height - 28)
    ctx.lineWidth = 1.2
    ctx.strokeRect(20, 20, width - 40, height - 40)

    // Editorial header line
    ctx.fillStyle = '#1d1a16'
    ctx.font = '800 12px "Be Vietnam Pro", sans-serif'
    ctx.textAlign = 'left'
    ctx.fillText('SNAPORA JOURNAL', 30, 34)
    ctx.textAlign = 'right'
    ctx.fillText('ISSUE NO. 24', width - 30, 34)
  } else if (theme.pattern === 'sunset-aura') {
    const g1 = ctx.createRadialGradient(width * 0.15, height * 0.2, 10, width * 0.15, height * 0.2, 220)
    g1.addColorStop(0, 'rgba(255, 232, 182, 0.55)')
    g1.addColorStop(1, 'rgba(255, 232, 182, 0)')
    ctx.fillStyle = g1
    ctx.fillRect(0, 0, width, height)

    const g2 = ctx.createRadialGradient(width * 0.85, height * 0.8, 10, width * 0.85, height * 0.8, 240)
    g2.addColorStop(0, 'rgba(255, 80, 140, 0.5)')
    g2.addColorStop(1, 'rgba(255, 80, 140, 0)')
    ctx.fillStyle = g2
    ctx.fillRect(0, 0, width, height)
  } else if (theme.pattern === 'midnight-star') {
    // Subtle constellation lines in corners
    ctx.strokeStyle = 'rgba(253, 224, 71, 0.28)'
    ctx.lineWidth = 1.2
    ctx.beginPath()
    ctx.moveTo(22, 24)
    ctx.lineTo(54, 18)
    ctx.lineTo(74, 34)
    ctx.moveTo(width - 24, height - 32)
    ctx.lineTo(width - 62, height - 22)
    ctx.stroke()
  }

  ctx.restore()
}

export function drawFrameForeground(
  ctx: CanvasRenderingContext2D,
  theme: FrameTheme,
  width: number,
  height: number,
  layout?: Layout,
) {
  ctx.save()

  if (theme.pattern === 'kodak-film') {
    // Perforated film sprocket holes along left & right edges
    ctx.fillStyle = theme.accent
    ctx.globalAlpha = 0.9
    const holeW = 14
    const holeH = 20
    for (let y = 26; y < height - 28; y += 40) {
      ctx.beginPath()
      ctx.roundRect(11, y, holeW, holeH, 3)
      ctx.roundRect(width - 11 - holeW, y, holeW, holeH, 3)
      ctx.fill()
    }
    ctx.globalAlpha = 1
    // Authentic amber film frame numbers next to each cell
    if (layout) {
      ctx.fillStyle = theme.fg
      ctx.font = '700 11px monospace'
      ctx.textAlign = 'center'
      layout.cells.forEach((c, idx) => {
        ctx.fillText(`0${idx + 1}A`, c.x + c.w / 2, c.y - 5)
      })
    }
  } else if (theme.pattern === 'velvet-crimson') {
    drawFourPointStar(ctx, 22, 22, 8, theme.accent)
    drawFourPointStar(ctx, width - 22, 22, 8, theme.accent)
    drawFourPointStar(ctx, 22, height - 22, 8, theme.accent)
    drawFourPointStar(ctx, width - 22, height - 22, 8, theme.accent)
  } else if (theme.pattern === 'coquette-ribbon') {
    drawRibbonBow(ctx, 32, 26, 0.95, theme.accent, -0.2)
    drawRibbonBow(ctx, width - 32, 26, 0.95, theme.accent, 0.2)
    drawRibbonBow(ctx, 44, height - 34, 0.85, theme.accent, 0.15)
    drawRibbonBow(ctx, width - 44, height - 34, 0.85, theme.accent, -0.15)
    drawHeart(ctx, 22, height * 0.42, 12, '#ff85b3')
    drawHeart(ctx, width - 22, height * 0.56, 12, '#ff85b3')
    drawFourPointStar(ctx, width / 2, 22, 8, theme.accent)
  } else if (theme.pattern === 'y2k-chrome') {
    drawFourPointStar(ctx, 28, 28, 13, '#ffffff')
    drawFourPointStar(ctx, 28, 28, 8, theme.accent)
    drawFourPointStar(ctx, width - 30, 32, 11, '#ffffff')
    drawFourPointStar(ctx, width - 28, height - 34, 14, theme.accent)
    drawFourPointStar(ctx, 30, height - 34, 10, '#172554')
  } else if (theme.pattern === 'denim-stitch') {
    drawFourPointStar(ctx, 28, 28, 10, theme.accent)
    drawFourPointStar(ctx, width - 28, 28, 10, theme.accent)
    drawFourPointStar(ctx, 34, height - 36, 11, theme.accent)
    drawFourPointStar(ctx, width - 34, height - 36, 11, theme.accent)
  } else if (theme.pattern === 'matcha-daisy') {
    drawDaisy(ctx, 28, 28, 14)
    drawDaisy(ctx, width - 28, 34, 12)
    drawDaisy(ctx, 26, height * 0.52, 10)
    drawDaisy(ctx, width - 26, height * 0.62, 11)
    drawDaisy(ctx, 42, height - 38, 13)
    drawDaisy(ctx, width - 42, height - 38, 13)
  } else if (theme.pattern === 'sky-dream') {
    drawCloud(ctx, 38, 22, 0.9)
    drawCloud(ctx, width - 38, 30, 0.82)
    drawCloud(ctx, 34, height * 0.52, 0.72, 0.85)
    drawCloud(ctx, width - 34, height * 0.66, 0.8, 0.85)
    drawFourPointStar(ctx, width / 2, 20, 8, '#ffffff')
    drawFourPointStar(ctx, 42, height - 36, 9, '#ffffff')
    drawFourPointStar(ctx, width - 42, height - 36, 9, '#ffffff')
  } else if (theme.pattern === 'checker-pop') {
    drawFourPointStar(ctx, 32, height - 36, 11, theme.accent)
    drawFourPointStar(ctx, width - 32, height - 36, 11, theme.accent)
  } else if (theme.pattern === 'sunset-aura') {
    drawFourPointStar(ctx, 28, 28, 11, theme.accent)
    drawFourPointStar(ctx, width - 28, 34, 9, '#ffffff')
    drawFourPointStar(ctx, 34, height - 38, 12, '#ffffff')
    drawFourPointStar(ctx, width - 34, height - 38, 10, theme.accent)
  } else if (theme.pattern === 'midnight-star') {
    drawCrescentMoon(ctx, width - 36, 30, 12, theme.accent)
    drawFourPointStar(ctx, 26, 26, 10, theme.accent)
    drawFourPointStar(ctx, 22, height * 0.45, 7, '#ffffff')
    drawFourPointStar(ctx, width - 22, height * 0.58, 8, theme.accent)
    drawFourPointStar(ctx, 38, height - 38, 10, theme.accent)
    drawFourPointStar(ctx, width - 38, height - 38, 8, '#ffffff')
  }

  // Crisp subtle inner edge stroke around photo cells for magazine-grade polish
  if (layout) {
    ctx.strokeStyle =
      theme.pattern === 'kodak-film' || theme.pattern === 'midnight-star'
        ? 'rgba(255,255,255,0.18)'
        : 'rgba(23,21,20,0.12)'
    ctx.lineWidth = 1.5
    for (const c of layout.cells) {
      ctx.beginPath()
      ctx.roundRect(c.x, c.y, c.w, c.h, theme.cellRadius)
      ctx.stroke()
    }
  }

  ctx.restore()
}
