import Redis from 'ioredis'

export const SOCKET_REDIS_KEY = 'cham:socket'

let connection

export function getRedis() {
  const url = process.env.REDIS_URL || process.env.KV_URL
  if (url && !connection) {
    connection = new Redis(url, { lazyConnect: true, maxRetriesPerRequest: 1, connectTimeout: 4000 })
    connection.on('error', (error) => console.error('Redis connection error:', error.message))
  }
  return connection
}

export function createRedisRecords(redis, prefix) {
  return {
    async read(id) {
      const version = await redis.get(prefix + id)
      return version && { value: JSON.parse(version), version }
    },
    async write(id, value, expiresAt, version) {
      const key = prefix + id
      const raw = JSON.stringify(value)
      const ttl = Math.max(1, expiresAt - Date.now())
      if (version == null) return (await redis.set(key, raw, 'PX', ttl, 'NX')) === 'OK'
      return Boolean(await redis.eval(
        "if redis.call('GET', KEYS[1]) ~= ARGV[1] then return 0 end redis.call('SET', KEYS[1], ARGV[2], 'PX', ARGV[3]) return 1",
        1, key, version, raw, ttl,
      ))
    },
  }
}
