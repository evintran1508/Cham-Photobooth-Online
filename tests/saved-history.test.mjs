import assert from 'node:assert/strict'
import test from 'node:test'
import { countSavedStrips, listSavedStrips } from '../src/lib/savedHistory.ts'

test('savedHistory returns empty results cleanly when IndexedDB is unavailable', async () => {
  const list = await listSavedStrips()
  const count = await countSavedStrips()
  assert.deepEqual(list, [])
  assert.equal(count, 0)
})
