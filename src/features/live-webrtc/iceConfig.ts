export const DEFAULT_STUN_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  { urls: 'stun:stun2.l.google.com:19302' },
  { urls: 'stun:stun.cloudflare.com:3478' },
]

export function hasTurnServer(servers: RTCIceServer[]): boolean {
  return servers.some((entry) => {
    const urls = Array.isArray(entry.urls) ? entry.urls : [entry.urls]
    return urls.some((u) => typeof u === 'string' && /^turns?:/i.test(u))
  })
}

export function parseDefaultIceServers(raw?: string): RTCIceServer[] {
  if (raw) {
    try {
      const parsed = JSON.parse(raw)
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed as RTCIceServer[]
      }
    } catch {
      // fall back to default STUN servers
    }
  }
  return DEFAULT_STUN_SERVERS
}

export interface IceConfigResult {
  iceServers: RTCIceServer[]
  hasTurn: boolean
  fromServer: boolean
  loadedAt: number
}

export interface IceConfigLoaderOptions {
  fallbackServers?: RTCIceServer[]
  fetchImpl?: typeof fetch
  endpoint?: string
  timeoutMs?: number
  maxAgeMs?: number
  now?: () => number
}

export function createIceConfigLoader(options: IceConfigLoaderOptions = {}) {
  const fallbackServers =
    options.fallbackServers && options.fallbackServers.length > 0
      ? options.fallbackServers
      : DEFAULT_STUN_SERVERS
  const fetchImpl = options.fetchImpl ?? fetch
  const endpoint = options.endpoint ?? '/api/ice-servers'
  const timeoutMs = options.timeoutMs ?? 4500
  const maxAgeMs = options.maxAgeMs ?? 30 * 60_000
  const now = options.now ?? (() => Date.now())

  let current: IceConfigResult = {
    iceServers: fallbackServers,
    hasTurn: hasTurnServer(fallbackServers),
    fromServer: false,
    loadedAt: 0,
  }
  let inflight: Promise<IceConfigResult> | null = null

  function getCurrent(): IceConfigResult {
    return current
  }

  function load(force = false): Promise<IceConfigResult> {
    if (!force && current.fromServer && now() - current.loadedAt < maxAgeMs) {
      return Promise.resolve(current)
    }
    if (inflight) {
      return inflight
    }

    const run = async (): Promise<IceConfigResult> => {
      const controller = new AbortController()
      const timer = setTimeout(() => controller.abort(), timeoutMs)
      try {
        const res = await fetchImpl(endpoint, { signal: controller.signal })
        if (res.ok) {
          const data = (await res.json()) as {
            iceServers?: RTCIceServer[]
            hasTurn?: boolean
          } | null
          if (data && Array.isArray(data.iceServers) && data.iceServers.length > 0) {
            current = {
              iceServers: data.iceServers,
              hasTurn: Boolean(data.hasTurn) || hasTurnServer(data.iceServers),
              fromServer: true,
              loadedAt: now(),
            }
          }
        }
      } catch {
        // Keep current config and leave fromServer unchanged so the next call retries.
      } finally {
        clearTimeout(timer)
        inflight = null
      }
      return current
    }

    inflight = run()
    return inflight
  }

  return { getCurrent, load }
}
