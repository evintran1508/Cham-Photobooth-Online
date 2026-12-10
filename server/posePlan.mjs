export function validPosePlan(plan, total) {
  if (
    !Array.isArray(plan) ||
    !Number.isInteger(total) ||
    total < 1 ||
    total > 16 ||
    plan.length > total
  )
    return false
  const cells = new Set()
  for (const round of plan) {
    if (!Array.isArray(round?.cells) || !Array.isArray(round.images)) return false
    if (
      round.cells.length < 1 ||
      round.cells.length > 2 ||
      round.images.length < 1 ||
      round.images.length > round.cells.length
    )
      return false
    for (const cell of round.cells) {
      if (!Number.isInteger(cell) || cell < 0 || cell >= total || cells.has(cell)) return false
      cells.add(cell)
    }
    for (const image of round.images) {
      if (typeof image !== 'string' || image.length > 30000) return false
      if (
        !/^pose-(0[1-9]|[12]\d|3[0-6])$/.test(image) &&
        !/^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(image)
      )
        return false
    }
  }
  return cells.size === total
}
