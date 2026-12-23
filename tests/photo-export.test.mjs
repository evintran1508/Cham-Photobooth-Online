import assert from 'node:assert/strict'
import test from 'node:test'
import { normalizeCountdown } from '../src/lib/countdown.mjs'
import { triggerBlobDownload } from '../src/lib/photoDownload.ts'
import {
  applyAmbientBlurToImageData,
  getSocialExportFilenameBase,
  SOCIAL_BACKDROP_OPTIONS,
  SOCIAL_FORMAT_OPTIONS,
} from '../src/lib/socialExport.ts'
import { stripCaptionText } from '../src/lib/stripCaption.ts'

test('legacy and empty captions use Chạm Photobooth and custom text is kept', () => {
  for (const caption of [undefined, '', '   ', 'CHẠM · MEMORIES', 'SNAPORA · MEMORIES', 'CHẠM PHOTOBOOTH']) {
    assert.equal(stripCaptionText(caption), 'Chạm Photobooth')
  }
  assert.equal(stripCaptionText('Chạm ngày nắng'), 'Chạm ngày nắng')
})

test('countdown keeps supported values and defaults to 3 for invalid or missing settings', () => {
  for (const seconds of [0, 3, 5, 10]) {
    assert.equal(normalizeCountdown(seconds), seconds)
    assert.equal(normalizeCountdown(String(seconds)), seconds)
  }
  for (const invalid of [undefined, null, '', '  ', false, -1, 8, 300, Number.NaN]) {
    assert.equal(normalizeCountdown(invalid), 3)
  }
})

test('each download clicks one link with only the requested image blob and filename', (t) => {
  const downloads = []
  const createURL = t.mock.method(URL, 'createObjectURL', () => `blob:photo-${downloads.length}`)
  const revokeURL = t.mock.method(URL, 'revokeObjectURL', () => {})
  const cleanup = []
  let attachedLink
  globalThis.document = {
    createElement(tag) {
      assert.equal(tag, 'a')
      return {
        click() {
          assert.equal(attachedLink, this)
          downloads.push({ name: this.download, url: this.href })
        },
        remove() { attachedLink = undefined },
      }
    },
    body: { appendChild(link) { attachedLink = link } },
  }
  globalThis.window = { setTimeout(callback) { cleanup.push(callback) } }
  t.after(() => {
    delete globalThis.document
    delete globalThis.window
  })

  const strip = new Blob(['photobooth'], { type: 'image/png' })
  const secondCell = new Blob(['second cell'], { type: 'image/png' })
  triggerBlobDownload(strip, 'cham.png')
  assert.equal(downloads.length, 1)
  triggerBlobDownload(secondCell, 'cham-anh-2.png')

  assert.deepEqual(downloads, [
    { name: 'cham.png', url: 'blob:photo-0' },
    { name: 'cham-anh-2.png', url: 'blob:photo-1' },
  ])
  assert.deepEqual(createURL.mock.calls.map(({ arguments: args }) => args), [[strip], [secondCell]])
  assert.equal(attachedLink, undefined)
  assert.equal(revokeURL.mock.callCount(), 0)
  cleanup.forEach((callback) => callback())
  assert.deepEqual(revokeURL.mock.calls.map(({ arguments: args }) => args), [['blob:photo-0'], ['blob:photo-1']])
})

test('social export format/backdrop options and filename helper match reveal and detail views', () => {
  assert.deepEqual(
    SOCIAL_FORMAT_OPTIONS.map((o) => ({ id: o.id, label: o.label })),
    [
      { id: 'original', label: 'Dải gốc' },
      { id: 'story', label: 'Story 9:16' },
      { id: 'post', label: 'Bài đăng 4:5' },
    ],
  )
  assert.deepEqual(
    SOCIAL_BACKDROP_OPTIONS.map((o) => ({ id: o.id, label: o.label })),
    [
      { id: 'ambient', label: 'Mờ từ ảnh' },
      { id: 'cocoa', label: 'Nền cacao' },
      { id: 'cream', label: 'Giấy kem' },
    ],
  )
  assert.equal(getSocialExportFilenameBase('cham-123', 'original'), 'cham-123')
  assert.equal(getSocialExportFilenameBase('cham-123', 'story'), 'cham-123-story')
  assert.equal(getSocialExportFilenameBase('cham-123', 'post'), 'cham-123-post')
})

test('applyAmbientBlurToImageData blurs sharp edges smoothly and scales brightness', () => {
  const width = 24
  const height = 16
  const data = new Uint8ClampedArray(width * height * 4)

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4
      if (x < width / 2) {
        data[idx] = 240
        data[idx + 1] = 120
        data[idx + 2] = 40
      } else {
        data[idx] = 20
        data[idx + 1] = 30
        data[idx + 2] = 50
      }
      data[idx + 3] = 255
    }
  }

  applyAmbientBlurToImageData(data, width, height, 3, 3, 1.25, 0.78)

  const row = 8 * width
  const redAt = (x) => data[(row + x) * 4]
  const samples = [10, 11, 12, 13].map(redAt)

  assert.ok(samples[0] > samples[1], `expected smooth drop across seam: ${samples}`)
  assert.ok(samples[1] > samples[2], `expected smooth drop across seam: ${samples}`)
  assert.ok(samples[2] > samples[3], `expected smooth drop across seam: ${samples}`)
  assert.ok(redAt(0) < 240, `expected brightness scaling on far left, got ${redAt(0)}`)

  for (let i = 0; i < data.length; i += 4) {
    assert.equal(data[i + 3], 255)
    assert.ok(data[i] >= 0 && data[i] <= 255)
    assert.ok(data[i + 1] >= 0 && data[i + 1] <= 255)
    assert.ok(data[i + 2] >= 0 && data[i + 2] <= 255)
  }
})
