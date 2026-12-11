export const COUNTDOWN_OPTIONS = [0, 3, 5, 10]

export function normalizeCountdown(value) {
  const seconds = typeof value === 'string' && value.trim() ? Number(value) : value
  return COUNTDOWN_OPTIONS.includes(seconds) ? seconds : 3
}

export function countdownLabel(seconds) {
  return seconds === 0 ? 'Tắt' : `${seconds} giây`
}
