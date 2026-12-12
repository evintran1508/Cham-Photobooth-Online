import { createRedisRecords } from './redis.mjs'

const REJOIN_MS = 10 * 60_000
const CONNECTED_MS = 180_000
const roles = ['host', 'guest']

function memoryRecords() {
  const rooms = new Map()
  return {
    async read(id) {
      const room = rooms.get(id)
      return room && { value: JSON.parse(room.raw), version: room.raw }
    },
    async write(id, value, expiresAt, version) {
      const oldRoom = rooms.get(id)
      if (oldRoom?.raw !== version) return false
      clearTimeout(oldRoom?.timer)
      const timer = setTimeout(() => rooms.delete(id), Math.max(1, expiresAt - Date.now())).unref()
      rooms.set(id, { raw: JSON.stringify(value), timer })
      return true
    },
  }
}

export function createLiveRooms(redis) {
  const records = redis ? createRedisRecords(redis, 'cham:live:') : memoryRecords()

  function activeRoom(room) {
    for (const role of roles) {
      if (room.expiry[role] <= Date.now()) {
        room[role + 'Id'] = null
        room.tokens[role] = null
        room.expiry[role] = 0
      }
    }
    return room
  }

  function save(room, version) {
    return records.write(room.id, room, Math.max(room.expiry.host, room.expiry.guest), version)
  }

  return {
    create(room) {
      room.expiry = { host: Date.now() + CONNECTED_MS, guest: 0 }
      return save(room)
    },
    async read(id) {
      const record = await records.read(id)
      return record ? activeRoom(record.value) : null
    },
    async update(id, change) {
      for (let attempt = 0; attempt < 5; attempt++) {
        const record = await records.read(id)
        if (!record) return null
        const room = activeRoom(record.value)
        const result = change(room)
        if (result == null || await save(room, record.version)) return result
      }
      throw new Error('Live room changed. Please try again.')
    },
    connected(room, role) {
      room.expiry[role] = Date.now() + CONNECTED_MS
    },
    left(room, role, reserve) {
      room[role + 'Id'] = null
      room.expiry[role] = reserve ? Date.now() + REJOIN_MS : 0
      if (!reserve) room.tokens[role] = null
    },
  }
}
