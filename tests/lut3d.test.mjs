import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import test from 'node:test'
import { applyCubeLutToImageData, parseCubeLut, parseHaldClutPixels } from '../src/lib/lut3d.ts'

test('parseHaldClutPixels parses a 2x2x2 HaldCLUT pixel buffer and interpolates accurately', () => {
  // 2x2x2 HaldCLUT -> 8 pixels -> 2x2? No, 8 pixels is not square; use 4x4x4 = 64 pixels = 8x8 HaldCLUT!
  const size = 4
  const side = 8
  const rgba = new Uint8ClampedArray(side * side * 4)
  // Build a HaldCLUT that inverts colors: out = 1 - in
  let p = 0
  for (let b = 0; b < size; b++) {
    for (let g = 0; g < size; g++) {
      for (let r = 0; r < size; r++) {
        rgba[p * 4] = Math.round((1 - r / (size - 1)) * 255)
        rgba[p * 4 + 1] = Math.round((1 - g / (size - 1)) * 255)
        rgba[p * 4 + 2] = Math.round((1 - b / (size - 1)) * 255)
        rgba[p * 4 + 3] = 255
        p++
      }
    }
  }

  const lut = parseHaldClutPixels(rgba, side, side)
  assert.equal(lut.kind, '3d')
  assert.equal(lut.size, 4)

  const sample = new Uint8ClampedArray([255, 0, 85, 255])
  applyCubeLutToImageData({ data: sample }, lut)
  assert.deepEqual([...sample], [0, 255, 170, 255])
})

test('parseCubeLut still parses a 2x2x2 3D LUT accurately', () => {
  const cubeText = [
    'TITLE "Swap RB"',
    'LUT_3D_SIZE 2',
    '0.0 0.0 0.0',
    '0.0 0.0 1.0',
    '0.0 1.0 0.0',
    '0.0 1.0 1.0',
    '1.0 0.0 0.0',
    '1.0 0.0 1.0',
    '1.0 1.0 0.0',
    '1.0 1.0 1.0',
  ].join('\n')

  const lut = parseCubeLut(cubeText)
  const data = new Uint8ClampedArray([255, 0, 0, 255])
  applyCubeLutToImageData({ data }, lut)
  assert.deepEqual([...data], [0, 0, 255, 255])
})

test('bundled G\'MIC Color Presets PNG files exist and have 512x512 PNG headers', async () => {
  const files = [
    'gmic-kodak-portra-400.png',
    'gmic-fuji-classic-chrome.png',
    'gmic-fuji-provia.png',
    'gmic-fuji-velvia.png',
    'gmic-polaroid-px70.png',
    'gmic-fuji-fp100c.png',
    'gmic-soft-warming.png',
    'gmic-crisp-warm.png',
    'gmic-teal-orange.png',
    'gmic-sweet-gelato.png',
    'gmic-faded-look.png',
    'gmic-memories.png',
  ]

  for (const file of files) {
    const buf = await readFile(path.resolve('public', 'luts', file))
    // PNG signature + IHDR width/height at bytes 16..24
    assert.equal(buf.subarray(0, 8).toString('hex'), '89504e470d0a1a0a')
    assert.equal(buf.readUInt32BE(16), 512)
    assert.equal(buf.readUInt32BE(20), 512)
  }
})
