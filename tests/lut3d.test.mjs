import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import test from 'node:test'
import { applyCubeLutToImageData, parseCubeLut } from '../src/lib/lut3d.ts'

test('parseCubeLut parses a 2x2x2 3D LUT and interpolates RGB values accurately', () => {
  const cubeText = [
    'TITLE "Swap RB & Boost"',
    '# sample comment',
    'LUT_3D_SIZE 2',
    'DOMAIN_MIN 0.0 0.0 0.0',
    'DOMAIN_MAX 1.0 1.0 1.0',
    '0.0 0.0 0.0', // (0,0,0)
    '0.0 0.0 1.0', // (1,0,0) -> swaps R input into B output
    '0.0 1.0 0.0', // (0,1,0)
    '0.0 1.0 1.0', // (1,1,0)
    '1.0 0.0 0.0', // (0,0,1) -> swaps B input into R output
    '1.0 0.0 1.0', // (1,0,1)
    '1.0 1.0 0.0', // (0,1,1)
    '1.0 1.0 1.0', // (1,1,1)
  ].join('\n')

  const lut = parseCubeLut(cubeText)
  assert.equal(lut.kind, '3d')
  assert.equal(lut.title, 'Swap RB & Boost')
  assert.equal(lut.size, 2)

  // Pixel 1: pure red (255, 0, 0) -> pure blue (0, 0, 255)
  // Pixel 2: mid gray-ish (128, 64, 0) -> (0, 64, 128)
  const data = new Uint8ClampedArray([255, 0, 0, 255, 128, 64, 0, 200])
  applyCubeLutToImageData({ data }, lut)

  assert.deepEqual([...data], [0, 0, 255, 255, 0, 64, 128, 200])
})

test('parseCubeLut parses a 1D LUT and applies channel curves', () => {
  const cubeText = [
    'LUT_1D_SIZE 2',
    '0.0 0.0 0.0',
    '0.5 1.0 0.5',
  ].join('\n')

  const lut = parseCubeLut(cubeText)
  assert.equal(lut.kind, '1d')
  assert.equal(lut.size, 2)

  const data = new Uint8ClampedArray([255, 255, 255, 255])
  applyCubeLutToImageData({ data }, lut)
  assert.deepEqual([...data], [128, 255, 128, 255])
})

test('bundled public/luts/*.cube presets parse cleanly as 33x33x33 3D LUTs', async () => {
  const files = [
    'slay-01-amber.cube',
    'slay-02-fade.cube',
    'slay-03-neon.cube',
    'slay-04-film.cube',
    'slay-05-portrait.cube',
  ]

  for (const file of files) {
    const raw = await readFile(path.resolve('public', 'luts', file), 'utf8')
    const lut = parseCubeLut(raw)
    assert.equal(lut.kind, '3d')
    assert.equal(lut.size, 33)
    assert.equal(lut.data.length, 33 * 33 * 33 * 3)
  }
})
