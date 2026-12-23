import { randomUUID } from 'node:crypto'
import { normalizeCountdown } from '../src/lib/countdown.mjs'

export const CELLS_BY_LAYOUT = {
  '1x4': 4, '1x3': 3, '1p3': 4, '2x1': 2, '1p2': 3,
  '2p4': 6, '2x2': 4, '2x3': 6, '3x3': 9,
}
const captureState = (room) => room.capture ??= { revision: 0, photos: {}, active: null, preferredCell: null }

function publicCapture(room) {
  const { revision, active, preferredCell } = captureState(room)
  let step = null
  if (active) {
    const { id, cells, startAt, countdown, owners, split, parts } = active
    const cellIndex = cells[0]
    step = {
      id, cellIndex, startAt, countdown, split,
      roles: split ? ['host', 'guest'] : [owners[cellIndex]],
      received: Object.keys(parts),
    }
  }
  return { roomId: room.id, revision, step, preferredCell }
}

export function liveCaptureSnapshot(room) {
  return { ...publicCapture(room), photos: room.capture.photos }
}

export function liveCaptureChange(room, photos = {}, reset = false) {
  captureState(room).revision++
  return { ...publicCapture(room), photos, reset }
}

export function resetLiveCapture(room) {
  Object.assign(captureState(room), { active: null, photos: {}, preferredCell: 0 })
  return liveCaptureChange(room, {}, true)
}

export function swapLiveCapture(room, from, to) {
  const capture = captureState(room)
  const moved = { [from]: capture.photos[to] ?? null, [to]: capture.photos[from] ?? null }
  for (const cell of [from, to]) {
    if (moved[cell]) capture.photos[cell] = moved[cell]
    else delete capture.photos[cell]
  }
  return liveCaptureChange(room, moved)
}

export function cancelLiveCapture(room) {
  const capture = captureState(room)
  if (!capture.active) return null
  capture.preferredCell = capture.active.cells[0]
  capture.active = null
  return liveCaptureChange(room)
}

export function registerLiveCapture(socket, io, rooms, onRoomChange, joinedRoom) {
  const authorized = (room) => room?.[socket.data.liveRole + 'Id'] === socket.id

  socket.on('live:shot-preview', payload => {
    const { roomId, captureId, cellIndex, frame } = payload ?? {}
    const code = joinedRoom(roomId)
    if (!code || typeof captureId !== 'string' || captureId.length > 64 || !Number.isInteger(cellIndex) ||
        typeof frame !== 'string' || frame.length > 120_000 || !frame.startsWith('data:image/jpeg;base64,')) return
    socket.to(`live:${code}`).emit('live:shot-preview', {
      roomId: code, captureId, cellIndex, role: socket.data.liveRole, frame,
    })
  })

  function mutate(event, change) {
    onRoomChange(event, async (payload, ack) => {
      const code = joinedRoom(payload?.roomId)
      const result = code && await rooms.update(code, (room) =>
        authorized(room) ? change(room, captureState(room), payload) : null)
      if (result?.state) {
        const state = result.state
        const group = `live:${code}`
        const cell = payload.cellIndex
        const photo = state.photos[cell]
        if (result.recipients && photo) {
          const bytes = url => Buffer.from(url.slice('data:image/jpeg;base64,'.length), 'base64')
          for (const recipient of result.recipients) {
            if (!recipient.binary) {
              io.to(recipient.id).emit('live:capture-state', state)
            } else if (recipient.id === socket.id && typeof photo === 'string' && Buffer.isBuffer(payload.jpeg)) {
              socket.emit('live:capture-own', { ...state, photos: {}, captureId: payload.captureId, cellIndex: cell })
            } else {
              const image = typeof photo === 'string' ? bytes(photo) : { host: bytes(photo.host), guest: bytes(photo.guest) }
              io.to(recipient.id).emit('live:capture-jpeg', { ...state, photos: { [cell]: image } })
            }
          }
        } else io.to(group).emit('live:capture-state', state)
      }
      if (typeof ack === 'function') ack({ ok: Boolean(result) && !result.error, error: result?.error })
    })
  }

  onRoomChange('live:get-capture', async ({ roomId, revision }, ack) => {
    if (typeof ack !== 'function') return
    const code = joinedRoom(roomId)
    const room = code && await rooms.read(code)
    if (!authorized(room)) return ack(null)
    ack(captureState(room).revision === revision ? null : liveCaptureSnapshot(room))
  })

  mutate('live:start-capture', (room, capture, { cellIndex, revision }) => {
    if (capture.active || revision !== capture.revision) return null
    if (!room.hostId || !room.guestId) return { error: 'Cần cả hai người kết nối để chụp.' }
    const total = CELLS_BY_LAYOUT[room.settings.layoutId] ?? 4
    const all = Array.from({ length: total }, (_, cell) => cell)
    const remaining = all.filter((cell) => !capture.photos[cell])
    const cells = cellIndex == null ? remaining : all.includes(cellIndex) ? [cellIndex] : []
    if (!cells.length) return null
    capture.preferredCell = null
    capture.active = {
      id: randomUUID(), cells, startAt: Date.now() + (room.settings.countdown ? 350 : 0),
      countdown: normalizeCountdown(room.settings.countdown),
      split: room.settings.liveStyle === 'split',
      owners: all.map((cell) => {
        const owner = room.settings.cellOwners?.[cell]
        return owner === 'host' || owner === 'guest' ? owner : cell % 2 === 0 ? 'host' : 'guest'
      }),
      parts: {},
    }
    return { state: liveCaptureChange(room) }
  })

  mutate('live:shot-ready', (room, capture, { captureId, cellIndex, jpeg, dataUrl }) => {
    const active = capture.active
    const role = socket.data.liveRole
    if (!active || active.id !== captureId || active.cells[0] !== cellIndex) return null
    if (!active.split && active.owners[cellIndex] !== role) return null
    if (active.parts[role]) return {}
    if (Buffer.isBuffer(jpeg) && jpeg.length > 0 && jpeg.length <= 1_500_000) {
      dataUrl = 'data:image/jpeg;base64,' + jpeg.toString('base64')
    }
    if (typeof dataUrl !== 'string' || dataUrl.length > 2_000_000 || !dataUrl.startsWith('data:image/jpeg;base64,')) return null
    active.parts[role] = dataUrl
    if (active.split && !(active.parts.host && active.parts.guest)) {
      return { state: liveCaptureChange(room) }
    }
    const photo = active.split ? active.parts : dataUrl
    capture.photos[cellIndex] = photo
    active.cells.shift()
    if (active.cells.length) {
      active.startAt = Date.now() + 600
      active.parts = {}
    } else capture.active = null
    const recipients = ['host', 'guest'].filter(r => room[r + 'Id']).map(r => ({
      id: room[r + 'Id'], binary: room.binaryPhotos?.[r],
    }))
    return { state: liveCaptureChange(room, { [cellIndex]: photo }), recipients }
  })

  mutate('live:cancel-capture', (room, capture, { captureId }) => {
    if (!capture.active || capture.active.id !== captureId) return null
    return { state: cancelLiveCapture(room) }
  })

  mutate('live:retake', (room, capture, { cellIndex, revision }) => {
    if (capture.active || capture.revision !== revision) return null
    if (cellIndex == null) return { state: resetLiveCapture(room) }
    if (!Object.hasOwn(capture.photos, cellIndex)) return null
    delete capture.photos[cellIndex]
    capture.preferredCell = cellIndex
    return { state: liveCaptureChange(room, { [cellIndex]: null }) }
  })
}
