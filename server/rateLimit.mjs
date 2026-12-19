export function createRateLimiter({ windowMs = 60_000, max = 60, maxKeys = 10_000 } = {}) {
  const buckets = new Map()

  const prune = (arr, cutoff) => {
    let i = 0
    while (i < arr.length && arr[i] <= cutoff) i++
    return i > 0 ? arr.slice(i) : arr
  }

  return {
    check(key, now = Date.now()) {
      const k = String(key || 'unknown')
      const cutoff = now - windowMs
      const existing = buckets.get(k)
      const active = existing ? prune(existing, cutoff) : []

      if (active.length >= max) {
        buckets.set(k, active)
        const retryAfterMs = Math.max(1, windowMs - (now - active[0]))
        return { ok: false, retryAfterSec: Math.ceil(retryAfterMs / 1000) }
      }

      active.push(now)
      buckets.set(k, active)

      if (buckets.size > maxKeys) {
        for (const [entryKey, timestamps] of buckets) {
          const fresh = prune(timestamps, cutoff)
          if (fresh.length === 0) buckets.delete(entryKey)
          else buckets.set(entryKey, fresh)
          if (buckets.size <= maxKeys) break
        }
        while (buckets.size > maxKeys) {
          const oldestKey = buckets.keys().next().value
          if (oldestKey === undefined) break
          buckets.delete(oldestKey)
        }
      }

      return { ok: true, retryAfterSec: 0 }
    },
  }
}

export function getClientIp(req) {
  const forwarded = req?.headers?.['x-forwarded-for']
  if (typeof forwarded === 'string' && forwarded.trim()) {
    return forwarded.split(',')[0].trim()
  }
  if (Array.isArray(forwarded) && forwarded.length > 0) {
    return String(forwarded[0]).split(',')[0].trim()
  }
  return req?.socket?.remoteAddress || 'unknown'
}
