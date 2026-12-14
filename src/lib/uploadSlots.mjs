/**
 * Resize a slot array to `total` entries, preserving existing items and padding with null.
 * @param {(string | null)[]} slots
 * @param {number} total
 * @returns {(string | null)[]}
 */
export function resizeSlots(slots, total) {
  const safeTotal = Math.max(0, Math.floor(total))
  return Array.from({ length: safeTotal }, (_, i) => slots[i] ?? null)
}

/**
 * Assign incoming photo data URLs into frame slots.
 * - When `targetIndex` is specified, places the first photo at `targetIndex` and fills
 *   remaining empty slots sequentially with any additional incoming photos.
 * - Otherwise fills empty slots first; if every slot is already filled, replaces slots
 *   sequentially from the start.
 * @param {(string | null)[]} slots
 * @param {string[]} incoming
 * @param {number} [targetIndex]
 * @returns {{ slots: (string | null)[], placedCount: number, overflowCount: number }}
 */
export function assignPhotosToSlots(slots, incoming, targetIndex) {
  const next = [...slots]
  const total = next.length
  if (total === 0 || incoming.length === 0) {
    return { slots: next, placedCount: 0, overflowCount: incoming.length }
  }

  let cursor = 0
  if (typeof targetIndex === 'number' && targetIndex >= 0 && targetIndex < total) {
    next[targetIndex] = incoming[0]
    cursor = 1
    for (let offset = 1; offset < total && cursor < incoming.length; offset++) {
      const idx = (targetIndex + offset) % total
      if (!next[idx]) {
        next[idx] = incoming[cursor++]
      }
    }
    return {
      slots: next,
      placedCount: cursor,
      overflowCount: incoming.length - cursor,
    }
  }

  const hasEmpty = next.some((item) => !item)
  if (hasEmpty) {
    for (let i = 0; i < total && cursor < incoming.length; i++) {
      if (!next[i]) {
        next[i] = incoming[cursor++]
      }
    }
  } else {
    for (let i = 0; i < total && cursor < incoming.length; i++) {
      next[i] = incoming[cursor++]
    }
  }

  return {
    slots: next,
    placedCount: cursor,
    overflowCount: incoming.length - cursor,
  }
}

/**
 * Swap two slot positions immutably.
 * @param {(string | null)[]} slots
 * @param {number} from
 * @param {number} to
 * @returns {(string | null)[]}
 */
export function swapSlots(slots, from, to) {
  if (
    from === to ||
    from < 0 ||
    to < 0 ||
    from >= slots.length ||
    to >= slots.length
  ) {
    return [...slots]
  }
  const next = [...slots]
  ;[next[from], next[to]] = [next[to], next[from]]
  return next
}

/**
 * Clear a single slot immutably.
 * @param {(string | null)[]} slots
 * @param {number} index
 * @returns {(string | null)[]}
 */
export function clearSlot(slots, index) {
  if (index < 0 || index >= slots.length) return [...slots]
  const next = [...slots]
  next[index] = null
  return next
}
