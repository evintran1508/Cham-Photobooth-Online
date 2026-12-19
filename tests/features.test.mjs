import assert from 'node:assert/strict'
import test from 'node:test'
import { detectMediaMime } from '../server/storage.mjs'
import { FILTERS, getFilterPreviewCss } from '../src/lib/filters.ts'

test('getFilterPreviewCss returns valid preview CSS and disables at zero intensity', () => {
  for (const f of FILTERS) {
    assert.equal(getFilterPreviewCss(f, 0), 'none')
    const css = getFilterPreviewCss(f, 1)
    assert.equal(typeof css, 'string')
    if (f.id !== 'none') assert.notEqual(css, 'none')
  }
  const half = getFilterPreviewCss(FILTERS.find((f) => f.id === 'bw'), 0.5)
  assert.match(half, /grayscale\(0\.5\)/)
})

test('detectMediaMime detects MP4 and WebM headers and rejects spoofed bytes', () => {
  const mp4 = Buffer.from([
    0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70, 0x6d, 0x70, 0x34, 0x32,
  ])
  const webm = Buffer.from([
    0x1a, 0x45, 0xdf, 0xa3, 0x9f, 0x42, 0x86, 0x81, 0x01, 0x42, 0xf7, 0x81,
  ])
  const text = Buffer.from('definitely-not-a-video-file-1234', 'utf8')

  assert.equal(detectMediaMime(mp4), 'video/mp4')
  assert.equal(detectMediaMime(webm), 'video/webm')
  assert.equal(detectMediaMime(text), null)
})
