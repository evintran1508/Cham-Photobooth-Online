import { randomBytes } from 'node:crypto'
import { Server } from 'socket.io'
import { createAdapter } from '@socket.io/redis-adapter'
import { validPosePlan } from './posePlan.mjs'
import { normalizeCountdown } from '../src/lib/countdown.mjs'
import { createLiveRooms } from './liveRooms.mjs'
import { cancelLiveCapture, CELLS_BY_LAYOUT, liveCaptureSnapshot, registerLiveCapture, resetLiveCapture, swapLiveCapture } from './liveCapture.mjs'
import { SOCKET_REDIS_KEY } from './redis.mjs'
import { createRateLimiter } from './rateLimit.mjs'

const ROOM_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'

function generateRoomCode(length = 6) {
  const bytes = randomBytes(length)
  let out = ''
  for (let i = 0; i < length; i++) {
    out += ROOM_ALPHABET[bytes[i] % ROOM_ALPHABET.length]
  }
  return out
}

export function attachSocketServer(httpServer, options = {}) {
  const { redis } = options
  const subscriber = redis?.duplicate()
  subscriber?.on('error', (error) => console.error('Socket Redis subscriber error:', error.name))
  const io = new Server(httpServer, {
    path: options.path || '/socket.io',
    addTrailingSlash: options.addTrailingSlash,
    cors: { origin: '*' },
    maxHttpBufferSize: 10 * 1024 * 1024,
    ...(subscriber && { adapter: createAdapter(redis, subscriber, { key: SOCKET_REDIS_KEY }) }),
  })
  if (options.requireRedis && !subscriber) {
    io.use((_socket, next) => {
      next(new Error('Máy chủ phòng Live chưa sẵn sàng trên môi trường production (thiếu cấu hình Redis).'))
    })
  } else if (subscriber) {
    io.use(async (_socket, next) => {
      try {
        await subscriber.ping()
        next()
      } catch {
        next(new Error('Không kết nối được máy chủ phòng.'))
      }
    })
  }

  const createLimiter = createRateLimiter(options.rateLimits?.create ?? { windowMs: 60_000, max: 20 })
  const joinLimiter = createRateLimiter(options.rateLimits?.join ?? { windowMs: 60_000, max: 40 })
  const failedJoinConfig = options.rateLimits?.failedJoin ?? { windowMs: 60_000, max: 15 }
  const failedJoinWindowMs = failedJoinConfig.windowMs ?? 60_000
  const failedJoinMax = failedJoinConfig.max ?? 15
  const failedJoins = new Map()
  const isFailedJoinBlocked = (key, now = Date.now()) => {
    const cutoff = now - failedJoinWindowMs
    const list = (failedJoins.get(key) ?? []).filter((ts) => ts > cutoff)
    if (list.length === 0) failedJoins.delete(key)
    else failedJoins.set(key, list)
    return list.length >= failedJoinMax
  }
  const recordFailedJoin = (key, now = Date.now()) => {
    const cutoff = now - failedJoinWindowMs
    const list = (failedJoins.get(key) ?? []).filter((ts) => ts > cutoff)
    list.push(now)
    failedJoins.set(key, list)
    if (failedJoins.size > 10_000) {
      const oldest = failedJoins.keys().next().value
      if (oldest !== undefined) failedJoins.delete(oldest)
    }
  }

  const rooms = createLiveRooms(redis)

  function notifyRelayCompleted(session) {
    io.to(`relay:${session.id}`).emit('relay:completed', session)
  }

  io.on('connection', (socket) => {
    const clientKey =
      String(socket.handshake.headers?.['x-forwarded-for'] || '').split(',')[0].trim() ||
      socket.handshake.address ||
      socket.id
    let pending = Promise.resolve()
    const onRoomChange = (event, handler) => {
      socket.on(event, (...args) => {
        pending = pending.then(() => handler(...args)).catch((error) => {
          console.error(`Live ${event} failed:`, error.name)
          const ack = args.at(-1)
          if (typeof ack === 'function') ack({ ok: false, retryable: true, error: 'Thao tác chưa hoàn tất. Hãy thử lại.' })
        })
      })
    }
    // An uncaught throw in a socket listener takes the whole process down
    const onEvent = (event, handler) => {
      socket.on(event, (...args) => {
        try {
          handler(...args)
        } catch (error) {
          console.error(`Live ${event} failed:`, error.name)
        }
      })
    }
    const joinedRoom = (roomId) => {
      const code = typeof roomId === 'string' ? roomId.toUpperCase() : ''
      return code === socket.data.liveRoomId ? code : null
    }

    // --- Async/Relay watch ---
    socket.on('relay:watch', (sessionId) => {
      if (typeof sessionId === 'string' && sessionId.length >= 10) {
        socket.join(`relay:${sessionId}`)
      }
    })

    // --- Live WebRTC Room Signaling ---
    onRoomChange('live:create', async (settings = {}, ack) => {
      if (socket.data.liveRoomId) return
      if (!createLimiter.check(clientKey).ok) {
        if (typeof ack === 'function') {
          ack({ ok: false, error: 'Bạn thử quá nhiều lần. Vui lòng đợi một lát rồi thử lại.' })
        }
        return
      }
      const room = {
        id: generateRoomCode(6),
        hostId: socket.id,
        mediaSessions: { host: socket.handshake.auth?.mediaSession },
        binaryPhotos: { host: socket.handshake.auth?.binaryLivePhotos === true },
        guestId: null,
        tokens: { host: randomBytes(32).toString('hex'), guest: null },
        settings: {
          layoutId: String(settings.layoutId || '1x4'),
          frameId: String(settings.frameId || 'solid-white'),
          filterId: String(settings.filterId || 'none'),
          countdown: normalizeCountdown(settings.countdown),
          liveStyle: settings.liveStyle === 'split' ? 'split' : 'alternating',
          editorRole: ['host', 'guest', 'both'].includes(settings.editorRole)
            ? settings.editorRole
            : 'host',
          cellOwners: Array.isArray(settings.cellOwners) ? settings.cellOwners : null,
          ...(validPosePlan(settings.posePlan, settings.cellOwners?.length) ? { posePlan: settings.posePlan } : {}),
        },
      }
      while (!await rooms.create(room)) room.id = generateRoomCode(6)
      const roomId = room.id
      socket.join(`live:${roomId}`)
      socket.data.liveRoomId = roomId
      socket.data.liveRole = 'host'

      if (typeof ack === 'function') {
        ack({ ok: true, roomId, role: 'host', resumeToken: room.tokens.host, settings: room.settings,
          capture: liveCaptureSnapshot(room) })
      }
    })

    onRoomChange('live:join', async (payload, ack) => {
      if (!joinLimiter.check(clientKey).ok || isFailedJoinBlocked(clientKey)) {
        if (typeof ack === 'function') {
          ack({ ok: false, error: 'Bạn thử quá nhiều lần. Vui lòng đợi một lát rồi thử lại.' })
        }
        return
      }
      const roomId = String(payload?.roomId || '').trim().toUpperCase()
      if (socket.data.liveRoomId && socket.data.liveRoomId !== roomId) {
        if (typeof ack === 'function') ack({ ok: false, error: 'Bạn đang ở phòng khác.' })
        return
      }
      const token = payload?.resumeToken
      let error = 'Không tìm thấy phòng hoặc phòng đã đóng.'
      let failedDueToLookupOrToken = false
      const joined = /^[A-Z2-9]{6}$/.test(roomId) && await rooms.update(roomId, (room) => {
        if (!room.tokens.host && !room.tokens.guest) return null
        const role = token
          ? ['host', 'guest'].find((candidate) => room.tokens[candidate] === token)
          : socket.data.liveRole || 'guest'
        if (!role) {
          error = 'Phiên tham gia đã hết hạn. Hãy vào lại bằng mã phòng.'
          failedDueToLookupOrToken = true
          return null
        }
        const previousId = room[role + 'Id']
        if (!token && room.tokens[role] && previousId !== socket.id) {
          error = 'Phòng đã đủ 2 người.'
          return null
        }
        room[role + 'Id'] = socket.id
        room.mediaSessions ??= {}
        room.mediaSessions[role] = socket.handshake.auth?.mediaSession
        room.binaryPhotos ??= {}
        room.binaryPhotos[role] = socket.handshake.auth?.binaryLivePhotos === true
        room.tokens[role] ??= randomBytes(32).toString('hex')
        rooms.connected(room, role)
        return { room, role, previousId }
      })
      if (!joined) {
        if (failedDueToLookupOrToken || error === 'Không tìm thấy phòng hoặc phòng đã đóng.') {
          recordFailedJoin(clientKey)
        }
        if (typeof ack === 'function') ack({ ok: false, error })
        return
      }
      const { room, role, previousId } = joined
      if (previousId && previousId !== socket.id) {
        io.in(previousId).disconnectSockets(true)
      }
      socket.join(`live:${roomId}`)
      socket.data.liveRoomId = roomId
      socket.data.liveRole = role

      if (typeof ack === 'function') {
        ack({ ok: true, roomId, role, resumeToken: room.tokens[role], settings: room.settings,
          capture: liveCaptureSnapshot(room),
          peerMediaSession: room.mediaSessions[role === 'host' ? 'guest' : 'host'],
          hasPeer: Boolean(role === 'host' ? room.guestId : room.hostId), hasHost: Boolean(room.hostId) })
      }
      if (previousId !== socket.id) {
        socket.to(`live:${roomId}`).emit('live:peer-joined', { peerId: socket.id, role, mediaSession: room.mediaSessions[role] })
      }
    })

    onEvent('live:signal', ({ roomId, payload }) => {
      const code = joinedRoom(roomId)
      if (!code) return
      socket.to(`live:${code}`).emit('live:signal', { from: socket.id, roomId: code, payload })
    })

    onEvent('live:preview-frame', ({ roomId, frame }) => {
      const code = joinedRoom(roomId)
      if (!code || typeof frame !== 'string' || frame.length > 120_000) return
      socket.volatile.to(`live:${code}`).emit('live:peer-preview-frame', { frame })
    })

    onRoomChange('live:update-settings', async ({ roomId, settings } = {}, ack) => {
      const code = joinedRoom(roomId)
      if (!code || !settings || typeof settings !== 'object') {
        if (typeof ack === 'function') ack({ ok: false })
        return
      }
      const updated = await rooms.update(code, (room) => {
        if (room[socket.data.liveRole + 'Id'] !== socket.id) return null
        if ('layoutId' in settings && !Object.hasOwn(CELLS_BY_LAYOUT, settings.layoutId)) return null
        const changedLayout = Boolean(settings.layoutId && settings.layoutId !== room.settings.layoutId)
        if (changedLayout && room.capture?.active) return null
        const nextLayoutId = changedLayout ? settings.layoutId : room.settings.layoutId
        const nextTotal = CELLS_BY_LAYOUT[nextLayoutId] ?? 4
        if (
          !changedLayout &&
          'posePlan' in settings &&
          (socket.id !== room.hostId || !validPosePlan(settings.posePlan, room.settings.cellOwners?.length ?? nextTotal))
        ) {
          return null
        }

        const nextSettings = {
          ...room.settings,
          layoutId: nextLayoutId,
          ...(typeof settings.frameId === 'string' ? { frameId: settings.frameId } : {}),
          ...(typeof settings.filterId === 'string' ? { filterId: settings.filterId } : {}),
          ...('countdown' in settings ? { countdown: normalizeCountdown(settings.countdown) } : {}),
          ...('liveStyle' in settings
            ? { liveStyle: settings.liveStyle === 'split' ? 'split' : 'alternating' }
            : {}),
          ...(socket.id === room.hostId && ['host', 'guest', 'both'].includes(settings.editorRole)
            ? { editorRole: settings.editorRole }
            : {}),
        }

        if (changedLayout) {
          nextSettings.cellOwners = Array.from({ length: nextTotal }, (_, i) =>
            i % 2 === 0 ? 'host' : 'guest',
          )
          if ('posePlan' in settings && validPosePlan(settings.posePlan, nextTotal)) {
            nextSettings.posePlan = settings.posePlan
          } else {
            delete nextSettings.posePlan
          }
        } else if ('posePlan' in settings) {
          nextSettings.posePlan = settings.posePlan
        }

        room.settings = nextSettings
        return { settings: room.settings, changedLayout, capture: changedLayout ? resetLiveCapture(room) : null }
      })
      if (!updated) {
        if (typeof ack === 'function') ack({ ok: false })
        return
      }
      if (updated.changedLayout) {
        io.to(`live:${code}`).emit('live:settings-updated', updated.settings)
      } else {
        socket.to(`live:${code}`).emit('live:settings-updated', updated.settings)
      }
      if (updated.capture) io.to(`live:${code}`).emit('live:capture-state', updated.capture)
      if (typeof ack === 'function') ack({ ok: true })
    })

    socket.on('live:sync-time', (ack) => {
      if (typeof ack === 'function') ack({ serverTime: Date.now() })
    })

    registerLiveCapture(socket, io, rooms, onRoomChange, joinedRoom)

    onRoomChange('live:swap-cells', async ({ roomId, from, to, cellOwners, revision }, ack) => {
      const code = joinedRoom(roomId)
      if (!code) return
      const updated = await rooms.update(code, (room) => {
        if (room[socket.data.liveRole + 'Id'] !== socket.id || room.capture?.active ||
            (revision !== undefined && revision !== (room.capture?.revision ?? 0))) return null
        const total = room.settings.cellOwners?.length ?? cellOwners?.length
        if (!Number.isInteger(total) || !Number.isInteger(from) || !Number.isInteger(to) ||
            from < 0 || to < 0 || from >= total || to >= total || from === to) return null
        if (room.settings.cellOwners) {
          const owners = room.settings.cellOwners
          ;[owners[from], owners[to]] = [owners[to], owners[from]]
        } else if (Array.isArray(cellOwners)) room.settings.cellOwners = cellOwners
        if (room.settings.posePlan) {
          room.settings.posePlan = room.settings.posePlan.map(round => ({
            ...round,
            cells: round.cells.map(cell => cell === from ? to : cell === to ? from : cell),
          }))
        }
        return { settings: room.settings, capture: swapLiveCapture(room, from, to) }
      })
      if (!updated) {
        if (typeof ack === 'function') ack({ ok: false })
        return
      }
      if (updated.settings.posePlan) io.to(`live:${code}`).emit('live:settings-updated', { posePlan: updated.settings.posePlan })
      io.to(`live:${code}`).emit('live:cells-swapped', {
        from,
        to,
        cellOwners: updated.settings.cellOwners,
      })
      io.to(`live:${code}`).emit('live:capture-state', updated.capture)
      if (typeof ack === 'function') ack({ ok: true })
    })

    onEvent('live:media-state', ({ roomId, micEnabled, camEnabled, mirrorVideo }) => {
      const code = joinedRoom(roomId)
      if (!code) return
      socket.to(`live:${code}`).emit('live:peer-media-state', {
        role: socket.data.liveRole,
        micEnabled: Boolean(micEnabled),
        camEnabled: camEnabled !== false,
        mirrorVideo: mirrorVideo !== false,
      })
    })

    onRoomChange('live:editor-start', async ({ roomId }) => {
      const code = joinedRoom(roomId)
      const room = code && await rooms.read(code)
      if (!room) return
      io.to(`live:${code}`).emit('live:editor-started', {
        editorRole: room.settings.editorRole,
      })
    })

    onEvent(
      'live:editor-sync',
      ({ roomId, frameId, filterId, filterIntensity, caption, photoTitle, order, decorSeed, strokes }) => {
        const code = joinedRoom(roomId)
        if (!code) return
        socket.to(`live:${code}`).emit('live:editor-synced', {
          frameId,
          filterId,
          filterIntensity,
          caption,
          photoTitle: typeof photoTitle === 'string' ? photoTitle.slice(0, 80) : undefined,
          order,
          decorSeed,
          strokes: Array.isArray(strokes) ? strokes.slice(0, 40) : undefined,
        })
      },
    )

    onEvent(
      'live:editor-complete',
      ({
        roomId,
        frameId,
        filterId,
        filterIntensity,
        caption,
        photoTitle,
        order,
        decorSeed,
        dateText,
        strokes,
      }) => {
        const code = joinedRoom(roomId)
        if (!code) return
        io.to(`live:${code}`).emit('live:editor-completed', {
          frameId,
          filterId,
          filterIntensity,
          caption,
          photoTitle: typeof photoTitle === 'string' ? photoTitle.slice(0, 80) : undefined,
          order,
          decorSeed,
          dateText,
          strokes: Array.isArray(strokes) ? strokes.slice(0, 40) : undefined,
        })
      },
    )

    onEvent('live:return-to-booth', ({ roomId }) => {
      const code = joinedRoom(roomId)
      if (!code) return
      io.to(`live:${code}`).emit('live:returned-to-booth', {})
    })

    const leaveCurrentRoom = async (reserve = false) => {
      const roomId = socket.data.liveRoomId
      const prevRole = socket.data.liveRole
      if (!roomId) return
      socket.leave(`live:${roomId}`)
      socket.data.liveRoomId = null
      socket.data.liveRole = null
      const released = await rooms.update(roomId, (room) => {
        if (room[prevRole + 'Id'] !== socket.id) return null
        rooms.left(room, prevRole, reserve)
        return { capture: reserve ? null : cancelLiveCapture(room) }
      })
      if (released) socket.to(`live:${roomId}`).emit('live:peer-left', { role: prevRole, temporary: reserve })
      if (released?.capture) io.to(`live:${roomId}`).emit('live:capture-state', released.capture)
    }

    onRoomChange('live:leave', async (ack) => {
      await leaveCurrentRoom()
      if (typeof ack === 'function') ack({ ok: true })
    })

    const renewSeat = setInterval(() => {
      const { liveRoomId, liveRole } = socket.data
      if (!liveRoomId) return
      rooms.update(liveRoomId, (room) => {
        if (room[liveRole + 'Id'] !== socket.id) return null
        rooms.connected(room, liveRole)
        return true
      }).catch((error) => console.error('Live seat refresh failed:', error.name))
    }, 45_000).unref()
    onRoomChange('disconnect', async () => {
      clearInterval(renewSeat)
      await leaveCurrentRoom(true)
    })
  })

  return { io, notifyRelayCompleted, closeSubscriber: () => subscriber?.quit() }
}
