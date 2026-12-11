export interface ParsedCubeLut {
  kind: '3d' | '1d'
  title?: string
  size: number
  domainMin: [number, number, number]
  domainMax: [number, number, number]
  data: Float32Array
}

const lutCache = new Map<string, ParsedCubeLut>()
const inflightLoads = new Map<string, Promise<ParsedCubeLut>>()

function clamp01(value: number): number {
  if (value <= 0) return 0
  if (value >= 1) return 1
  return value
}

function parseTriplet(parts: string[]): [number, number, number] | null {
  if (parts.length < 3) return null
  const r = Number(parts[0])
  const g = Number(parts[1])
  const b = Number(parts[2])
  if (!Number.isFinite(r) || !Number.isFinite(g) || !Number.isFinite(b)) return null
  return [r, g, b]
}

/**
 * Parses a HaldCLUT RGBA pixel buffer (e.g. 512x512 Level 8 = 64x64x64 3D LUT)
 * where Red varies fastest, then Green, then Blue across row-major pixels.
 */
export function parseHaldClutPixels(
  rgba: Uint8ClampedArray | Uint8Array,
  width: number,
  height: number,
): ParsedCubeLut {
  const totalPixels = width * height
  const size = Math.round(Math.cbrt(totalPixels))
  if (
    width !== height ||
    size < 2 ||
    size * size * size !== totalPixels ||
    rgba.length < totalPixels * 4
  ) {
    throw new Error(`Invalid HaldCLUT dimensions: ${width}x${height}`)
  }

  const data = new Float32Array(totalPixels * 3)
  for (let i = 0, j = 0; i < totalPixels; i++, j += 4) {
    const k = i * 3
    data[k] = rgba[j] / 255
    data[k + 1] = rgba[j + 1] / 255
    data[k + 2] = rgba[j + 2] / 255
  }

  return {
    kind: '3d',
    size,
    domainMin: [0, 0, 0],
    domainMax: [1, 1, 1],
    data,
  }
}

/**
 * Parses an Adobe/Iridas .cube LUT file (3D or 1D) into a typed array.
 * Standard 3D .cube entries vary Red fastest, then Green, then Blue.
 */
export function parseCubeLut(text: string): ParsedCubeLut {
  let kind: '3d' | '1d' | null = null
  let size = 0
  let title: string | undefined
  let domainMin: [number, number, number] = [0, 0, 0]
  let domainMax: [number, number, number] = [1, 1, 1]

  const values: number[] = []
  const lines = text.split(/\r?\n/)

  for (const rawLine of lines) {
    const hashIdx = rawLine.indexOf('#')
    const cleaned = (hashIdx >= 0 ? rawLine.slice(0, hashIdx) : rawLine).trim()
    if (!cleaned) continue

    const parts = cleaned.split(/\s+/)
    const keyword = parts[0]?.toUpperCase()

    if (keyword === 'TITLE') {
      const m = cleaned.match(/^TITLE\s+"([^"]*)"/i)
      title = m ? m[1] : parts.slice(1).join(' ').replace(/^"|"$/g, '')
      continue
    }

    if (keyword === 'LUT_3D_SIZE') {
      const n = Number(parts[1])
      if (!Number.isInteger(n) || n < 2 || n > 256) {
        throw new Error(`Invalid LUT_3D_SIZE: ${parts[1] ?? ''}`)
      }
      kind = '3d'
      size = n
      continue
    }

    if (keyword === 'LUT_1D_SIZE') {
      const n = Number(parts[1])
      if (!Number.isInteger(n) || n < 2 || n > 65536) {
        throw new Error(`Invalid LUT_1D_SIZE: ${parts[1] ?? ''}`)
      }
      kind = '1d'
      size = n
      continue
    }

    if (keyword === 'DOMAIN_MIN') {
      const t = parseTriplet(parts.slice(1))
      if (!t) throw new Error('Invalid DOMAIN_MIN in .cube file')
      domainMin = t
      continue
    }

    if (keyword === 'DOMAIN_MAX') {
      const t = parseTriplet(parts.slice(1))
      if (!t) throw new Error('Invalid DOMAIN_MAX in .cube file')
      domainMax = t
      continue
    }

    if (keyword === 'LUT_1D_INPUT_RANGE' || keyword === 'LUT_3D_INPUT_RANGE') {
      continue
    }

    const rgb = parseTriplet(parts)
    if (rgb && parts.length === 3) {
      values.push(rgb[0], rgb[1], rgb[2])
    }
  }

  if (!kind || size < 2) {
    throw new Error('Missing LUT_3D_SIZE or LUT_1D_SIZE header in .cube file')
  }

  const expectedCount = kind === '3d' ? size * size * size : size
  const actualCount = values.length / 3
  if (actualCount !== expectedCount) {
    throw new Error(
      `Expected ${expectedCount} RGB entries for ${size}-point ${kind.toUpperCase()} LUT, got ${actualCount}`,
    )
  }

  return {
    kind,
    title,
    size,
    domainMin,
    domainMax,
    data: new Float32Array(values),
  }
}

function apply1dLut(d: Uint8ClampedArray, lut: ParsedCubeLut, intensity: number): void {
  const { size, data, domainMin, domainMax } = lut
  const maxIdx = size - 1
  const spanR = domainMax[0] - domainMin[0] || 1
  const spanG = domainMax[1] - domainMin[1] || 1
  const spanB = domainMax[2] - domainMin[2] || 1
  const invStrength = 1 - intensity

  for (let i = 0; i < d.length; i += 4) {
    const rIn = d[i] / 255
    const gIn = d[i + 1] / 255
    const bIn = d[i + 2] / 255

    const rx = clamp01((rIn - domainMin[0]) / spanR) * maxIdx
    const gx = clamp01((gIn - domainMin[1]) / spanG) * maxIdx
    const bx = clamp01((bIn - domainMin[2]) / spanB) * maxIdx

    const r0 = Math.floor(rx)
    const g0 = Math.floor(gx)
    const b0 = Math.floor(bx)
    const r1 = r0 < maxIdx ? r0 + 1 : maxIdx
    const g1 = g0 < maxIdx ? g0 + 1 : maxIdx
    const b1 = b0 < maxIdx ? b0 + 1 : maxIdx

    const fr = rx - r0
    const fg = gx - g0
    const fb = bx - b0

    const rOut = data[r0 * 3] * (1 - fr) + data[r1 * 3] * fr
    const gOut = data[g0 * 3 + 1] * (1 - fg) + data[g1 * 3 + 1] * fg
    const bOut = data[b0 * 3 + 2] * (1 - fb) + data[b1 * 3 + 2] * fb

    d[i] = Math.round(clamp01(rIn * invStrength + clamp01(rOut) * intensity) * 255)
    d[i + 1] = Math.round(clamp01(gIn * invStrength + clamp01(gOut) * intensity) * 255)
    d[i + 2] = Math.round(clamp01(bIn * invStrength + clamp01(bOut) * intensity) * 255)
  }
}

function apply3dLut(d: Uint8ClampedArray, lut: ParsedCubeLut, intensity: number): void {
  const { size, data, domainMin, domainMax } = lut
  const maxIdx = size - 1
  const strideG = size
  const strideB = size * size
  const spanR = domainMax[0] - domainMin[0] || 1
  const spanG = domainMax[1] - domainMin[1] || 1
  const spanB = domainMax[2] - domainMin[2] || 1
  const invStrength = 1 - intensity

  for (let i = 0; i < d.length; i += 4) {
    const rIn = d[i] / 255
    const gIn = d[i + 1] / 255
    const bIn = d[i + 2] / 255

    const rx = clamp01((rIn - domainMin[0]) / spanR) * maxIdx
    const gx = clamp01((gIn - domainMin[1]) / spanG) * maxIdx
    const bx = clamp01((bIn - domainMin[2]) / spanB) * maxIdx

    const r0 = Math.floor(rx)
    const g0 = Math.floor(gx)
    const b0 = Math.floor(bx)
    const r1 = r0 < maxIdx ? r0 + 1 : maxIdx
    const g1 = g0 < maxIdx ? g0 + 1 : maxIdx
    const b1 = b0 < maxIdx ? b0 + 1 : maxIdx

    const fr = rx - r0
    const fg = gx - g0
    const fb = bx - b0
    const ifr = 1 - fr
    const ifg = 1 - fg
    const ifb = 1 - fb

    const b0Off = b0 * strideB
    const b1Off = b1 * strideB
    const g0Off = g0 * strideG
    const g1Off = g1 * strideG

    const i000 = (b0Off + g0Off + r0) * 3
    const i100 = (b0Off + g0Off + r1) * 3
    const i010 = (b0Off + g1Off + r0) * 3
    const i110 = (b0Off + g1Off + r1) * 3
    const i001 = (b1Off + g0Off + r0) * 3
    const i101 = (b1Off + g0Off + r1) * 3
    const i011 = (b1Off + g1Off + r0) * 3
    const i111 = (b1Off + g1Off + r1) * 3

    const c00R = data[i000] * ifr + data[i100] * fr
    const c10R = data[i010] * ifr + data[i110] * fr
    const c01R = data[i001] * ifr + data[i101] * fr
    const c11R = data[i011] * ifr + data[i111] * fr
    const rOut = (c00R * ifg + c10R * fg) * ifb + (c01R * ifg + c11R * fg) * fb

    const c00G = data[i000 + 1] * ifr + data[i100 + 1] * fr
    const c10G = data[i010 + 1] * ifr + data[i110 + 1] * fr
    const c01G = data[i001 + 1] * ifr + data[i101 + 1] * fr
    const c11G = data[i011 + 1] * ifr + data[i111 + 1] * fr
    const gOut = (c00G * ifg + c10G * fg) * ifb + (c01G * ifg + c11G * fg) * fb

    const c00B = data[i000 + 2] * ifr + data[i100 + 2] * fr
    const c10B = data[i010 + 2] * ifr + data[i110 + 2] * fr
    const c01B = data[i001 + 2] * ifr + data[i101 + 2] * fr
    const c11B = data[i011 + 2] * ifr + data[i111 + 2] * fr
    const bOut = (c00B * ifg + c10B * fg) * ifb + (c01B * ifg + c11B * fg) * fb

    d[i] = Math.round(clamp01(rIn * invStrength + clamp01(rOut) * intensity) * 255)
    d[i + 1] = Math.round(clamp01(gIn * invStrength + clamp01(gOut) * intensity) * 255)
    d[i + 2] = Math.round(clamp01(bIn * invStrength + clamp01(bOut) * intensity) * 255)
  }
}

export function applyCubeLutToImageData(
  imageData: { data: Uint8ClampedArray },
  lut: ParsedCubeLut,
  intensity = 1,
): void {
  const clampedStrength = clamp01(intensity)
  if (clampedStrength <= 0) return

  if (lut.kind === '1d') {
    apply1dLut(imageData.data, lut, clampedStrength)
  } else {
    apply3dLut(imageData.data, lut, clampedStrength)
  }
}

export function getCachedCubeLut(key: string): ParsedCubeLut | undefined {
  return lutCache.get(key)
}

function loadHaldClutImage(url: string): Promise<ParsedCubeLut> {
  return new Promise((resolve, reject) => {
    const img = new window.Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => {
      try {
        const w = img.naturalWidth
        const h = img.naturalHeight
        const canvas = document.createElement('canvas')
        canvas.width = w
        canvas.height = h
        const ctx = canvas.getContext('2d')
        if (!ctx) throw new Error('Canvas 2D context unavailable')
        ctx.drawImage(img, 0, 0, w, h)
        const imgData = ctx.getImageData(0, 0, w, h)
        resolve(parseHaldClutPixels(imgData.data, w, h))
      } catch (err) {
        reject(err)
      }
    }
    img.onerror = () => reject(new Error(`Failed to load HaldCLUT image: ${url}`))
    img.src = url
  })
}

export async function loadLutFromUrl(url: string): Promise<ParsedCubeLut> {
  const cached = lutCache.get(url)
  if (cached) return cached

  const existing = inflightLoads.get(url)
  if (existing) return existing

  const promise = (/\.png(\?|$)/i.test(url)
    ? loadHaldClutImage(url)
    : fetch(url).then(async (res) => {
        if (!res.ok) throw new Error(`Failed to fetch LUT: ${url} (${res.status})`)
        return parseCubeLut(await res.text())
      })
  )
    .then((parsed) => {
      lutCache.set(url, parsed)
      return parsed
    })
    .finally(() => {
      inflightLoads.delete(url)
    })

  inflightLoads.set(url, promise)
  return promise
}
