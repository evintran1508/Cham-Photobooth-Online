import assert from 'node:assert/strict'
import test from 'node:test'
import {
  buildWallSlots,
  cameraPositionAndTarget,
  curvedWallOffsetZ,
  findSlotForItem,
  getAdjacentPopulatedSlot,
  INNER_SLOTS,
  interpolateFocusPose,
  isNearPopulatedSlots,
  OUTER_SLOTS,
  RING_INNER_R,
  RING_OUTER_R,
  shortestAngleNear,
  SLOT_STEP,
  stepSlotTarget,
  walkOffset,
} from '../src/features/gallery-3d/galleryMath.ts'

test('buildWallSlots keeps all 60 frames and assigns strictly N unique hero-first slots', () => {
  const empty = buildWallSlots(0)
  assert.equal(empty.length, OUTER_SLOTS + INNER_SLOTS)
  assert.ok(empty.every((s) => s.itemIndex === null))

  const one = buildWallSlots(1)
  const firstSlot = one.find((s) => s.itemIndex === 0)
  assert.ok(firstSlot)
  assert.equal(firstSlot.slotIndex, 34)
  assert.equal(firstSlot.wall, 'outer')
  assert.equal(one.filter((s) => s.itemIndex === null).length, 59)

  const five = buildWallSlots(5)
  assert.equal(five.length, 60)
  const populated = five
    .filter((s) => s.itemIndex !== null)
    .sort((a, b) => a.itemIndex - b.itemIndex)
  const blank = five.filter((s) => s.itemIndex === null)
  assert.equal(populated.length, 5)
  assert.equal(blank.length, 55)
  assert.deepEqual(
    populated.map((s) => s.slotIndex),
    [34, 58, 33, 57, 32],
  )
  assert.deepEqual(
    populated.map((s) => s.itemIndex),
    [0, 1, 2, 3, 4],
  )

  // Verify hero slots proceed strictly forward (monotonically decreasing angle)
  const six = buildWallSlots(6)
    .filter((s) => s.itemIndex !== null)
    .sort((a, b) => a.itemIndex - b.itemIndex)
  for (let i = 1; i < six.length; i++) {
    const prev = shortestAngleNear(six[i - 1].angle, 0)
    const cur = shortestAngleNear(six[i].angle, prev)
    assert.ok(cur < prev, `Slot ${i} (${cur}) should be forward of slot ${i - 1} (${prev})`)
  }

  // Both walls are populated near the entrance
  assert.ok(populated.some((s) => s.wall === 'outer'))
  assert.ok(populated.some((s) => s.wall === 'inner'))

  // Cap at 60 unique slots when itemCount exceeds wall capacity
  const overflow = buildWallSlots(65)
  assert.equal(overflow.length, 60)
  assert.equal(overflow.filter((s) => s.itemIndex !== null).length, 60)
})

test('findSlotForItem locates items across outer and inner walls and returns null when missing', () => {
  const slots = buildWallSlots(5)
  const item0 = findSlotForItem(slots, 0)
  const item1 = findSlotForItem(slots, 1)
  assert.ok(item0)
  assert.ok(item1)
  assert.notEqual(item0.slotIndex, item1.slotIndex)
  assert.equal(findSlotForItem(slots, 5), null)
  assert.equal(findSlotForItem(slots, 99), null)
})

test('getAdjacentPopulatedSlot cycles cleanly forward and backward across populated items', () => {
  const slots = buildWallSlots(5)
  const afterLast = getAdjacentPopulatedSlot(slots, 4, 1)
  assert.ok(afterLast)
  assert.equal(afterLast.itemIndex, 0)

  const beforeFirst = getAdjacentPopulatedSlot(slots, 0, -1)
  assert.ok(beforeFirst)
  assert.equal(beforeFirst.itemIndex, 4)

  const middle = getAdjacentPopulatedSlot(slots, 2, 1)
  assert.ok(middle)
  assert.equal(middle.itemIndex, 3)

  assert.equal(getAdjacentPopulatedSlot(buildWallSlots(0), 0, 1), null)
})

test('isNearPopulatedSlots detects proximity to populated frames vs blank opposite wall', () => {
  const slots = buildWallSlots(5)
  assert.equal(isNearPopulatedSlots(slots, 0.14), true)
  assert.equal(isNearPopulatedSlots(slots, Math.PI), false)
  // Empty gallery never prompts user to return to photos
  assert.equal(isNearPopulatedSlots(buildWallSlots(0), Math.PI), true)
})

test('curvedWallOffsetZ is symmetric, zero at center, positive outer, negative inner', () => {
  assert.equal(curvedWallOffsetZ(0, RING_OUTER_R, 1), 0)
  assert.equal(curvedWallOffsetZ(0, RING_INNER_R, -1), 0)

  const outerLeft = curvedWallOffsetZ(-1.1, RING_OUTER_R, 1)
  const outerRight = curvedWallOffsetZ(1.1, RING_OUTER_R, 1)
  assert.ok(outerLeft > 0)
  assert.equal(outerLeft, outerRight)

  const innerLeft = curvedWallOffsetZ(-1.1, RING_INNER_R, -1)
  const innerRight = curvedWallOffsetZ(1.1, RING_INNER_R, -1)
  assert.ok(innerLeft < 0)
  assert.equal(innerLeft, innerRight)
})

test('shortestAngleNear wraps across 0 and 2pi boundaries', () => {
  const ref = 0.05
  const wrappedNeg = shortestAngleNear(2 * Math.PI - 0.1, ref)
  assert.ok(Math.abs(wrappedNeg - -0.1) < 1e-10)

  const refHigh = 2 * Math.PI - 0.05
  const wrappedPos = shortestAngleNear(0.1, refHigh)
  assert.ok(Math.abs(wrappedPos - (2 * Math.PI + 0.1)) < 1e-10)
})

test('stepSlotTarget snaps to adjacent slots while preserving walk offset', () => {
  const d = walkOffset(false)
  assert.equal(d, 0.14)
  const next = stepSlotTarget(d, 1, d)
  assert.ok(Math.abs(next - (d - SLOT_STEP)) < 1e-10)

  const prev = stepSlotTarget(d, -1, d)
  assert.ok(Math.abs(prev - (d + SLOT_STEP)) < 1e-10)
})

test('interpolateFocusPose hits exact endpoints and th leads yaw at midpoint', () => {
  const from = { th: 0, r: 15.6, yaw: -0.3, y: 1.92, pitch: -0.12 }
  const to = { th: 1, r: 13.74, yaw: Math.PI / 2, y: 1.43, pitch: 0 }

  assert.deepEqual(interpolateFocusPose(from, to, 0), from)
  assert.deepEqual(interpolateFocusPose(from, to, 1), to)

  const mid = interpolateFocusPose(from, to, 0.5)
  const thProgress = (mid.th - from.th) / (to.th - from.th)
  const yawProgress = (mid.yaw - from.yaw) / (to.yaw - from.yaw)
  assert.ok(thProgress > yawProgress)
  assert.ok(Math.abs(thProgress - (1 - 0.5 ** 4)) < 1e-10)
  assert.ok(Math.abs(yawProgress - (1 - 0.5 ** 2)) < 1e-10)
})

test('cameraPositionAndTarget looks outward at +pi/2 and inward at -pi/2', () => {
  const outer = cameraPositionAndTarget({
    th: 0,
    r: RING_OUTER_R - 4.26,
    yaw: Math.PI / 2,
    y: 1.5,
    pitch: 0,
  })
  assert.ok(outer.target[0] > outer.position[0])
  assert.ok(Math.abs(outer.target[2] - outer.position[2]) < 1e-10)

  const inner = cameraPositionAndTarget({
    th: 0,
    r: RING_INNER_R + 4.26,
    yaw: -Math.PI / 2,
    y: 1.5,
    pitch: 0,
  })
  assert.ok(inner.target[0] < inner.position[0])
  assert.ok(Math.abs(inner.target[2] - inner.position[2]) < 1e-10)
})
