import { randomBytes } from 'node:crypto'
import { Server } from 'socket.io'
import { validPosePlan } from './posePlan.mjs'
import { normalizeCountdown } from '../src/lib/countdown.mjs'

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
  const io = new Server(httpServer, {
    path: options.path || '/socket.io',
    cors: { origin: '*' },
    maxHttpBufferSize: 10 * 1024 * 1024,
  })

  const rooms = new Map()

  function notifyRelayCompleted(session) {
    io.to(`relay:${session.id}`).emit('relay:completed', session)
  }

  io.on('connection', (socket) => {
    // --- Async/Relay watch ---
    socket.on('relay:watch', (sessionId) => {
      if (typeof sessionId === 'string' && sessionId.length >= 10) {
        socket.join(`relay:${sessionId}`)
      }
    })

    // --- Live WebRTC Room Signaling ---
    socket.on('live:create', (settings = {}, ack) => {
      let roomId = generateRoomCode(6)
      while (rooms.has(roomId)) roomId = generateRoomCode(6)

      const room = {
        id: roomId,
        hostId: socket.id,
        guestId: null,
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
        shots: {},
      }
      rooms.set(roomId, room)
      socket.join(`live:${roomId}`)
      socket.data.liveRoomId = roomId
      socket.data.liveRole = 'host'

      if (typeof ack === 'function') {
        ack({ ok: true, roomId, role: 'host', settings: room.settings })
      }
    })

    socket.on('live:join', (payload, ack) => {
      const roomId = String(payload?.roomId || '').trim().toUpperCase()
      const room = rooms.get(roomId)
      if (!room) {
        if (typeof ack === 'function') ack({ ok: false, error: 'Không tìm thấy phòng hoặc phòng đã đóng.' })
        return
      }
      if (room.guestId && room.guestId !== socket.id) {
        if (typeof ack === 'function') ack({ ok: false, error: 'Phòng đã đủ 2 người.' })
        return
      }

      room.guestId = socket.id
      socket.join(`live:${roomId}`)
      socket.data.liveRoomId = roomId
      socket.data.liveRole = 'guest'

      socket.to(`live:${roomId}`).emit('live:peer-joined', { peerId: socket.id, role: 'guest' })
      if (typeof ack === 'function') {
        ack({ ok: true, roomId, role: 'guest', settings: room.settings, hasHost: Boolean(room.hostId) })
      }
    })

    socket.on('live:signal', ({ roomId, payload }) => {
      const code = String(roomId || '').toUpperCase()
      if (!rooms.has(code)) return
      socket.to(`live:${code}`).emit('live:signal', { from: socket.id, roomId: code, payload })
    })

    socket.on('live:preview-frame', ({ roomId, frame }) => {
      const code = String(roomId || '').toUpperCase()
      if (!rooms.has(code) || typeof frame !== 'string' || frame.length > 120_000) return
      socket.volatile.to(`live:${code}`).emit('live:peer-preview-frame', { frame })
    })

    socket.on('live:update-settings', ({ roomId, settings }) => {
      const code = String(roomId || '').toUpperCase()
      const room = rooms.get(code)
      if (!room) return
      if (!settings || typeof settings !== 'object' || !socket.rooms.has(`live:${code}`)) return
      if ('posePlan' in settings && (socket.id !== room.hostId || !validPosePlan(settings.posePlan, room.settings.cellOwners?.length))) return
      room.settings = {
        ...room.settings,
        ...settings,
        countdown: 'countdown' in settings
          ? normalizeCountdown(settings.countdown)
          : room.settings.countdown,
      }
      socket.to(`live:${code}`).emit('live:settings-updated', room.settings)
    })

    socket.on('live:sync-time', (ack) => {
      if (typeof ack === 'function') ack({ serverTime: Date.now() })
    })

    socket.on('live:start-capture', ({ roomId, startAt, cellIndex, mode }) => {
      const code = String(roomId || '').toUpperCase()
      const room = rooms.get(code)
      if (!room) return
      io.to(`live:${code}`).emit('live:capture-triggered', {
        startAt: Number(startAt) || Date.now() + 300,
        cellIndex: typeof cellIndex === 'number' ? cellIndex : null,
        mode: mode || 'all',
      })
    })

    socket.on('live:shot-ready', ({ roomId, cellIndex, role, dataUrl }) => {
      const code = String(roomId || '').toUpperCase()
      const room = rooms.get(code)
      if (!room) return
      socket.to(`live:${code}`).emit('live:peer-shot-ready', { cellIndex, role, dataUrl })
    })

    socket.on('live:retake', ({ roomId, cellIndex }) => {
      const code = String(roomId || '').toUpperCase()
      if (!rooms.has(code)) return
      socket.to(`live:${code}`).emit('live:peer-retake', { cellIndex })
    })

    socket.on('live:swap-cells', ({ roomId, from, to, cellOwners }) => {
      const code = String(roomId || '').toUpperCase()
      const room = rooms.get(code)
      if (!room || !socket.rooms.has(`live:${code}`)) return
      const total = room.settings.cellOwners?.length ?? cellOwners?.length
      if (!Number.isInteger(from) || !Number.isInteger(to) || from < 0 || to < 0 || from >= total || to >= total) return
      if (Array.isArray(cellOwners)) {
        room.settings.cellOwners = cellOwners
      }
      if (room.settings.posePlan) {
        room.settings.posePlan = room.settings.posePlan.map(round => ({
          ...round,
          cells: round.cells.map(cell => cell === from ? to : cell === to ? from : cell),
        }))
        io.to(`live:${code}`).emit('live:settings-updated', { posePlan: room.settings.posePlan })
      }
      socket.to(`live:${code}`).emit('live:cells-swapped', {
        from: Number(from),
        to: Number(to),
        cellOwners: Array.isArray(cellOwners) ? cellOwners : room.settings.cellOwners,
      })
    })

    socket.on('live:media-state', ({ roomId, micEnabled, camEnabled, mirrorVideo }) => {
      const code = String(roomId || '').toUpperCase()
      if (!rooms.has(code)) return
      socket.to(`live:${code}`).emit('live:peer-media-state', {
        role: socket.data.liveRole,
        micEnabled: Boolean(micEnabled),
        camEnabled: camEnabled !== false,
        mirrorVideo: mirrorVideo !== false,
      })
    })

    socket.on('live:editor-start', ({ roomId }) => {
      const code = String(roomId || '').toUpperCase()
      const room = rooms.get(code)
      if (!room) return
      io.to(`live:${code}`).emit('live:editor-started', {
        editorRole: room.settings.editorRole,
      })
    })

    socket.on('live:editor-sync', ({ roomId, frameId, filterId, caption, order, decorSeed }) => {
      const code = String(roomId || '').toUpperCase()
      if (!rooms.has(code)) return
      socket.to(`live:${code}`).emit('live:editor-synced', {
        frameId,
        filterId,
        caption,
        order,
        decorSeed,
      })
    })

    socket.on('live:editor-complete', ({ roomId, frameId, filterId, caption, order, decorSeed, dateText }) => {
      const code = String(roomId || '').toUpperCase()
      if (!rooms.has(code)) return
      io.to(`live:${code}`).emit('live:editor-completed', {
        frameId,
        filterId,
        caption,
        order,
        decorSeed,
        dateText,
      })
    })

    socket.on('live:return-to-booth', ({ roomId }) => {
      const code = String(roomId || '').toUpperCase()
      if (!rooms.has(code)) return
      io.to(`live:${code}`).emit('live:returned-to-booth', {})
    })

    const leaveCurrentRoom = () => {
      const roomId = socket.data.liveRoomId
      const prevRole = socket.data.liveRole
      if (!roomId) return
      socket.leave(`live:${roomId}`)
      socket.data.liveRoomId = null
      socket.data.liveRole = null
      const room = rooms.get(roomId)
      if (!room) return

      if (room.hostId === socket.id) room.hostId = null
      if (room.guestId === socket.id) room.guestId = null

      socket.to(`live:${roomId}`).emit('live:peer-left', { role: prevRole })
      if (!room.hostId && !room.guestId) {
        rooms.delete(roomId)
      }
    }

    socket.on('live:leave', (ack) => {
      leaveCurrentRoom()
      if (typeof ack === 'function') ack({ ok: true })
    })

    socket.on('live:finish', ({ roomId }) => {
      const code = String(roomId || '').toUpperCase()
      if (!rooms.has(code)) return
      io.to(`live:${code}`).emit('live:session-finished', { roomId: code })
    })

    socket.on('disconnect', () => {
      leaveCurrentRoom()
    })
  })

  return { io, notifyRelayCompleted }
}
