import assert from 'node:assert/strict'
import test from 'node:test'
import { unzipSync } from 'fflate'
import { normalizeCountdown } from '../src/lib/countdown.mjs'
import { createPhotoArchive } from '../src/lib/photoArchive.ts'

test('countdown keeps supported values and defaults to 3 for invalid or missing settings', () => {
  for (const seconds of [0, 3, 5, 10]) {
    assert.equal(normalizeCountdown(seconds), seconds)
    assert.equal(normalizeCountdown(String(seconds)), seconds)
  }
  for (const invalid of [undefined, null, '', '  ', false, -1, 8, 300, Number.NaN]) {
    assert.equal(normalizeCountdown(invalid), 3)
  }
})

test('one ZIP preserves the strip and all cell files in order for 2, 4, and 9 cells', async () => {
  for (const cells of [2, 4, 9]) {
    const files = Array.from({ length: cells + 1 }, (_, i) =>
      new File([Uint8Array.of(137, 80, 78, 71, i)], i ? `cham-anh-${i}.png` : 'cham.png', { type: 'image/png' }),
    )
    const archive = await createPhotoArchive(files)
    const unpacked = unzipSync(new Uint8Array(await archive.arrayBuffer()))
    assert.equal(archive.type, 'application/zip')
    assert.deepEqual(Object.keys(unpacked), files.map((file) => file.name))
    for (const file of files) {
      assert.deepEqual(unpacked[file.name], new Uint8Array(await file.arrayBuffer()))
    }
  }
})
