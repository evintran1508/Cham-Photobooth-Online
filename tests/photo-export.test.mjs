import assert from 'node:assert/strict'
import test from 'node:test'
import { normalizeCountdown } from '../src/lib/countdown.mjs'
import { triggerBlobDownload } from '../src/lib/photoDownload.ts'
import {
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
