export interface AssignSlotsResult {
  slots: (string | null)[]
  placedCount: number
  overflowCount: number
}

export function resizeSlots(slots: (string | null)[], total: number): (string | null)[]
export function assignPhotosToSlots(
  slots: (string | null)[],
  incoming: string[],
  targetIndex?: number,
): AssignSlotsResult
export function swapSlots(slots: (string | null)[], from: number, to: number): (string | null)[]
export function clearSlot(slots: (string | null)[], index: number): (string | null)[]
