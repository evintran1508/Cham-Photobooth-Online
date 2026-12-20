export const RING_OUTER_R = 18
export const RING_INNER_R = 12.2
export const WALL_HEIGHT = 6.2
export const OUTER_PRINT_R = 17.98
export const INNER_PRINT_R = 12.22
export const OUTER_SLOTS = 36
export const INNER_SLOTS = 24
export const MAX_3D_SLOTS = OUTER_SLOTS + INNER_SLOTS
export const PRINT_W = 1.36
export const PRINT_H = (1.36 * 763) / 567
export const PRINT_Y = 1.95
export const SLOT_STEP = (2 * Math.PI) / OUTER_SLOTS
export const WALK_TAU = 0.36
export const FOCUS_GLIDE_DURATION = 0.95
export const INTRO_CAMERA_DURATION = 1.4
export const SMALL_SCREEN_QUERY =
  '(max-width: 819px), (orientation: portrait) and (max-width: 1100px), (orientation: landscape) and (max-height: 500px)'

export type WallSide = 'outer' | 'inner'

export interface CameraPose {
  th: number
  r: number
  yaw: number
  y: number
  pitch: number
}

export interface SlotMeta {
  slotIndex: number
  wall: WallSide
  angle: number
  radius: number
  itemIndex: number | null
}

export type Vec3Tuple = [number, number, number]

function clamp01(value: number): number {
  if (value <= 0) return 0
  if (value >= 1) return 1
  return value
}

export function walkOffset(isSmallPortrait: boolean): number {
  return isSmallPortrait ? 0.14 + 0.9 * SLOT_STEP : 0.14
}

export function getWalkPose(th: number, isSmallPortrait: boolean): CameraPose {
  if (isSmallPortrait) {
    return {
      th,
      r: 15.4,
      yaw: -0.42,
      y: 1.9,
      pitch: -0.1,
    }
  }
  return {
    th,
    r: 15.6,
    yaw: -0.3,
    y: 1.92,
    pitch: -0.12,
  }
}

export function getFocusPose(
  angle: number,
  wall: WallSide,
  isSmallPortrait: boolean,
): CameraPose {
  const offset = isSmallPortrait ? 5.2 : 4.26
  const yOffset = isSmallPortrait ? 1.05 : 0.52
  return {
    th: angle,
    r: wall === 'outer' ? RING_OUTER_R - offset : RING_INNER_R + offset,
    yaw: wall === 'outer' ? Math.PI / 2 : -Math.PI / 2,
    y: PRINT_Y - yOffset,
    pitch: 0,
  }
}

export function shortestAngleNear(targetAngle: number, referenceAngle: number): number {
  const twoPi = 2 * Math.PI
  let delta = ((targetAngle - referenceAngle) % twoPi + twoPi) % twoPi
  if (delta > Math.PI) delta -= twoPi
  return referenceAngle + delta
}

export function stepSlotTarget(
  currentTarget: number,
  direction: 1 | -1,
  offsetD: number,
): number {
  return (Math.round((currentTarget - offsetD) / SLOT_STEP) - direction) * SLOT_STEP + offsetD
}

export function stepExponentialFollow(
  current: number,
  target: number,
  dtSeconds: number,
  tau = WALK_TAU,
): number {
  if (tau <= 0) return target
  const alpha = 1 - Math.exp(-Math.max(0, dtSeconds) / tau)
  return current + (target - current) * alpha
}

export function easeOutQuad(t: number): number {
  const x = clamp01(t)
  return 1 - (1 - x) * (1 - x)
}

export function easeOutCubic(t: number): number {
  const x = clamp01(t)
  const inv = 1 - x
  return 1 - inv * inv * inv
}

export function easeOutQuart(t: number): number {
  const x = clamp01(t)
  const inv = 1 - x
  return 1 - inv * inv * inv * inv
}

export function easeOutExpo(t: number): number {
  const x = clamp01(t)
  return x >= 1 ? 1 : 1 - Math.pow(2, -10 * x)
}

export function interpolateFocusPose(
  from: CameraPose,
  to: CameraPose,
  rawT: number,
): CameraPose {
  const tTh = easeOutQuart(rawT)
  const tYaw = easeOutQuad(rawT)
  const tOther = easeOutCubic(rawT)
  return {
    th: from.th + (to.th - from.th) * tTh,
    r: from.r + (to.r - from.r) * tOther,
    yaw: from.yaw + (to.yaw - from.yaw) * tYaw,
    y: from.y + (to.y - from.y) * tOther,
    pitch: from.pitch + (to.pitch - from.pitch) * tOther,
  }
}

export function curvedWallOffsetZ(x: number, radius: number, sign: 1 | -1): number {
  const sq = Math.max(0, radius * radius - x * x)
  const offset = sign * (radius - Math.sqrt(sq))
  return offset === 0 ? 0 : offset
}

export function buildWallSlots(itemCount: number): SlotMeta[] {
  const slots: SlotMeta[] = []
  const twoPi = 2 * Math.PI
  const outerStep = twoPi / OUTER_SLOTS
  const innerStep = twoPi / INNER_SLOTS

  for (let s = 0; s < OUTER_SLOTS; s++) {
    slots.push({
      slotIndex: slots.length,
      wall: 'outer',
      angle: s * outerStep,
      radius: OUTER_PRINT_R,
      itemIndex: null,
    })
  }

  for (let k = 0; k < INNER_SLOTS; k++) {
    slots.push({
      slotIndex: slots.length,
      wall: 'inner',
      angle: (k + 0.5) * innerStep,
      radius: INNER_PRINT_R,
      itemIndex: null,
    })
  }

  const maxAssign = Math.min(Math.max(0, itemCount), slots.length)
  if (maxAssign > 0) {
    // Hero foreground slots framed squarely inside the initial viewport and ordered
    // strictly forward (monotonically decreasing angle) for consistent arrow stepping:
    // 34 (-20° outer), 58 (-22.5° inner), 33 (-30° outer), 57 (-37.5° inner), 32 (-40° outer)
    const refAngle = (-20 * Math.PI) / 180 + 1e-4
    const orderedSlots = [...slots]
      .map((slot) => ({
        slot,
        forwardDist: ((refAngle - slot.angle) % twoPi + twoPi) % twoPi,
      }))
      .sort((a, b) => {
        if (Math.abs(a.forwardDist - b.forwardDist) > 1e-9) {
          return a.forwardDist - b.forwardDist
        }
        return a.slot.wall === 'outer' ? -1 : b.slot.wall === 'outer' ? 1 : 0
      })
      .map((entry) => entry.slot)

    for (let rank = 0; rank < maxAssign; rank++) {
      orderedSlots[rank].itemIndex = rank
    }
  }

  return slots
}

export function findSlotForItem(slots: SlotMeta[], itemIndex: number): SlotMeta | null {
  for (const slot of slots) {
    if (slot.itemIndex === itemIndex) return slot
  }
  return null
}

export function getAdjacentPopulatedSlot(
  slots: SlotMeta[],
  currentItemIndex: number,
  direction: 1 | -1,
): SlotMeta | null {
  const populated = slots
    .filter((s): s is SlotMeta & { itemIndex: number } => s.itemIndex !== null)
    .sort((a, b) => a.itemIndex - b.itemIndex)

  if (populated.length === 0) return null
  const idx = populated.findIndex((s) => s.itemIndex === currentItemIndex)
  if (idx === -1) return populated[0]
  const nextIdx = (idx + direction + populated.length) % populated.length
  return populated[nextIdx]
}

export function isNearPopulatedSlots(
  slots: SlotMeta[],
  currentTh: number,
  thresholdRad = 1.1,
): boolean {
  let hasPopulated = false
  for (const slot of slots) {
    if (slot.itemIndex === null) continue
    hasPopulated = true
    const wrapped = shortestAngleNear(slot.angle, currentTh)
    if (Math.abs(wrapped - currentTh) <= thresholdRad) {
      return true
    }
  }
  return !hasPopulated
}

export function cameraPositionAndTarget(pose: CameraPose): {
  position: Vec3Tuple
  target: Vec3Tuple
} {
  const cosTh = Math.cos(pose.th)
  const sinTh = Math.sin(pose.th)

  const px = pose.r * cosTh
  const py = pose.y
  const pz = pose.r * sinTh

  // Forward tangent along the ring (decreasing th moves forward; center is on the left)
  const tx = sinTh
  const tz = -cosTh

  // Outward radial normal
  const nx = cosTh
  const nz = sinTh

  const cosYaw = Math.cos(pose.yaw)
  const sinYaw = Math.sin(pose.yaw)

  const dx = cosYaw * tx + sinYaw * nx
  const dz = cosYaw * tz + sinYaw * nz

  return {
    position: [px, py, pz],
    target: [px + dx, py + pose.pitch, pz + dz],
  }
}
