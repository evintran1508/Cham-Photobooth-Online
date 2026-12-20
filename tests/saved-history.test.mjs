import assert from 'node:assert/strict'
import test from 'node:test'
import {
  computeNextDefaultPhotoTitle,
  countSavedStrips,
  getNextDefaultPhotoTitle,
  listSavedStrips,
} from '../src/lib/savedHistory.ts'

test('savedHistory returns empty results cleanly when IndexedDB is unavailable', async () => {
  const list = await listSavedStrips()
  const count = await countSavedStrips()
  const nextTitle = await getNextDefaultPhotoTitle()
  assert.deepEqual(list, [])
  assert.equal(count, 0)
  assert.equal(nextTitle, 'Chạm Photobooth #1')
})

test('computeNextDefaultPhotoTitle assigns sequential gallery numbers accurately', () => {
  assert.equal(computeNextDefaultPhotoTitle([]), 'Chạm Photobooth #1')
  assert.equal(
    computeNextDefaultPhotoTitle([{ title: 'Chạm Photobooth #1' }]),
    'Chạm Photobooth #2',
  )
  assert.equal(
    computeNextDefaultPhotoTitle([{ title: 'Đà Lạt cuối tuần' }]),
    'Chạm Photobooth #2',
  )
  assert.equal(
    computeNextDefaultPhotoTitle([{ title: 'Chạm Photobooth #3' }]),
    'Chạm Photobooth #4',
  )
  assert.equal(
    computeNextDefaultPhotoTitle([
      { title: 'Chạm Photobooth #1' },
      { caption: 'Chạm Photobooth #5' },
    ]),
    'Chạm Photobooth #6',
  )
})
