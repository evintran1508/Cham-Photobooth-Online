import assert from 'node:assert/strict'
import test from 'node:test'
import {
  assignPhotosToSlots,
  clearSlot,
  resizeSlots,
  swapSlots,
} from '../src/lib/uploadSlots.mjs'

test('resizeSlots preserves uploaded photos and pads missing slots with null', () => {
  assert.deepEqual(resizeSlots(['a', 'b'], 4), ['a', 'b', null, null])
  assert.deepEqual(resizeSlots(['a', 'b', 'c', 'd'], 2), ['a', 'b'])
  assert.deepEqual(resizeSlots([], 3), [null, null, null])
})

test('assignPhotosToSlots fills empty slots first and reports overflow when slots run out', () => {
  const res = assignPhotosToSlots([null, 'existing', null], ['p1', 'p2', 'p3'])
  assert.deepEqual(res.slots, ['p1', 'existing', 'p2'])
  assert.equal(res.placedCount, 2)
  assert.equal(res.overflowCount, 1)
})

test('assignPhotosToSlots replaces sequentially from index 0 when all slots are already full', () => {
  const res = assignPhotosToSlots(['a', 'b', 'c'], ['x', 'y', 'z', 'extra'])
  assert.deepEqual(res.slots, ['x', 'y', 'z'])
  assert.equal(res.placedCount, 3)
  assert.equal(res.overflowCount, 1)
})

test('assignPhotosToSlots places photo at targetIndex and spills remaining photos into empty slots', () => {
  const res = assignPhotosToSlots(['a', null, 'c', null], ['b-new', 'd-new'], 1)
  assert.deepEqual(res.slots, ['a', 'b-new', 'c', 'd-new'])
  assert.equal(res.placedCount, 2)
  assert.equal(res.overflowCount, 0)

  const replaceSingle = assignPhotosToSlots(['a', 'b', 'c'], ['b2'], 1)
  assert.deepEqual(replaceSingle.slots, ['a', 'b2', 'c'])
  assert.equal(replaceSingle.placedCount, 1)
  assert.equal(replaceSingle.overflowCount, 0)
})

test('swapSlots and clearSlot update positions immutably', () => {
  const initial = ['a', 'b', null, 'd']
  const swapped = swapSlots(initial, 0, 2)
  assert.deepEqual(swapped, [null, 'b', 'a', 'd'])
  assert.deepEqual(initial, ['a', 'b', null, 'd'])

  const cleared = clearSlot(swapped, 3)
  assert.deepEqual(cleared, [null, 'b', 'a', null])
  assert.deepEqual(clearSlot(cleared, 99), cleared)
})
