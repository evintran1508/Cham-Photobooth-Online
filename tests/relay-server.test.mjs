import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { createServer } from 'node:http'
import { io as clientIo } from 'socket.io-client'
import { createPhotoboothServer } from '../server/index.mjs'
import { validPosePlan } from '../server/posePlan.mjs'
import { attachSocketServer } from '../server/socketServer.mjs'

const posePlan = [
  { cells: [0, 1], images: ['pose-05'] },
  { cells: [2, 3], images: ['pose-12', 'pose-18'] },
]

const FAKE_JPEG = Buffer.from([
  0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x00, 0x00, 0x01,
  0x00, 0x01, 0x00, 0x00, 0xff, 0xd9,
])

async function startTestServer(extraOptions = {}) {
  const tmpRoot = await mkdtemp(path.join(os.tmpdir(), 'photobooth-test-'))
  const srv = createPhotoboothServer({
    dataDir: path.join(tmpRoot, 'data'),
    uploadsDir: path.join(tmpRoot, 'uploads'),
    forceLocal: true,
    ...extraOptions,
  })
  await new Promise((resolve) => srv.httpServer.listen(0, '127.0.0.1', resolve))
  const addr = srv.httpServer.address()
  const baseUrl = `http://127.0.0.1:${addr.port}`
  return {
    baseUrl,
    close: async () => {
      await srv.close()
      await rm(tmpRoot, { recursive: true, force: true })
    },
  }
}

test('Relay API blob upload, CORS serving, Socket completion, and atomic fork', async () => {
  const srv = await startTestServer()
  try {
    // 1. Health check
    const health = await fetch(`${srv.baseUrl}/api/health`).then((r) => r.json())
    assert.equal(health.ok, true)
    assert.equal(health.storageMode, 'local')

    // 2. Person A creates draft session
    const draftRes = await fetch(`${srv.baseUrl}/api/sessions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        layoutId: '1p3',
        frameId: 'pastel-pink',
        cols: 3,
        rows: 2,
        totalCells: 4,
        filterId: 'soft-beauty',
        countdown: 0,
        aCells: [0, 2],
        posePlan,
        contentType: 'image/jpeg',
      }),
    })
    assert.equal(draftRes.status, 201)
    const draft = await draftRes.json()
    assert.ok(draft.id)
    assert.ok(draft.uploadUrls[0]?.uploadUrl)
    assert.ok(draft.uploadUrls[2]?.uploadUrl)

    // 3. Upload binary JPEG blobs for A
    const uploadedA = {}
    for (const idx of [0, 2]) {
      const slot = draft.uploadUrls[idx]
      const putRes = await fetch(`${srv.baseUrl}${slot.uploadUrl}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'image/jpeg' },
        body: FAKE_JPEG,
      })
      assert.equal(putRes.status, 200)
      uploadedA[idx] = slot.publicUrl
    }

    // 4. Publish A's session -> waiting_b
    const pubRes = await fetch(`${srv.baseUrl}/api/sessions/${draft.id}/publish`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ cells: uploadedA }),
    })
    assert.equal(pubRes.status, 200)
    const pubJson = await pubRes.json()
    assert.equal(pubJson.status, 'waiting_b')
    const published = await fetch(`${srv.baseUrl}/api/sessions/${draft.id}`)
    assert.equal(published.status, 200)
    assert.equal((await published.json()).countdown, 0)
    const invite = await fetch(`${srv.baseUrl}/api/sessions/${draft.id}`).then(r => r.json())
    assert.deepEqual(invite.posePlan, posePlan)

    // 5. Verify uploaded image serves with CORS headers for Canvas
    const imgRes = await fetch(`${srv.baseUrl}${uploadedA[0]}`)
    assert.equal(imgRes.status, 200)
    assert.equal(imgRes.headers.get('content-type'), 'image/jpeg')
    assert.equal(imgRes.headers.get('access-control-allow-origin'), '*')

    // 6. Person A watches session via Socket.io
    const watcher = clientIo(srv.baseUrl, { transports: ['websocket'] })
    await new Promise((resolve) => watcher.on('connect', resolve))
    watcher.emit('relay:watch', draft.id)
    const completedPromise = new Promise((resolve) => {
      watcher.on('relay:completed', resolve)
    })

    // 7. Person B1 requests upload slots and completes session
    const b1Prep = await fetch(`${srv.baseUrl}/api/sessions/${draft.id}/b-uploads`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ contentType: 'image/jpeg' }),
    }).then((r) => r.json())
    assert.deepEqual(b1Prep.bCells, [1, 3])

    const uploadedB1 = {}
    for (const idx of b1Prep.bCells) {
      const slot = b1Prep.uploadUrls[idx]
      await fetch(`${srv.baseUrl}${slot.uploadUrl}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'image/jpeg' },
        body: FAKE_JPEG,
      })
      uploadedB1[idx] = slot.publicUrl
    }

    const comp1 = await fetch(`${srv.baseUrl}/api/sessions/${draft.id}/complete`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ cells: uploadedB1 }),
    }).then((r) => r.json())

    assert.equal(comp1.forked, false)
    assert.equal(comp1.session.status, 'completed')

    const socketNotified = await completedPromise
    assert.equal(socketNotified.id, draft.id)
    assert.equal(socketNotified.status, 'completed')
    watcher.disconnect()

    // 8. Concurrent Person B2 completes the same session -> auto-forks!
    const b2Prep = await fetch(`${srv.baseUrl}/api/sessions/${draft.id}/b-uploads`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ contentType: 'image/jpeg' }),
    }).then((r) => r.json())

    const uploadedB2 = {}
    for (const idx of b2Prep.bCells) {
      const slot = b2Prep.uploadUrls[idx]
      await fetch(`${srv.baseUrl}${slot.uploadUrl}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'image/jpeg' },
        body: FAKE_JPEG,
      })
      uploadedB2[idx] = slot.publicUrl
    }

    const comp2 = await fetch(`${srv.baseUrl}/api/sessions/${draft.id}/complete`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ cells: uploadedB2 }),
    }).then((r) => r.json())

    assert.equal(comp2.forked, true)
    assert.notEqual(comp2.session.id, draft.id)
    assert.equal(comp2.session.forkedFrom, draft.id)
    assert.equal(comp2.session.cells[0], uploadedA[0])
    assert.equal(comp2.session.cells[1], uploadedB2[1])

    // Verify original session still holds B1's shots untouched
    const orig = await fetch(`${srv.baseUrl}/api/sessions/${draft.id}`).then((r) => r.json())
    assert.equal(orig.cells[1], uploadedB1[1])
  } finally {
    await srv.close()
  }
})

test('Live WebRTC room signaling & capture sync between host and guest sockets', async () => {
  const srv = await startTestServer()
  const options = { transports: ['websocket'], auth: { binaryLivePhotos: true } }
  const host = clientIo(srv.baseUrl, options)
  const guest = clientIo(srv.baseUrl, options)
  try {
    await Promise.all([
      new Promise((r) => host.on('connect', r)),
      new Promise((r) => guest.on('connect', r)),
    ])

    const created = await new Promise((resolve) => {
      host.emit('live:create', { layoutId: '2x2', frameId: 'classic-white', countdown: 0, cellOwners: ['host', 'guest', 'host', 'guest'], posePlan }, resolve)
    })
    assert.equal(created.ok, true)
    assert.equal(created.roomId.length, 6)
    assert.equal(created.settings.liveStyle, 'alternating')
    assert.equal(created.settings.editorRole, 'host')
    assert.equal(created.settings.countdown, 0)

    const peerJoinedPromise = new Promise((resolve) => host.on('live:peer-joined', resolve))
    const joined = await new Promise((resolve) => {
      guest.emit('live:join', { roomId: created.roomId }, resolve)
    })
    assert.equal(joined.ok, true)
    assert.equal(joined.role, 'guest')
    assert.equal(joined.settings.countdown, 0)
    assert.deepEqual(joined.settings.posePlan, posePlan)
    const joinedEv = await peerJoinedPromise
    assert.equal(joinedEv.role, 'guest')

    // Settings sync: editorRole update
    const settingsPromise = new Promise((resolve) => guest.on('live:settings-updated', resolve))
    host.emit('live:update-settings', {
      roomId: created.roomId,
      settings: { editorRole: 'guest', posePlan: [{ cells: [0, 1], images: ['pose-24'] }, posePlan[1]] },
    })
    const updatedSettings = await settingsPromise
    assert.equal(updatedSettings.editorRole, 'guest')
    assert.equal(updatedSettings.countdown, 0)
    assert.deepEqual(updatedSettings.posePlan[0].images, ['pose-24'])

    for (const countdown of [3, 0, 5, 10]) {
      const nextSettings = new Promise((resolve) => guest.once('live:settings-updated', resolve))
      host.emit('live:update-settings', { roomId: created.roomId, settings: { countdown } })
      assert.equal((await nextSettings).countdown, countdown)
    }

    // Voice / media state sync
    const mediaStatePromise = new Promise((resolve) => host.once('live:peer-media-state', resolve))
    guest.emit('live:media-state', {
      roomId: created.roomId,
      micEnabled: false,
      camEnabled: true,
    })
    const mediaEv = await mediaStatePromise
    assert.equal(mediaEv.role, 'guest')
    assert.equal(mediaEv.micEnabled, false)
    assert.equal(mediaEv.mirrorVideo, true)

    const rearCameraPromise = new Promise((resolve) => host.once('live:peer-media-state', resolve))
    guest.emit('live:media-state', { roomId: created.roomId, micEnabled: false, mirrorVideo: false })
    assert.equal((await rearCameraPromise).mirrorVideo, false)

    // Editor start + sync + complete broadcast
    const hostEditStart = new Promise((resolve) => host.on('live:editor-started', resolve))
    const guestEditStart = new Promise((resolve) => guest.on('live:editor-started', resolve))
    host.emit('live:editor-start', { roomId: created.roomId })
    const [hEdit, gEdit] = await Promise.all([hostEditStart, guestEditStart])
    assert.equal(hEdit.editorRole, 'guest')
    assert.equal(gEdit.editorRole, 'guest')

    const syncPromise = new Promise((resolve) => host.on('live:editor-synced', resolve))
    guest.emit('live:editor-sync', {
      roomId: created.roomId,
      frameId: 'kodak-film',
      filterId: 'vintage',
      caption: 'CHẠM TEST',
      order: [0, 1, 2, 3],
    })
    const synced = await syncPromise
    assert.equal(synced.frameId, 'kodak-film')
    assert.equal(synced.caption, 'CHẠM TEST')

    const hostComp = new Promise((resolve) => host.on('live:editor-completed', resolve))
    const guestComp = new Promise((resolve) => guest.on('live:editor-completed', resolve))
    guest.emit('live:editor-complete', {
      roomId: created.roomId,
      frameId: 'kodak-film',
      filterId: 'vintage',
      caption: 'CHẠM TEST',
      order: [0, 1, 2, 3],
      dateText: '11/12/2026',
    })
    const [hComp, gComp] = await Promise.all([hostComp, guestComp])
    assert.equal(hComp.frameId, 'kodak-film')
    assert.equal(gComp.dateText, '11/12/2026')

    // Signal exchange
    const signalPromise = new Promise((resolve) => guest.on('live:signal', resolve))
    host.emit('live:signal', { roomId: created.roomId, payload: { type: 'offer', sdp: 'v=0...' } })
    const sig = await signalPromise
    assert.equal(sig.payload.type, 'offer')

    // Volatile preview-frame relay
    const previewPromise = new Promise((resolve) => guest.on('live:peer-preview-frame', resolve))
    host.emit('live:preview-frame', { roomId: created.roomId, frame: 'data:image/jpeg;base64,abc' })
    const previewEv = await previewPromise
    assert.equal(previewEv.frame, 'data:image/jpeg;base64,abc')

    // Swap turn positions between cells
    const swapPromise = new Promise((resolve) => guest.on('live:cells-swapped', resolve))
    const swappedPoses = new Promise(resolve => guest.once('live:settings-updated', resolve))
    const nextOwners = ['guest', 'host', 'host', 'guest']
    host.emit('live:swap-cells', {
      roomId: created.roomId,
      from: 0,
      to: 1,
      cellOwners: nextOwners,
    })
    const swapped = await swapPromise
    assert.equal(swapped.from, 0)
    assert.equal(swapped.to, 1)
    assert.deepEqual(swapped.cellOwners, nextOwners)
    assert.deepEqual((await swappedPoses).posePlan[0], { cells: [1, 0], images: ['pose-24'] })

    // Capture trigger sync
    const hostTrig = new Promise((resolve) => host.once('live:capture-state', resolve))
    const guestTrig = new Promise((resolve) => guest.once('live:capture-state', resolve))
    const { roomId } = created
    const previous = await host.emitWithAck('live:get-capture', { roomId })
    assert.equal((await host.emitWithAck('live:start-capture', { roomId, cellIndex: 0, revision: previous.revision })).ok, true)
    const [hData, gData] = await Promise.all([hostTrig, guestTrig])
    assert.equal(hData.step.cellIndex, 0)
    assert.equal(hData.step.countdown, 10)
    assert.deepEqual(hData.step.roles, ['guest'])
    assert.deepEqual(hData, gData)
    const shot = { roomId, cellIndex: 0, captureId: hData.step.id, jpeg: FAKE_JPEG }
    assert.equal((await host.emitWithAck('live:shot-ready', shot)).ok, false)
    const preview = new Promise(resolve => host.once('live:shot-preview', resolve))
    const frame = 'data:image/jpeg;base64,' + FAKE_JPEG.toString('base64')
    guest.emit('live:shot-preview', { roomId, cellIndex: 0, captureId: shot.captureId, frame })
    assert.deepEqual(await preview, { roomId, cellIndex: 0, captureId: shot.captureId, role: 'guest', frame })
    assert.deepEqual((await host.emitWithAck('live:get-capture', { roomId })).photos, {})
    const committed = new Promise(resolve => host.once('live:capture-jpeg', resolve))
    const own = new Promise(resolve => guest.once('live:capture-own', resolve))
    assert.equal((await guest.emitWithAck('live:shot-ready', shot)).ok, true)
    assert.deepEqual((await committed).photos[0], FAKE_JPEG)
    const receipt = await own
    assert.equal(receipt.captureId, shot.captureId)
    assert.deepEqual(receipt.photos, {})
    assert.equal((await host.emitWithAck('live:get-capture', { roomId })).photos[0], frame)
    const retaken = new Promise(resolve => host.once('live:capture-state', resolve))
    assert.equal((await guest.emitWithAck('live:retake', { roomId, cellIndex: 0, revision: hData.revision + 1 })).ok, true)
    assert.equal((await retaken).photos[0], null)

    // ICE server discovery endpoint
    const iceRes = await fetch(`${srv.baseUrl}/api/ice-servers`)
    assert.equal(iceRes.status, 200)
    const iceBody = await iceRes.json()
    assert.equal(Array.isArray(iceBody.iceServers), true)
    assert.equal(iceBody.iceServers.length > 0, true)
    assert.equal(typeof iceBody.hasTurn, 'boolean')

    // Explicit leave room notifies peer immediately
    const peerLeftPromise = new Promise((resolve) => host.on('live:peer-left', resolve))
    const leaveAck = await new Promise((resolve) => guest.emit('live:leave', resolve))
    assert.equal(leaveAck.ok, true)
    const leftEv = await peerLeftPromise
    assert.equal(leftEv.role, 'guest')
  } finally {
    host.disconnect()
    guest.disconnect()
    await srv.close()
  }
})

test('Live split capture restores late photos and rejects uploads from canceled or reset takes', { timeout: 15000 }, async () => {
  const srv = await startTestServer()
  const clients = []
  const connect = async () => {
    const socket = clientIo(srv.baseUrl, { transports: ['websocket'], forceNew: true })
    clients.push(socket)
    await new Promise(resolve => socket.once('connect', resolve))
    return socket
  }
  try {
    const host = await connect()
    let guest = await connect()
    const { roomId } = await host.emitWithAck('live:create', { layoutId: '2x1', liveStyle: 'split', countdown: 0 })
    const { resumeToken } = await guest.emitWithAck('live:join', { roomId })
    const snapshot = () => host.emitWithAck('live:get-capture', { roomId })
    const start = async () => {
      const { revision } = await snapshot()
      assert.equal((await host.emitWithAck('live:start-capture', { roomId, revision })).ok, true)
      return (await snapshot()).step
    }
    const photo = (step, suffix) => ({
      roomId, captureId: step.id, cellIndex: step.cellIndex, dataUrl: `data:image/jpeg;base64,${suffix}`,
    })
    const resumeGuest = async () => {
      guest = await connect()
      return guest.emitWithAck('live:join', { roomId, resumeToken })
    }
    const disconnectGuest = async () => {
      const left = new Promise(resolve => host.once('live:peer-left', resolve))
      guest.disconnect()
      await left
    }

    const aborted = await start()
    assert.equal((await guest.emitWithAck('live:cancel-capture', { roomId, captureId: aborted.id })).ok, true)
    assert.equal((await snapshot()).step, null)
    assert.equal((await host.emitWithAck('live:shot-ready', photo(aborted, 'old'))).ok, false)

    const first = await start()
    assert.equal(first.cellIndex, 0)
    assert.notEqual(first.id, aborted.id)
    const firstHostPhoto = photo(first, 'host')
    assert.equal((await host.emitWithAck('live:shot-ready', firstHostPhoto)).ok, true)
    assert.deepEqual((await snapshot()).photos, {})
    await disconnectGuest()
    await new Promise(resolve => setTimeout(resolve, 6000))
    const rejoined = await resumeGuest()
    assert.deepEqual(rejoined.capture.step.received, ['host'])
    const firstGuestPhoto = photo(first, 'guest')
    assert.equal((await guest.emitWithAck('live:shot-ready', firstGuestPhoto)).ok, true)
    const continued = await snapshot()
    assert.equal(continued.step.cellIndex, 1)
    assert.deepEqual(continued.photos[0], { host: firstHostPhoto.dataUrl, guest: firstGuestPhoto.dataUrl })

    assert.equal((await host.emitWithAck('live:shot-ready', photo(continued.step, 'half'))).ok, true)
    await disconnectGuest()
    assert.equal((await host.emitWithAck('live:cancel-capture', { roomId, captureId: continued.step.id })).ok, true)
    const canceled = await snapshot()
    assert.equal(canceled.step, null)
    assert.deepEqual(canceled.photos, continued.photos)
    assert.equal((await host.emitWithAck('live:retake', { roomId, revision: canceled.revision })).ok, true)
    assert.deepEqual((await resumeGuest()).capture.photos, {})
    assert.equal((await guest.emitWithAck('live:shot-ready', photo(continued.step, 'late'))).ok, false)
    const restarted = await start()
    assert.equal(restarted.cellIndex, 0)
    assert.notEqual(restarted.id, continued.step.id)
  } finally {
    for (const socket of clients) socket.disconnect()
    await srv.close()
  }
})

test('Live reload restores reserved host and guest seats until explicit leave', { timeout: 10000 }, async () => {
  const srv = await startTestServer()
  const clients = []
  async function connect(mediaSession) {
    const socket = clientIo(srv.baseUrl, { transports: ['websocket'], forceNew: true, auth: { mediaSession } })
    clients.push(socket)
    await new Promise(resolve => socket.once('connect', resolve))
    return socket
  }
  try {
    const host = await connect()
    const { roomId, resumeToken: hostToken } = await host.emitWithAck('live:create', { countdown: 0 })
    host.disconnect()
    const newHost = await connect('host-page')
    const resumed = await newHost.emitWithAck('live:join', { roomId, resumeToken: hostToken })
    assert.equal(resumed.role, 'host')
    assert.equal(resumed.hasPeer, false)
    assert.equal(resumed.settings.countdown, 0)

    const guest = await connect('guest-page')
    const joined = await guest.emitWithAck('live:join', { roomId })
    assert.equal(joined.hasPeer, true)
    assert.equal(joined.peerMediaSession, 'host-page')
    assert.notEqual(joined.resumeToken, hostToken)
    const departed = new Promise(resolve => newHost.once('live:peer-left', resolve))
    guest.disconnect()
    assert.deepEqual(await departed, { role: 'guest', temporary: true })
    const newGuest = await connect('guest-page')
    assert.equal((await newGuest.emitWithAck('live:join', { roomId })).ok, false)
    assert.equal((await newGuest.emitWithAck('live:join', { roomId, resumeToken: 'invalid' })).ok, false)
    const peerResumed = new Promise(resolve => newHost.once('live:peer-joined', resolve))
    assert.equal((await newGuest.emitWithAck('live:join', { roomId, resumeToken: joined.resumeToken })).role, 'guest')
    assert.equal((await peerResumed).mediaSession, 'guest-page')

    // A reload can reach the server before the old transport closes.
    const latestHost = await connect('reloaded-host-page')
    const peerReloaded = new Promise(resolve => newGuest.once('live:peer-joined', resolve))
    const takeover = await latestHost.emitWithAck('live:join', { roomId, resumeToken: hostToken })
    assert.equal(takeover.role, 'host')
    assert.equal(takeover.hasPeer, true)
    assert.equal(takeover.peerMediaSession, 'guest-page')
    assert.equal((await peerReloaded).mediaSession, 'reloaded-host-page')
    await newGuest.emitWithAck('live:leave')
    assert.equal((await newGuest.emitWithAck('live:join', { roomId, resumeToken: joined.resumeToken })).ok, false)
    assert.equal((await newGuest.emitWithAck('live:join', { roomId })).hasPeer, true)
    await newGuest.emitWithAck('live:leave')
    await latestHost.emitWithAck('live:leave')
    assert.equal((await newGuest.emitWithAck('live:join', { roomId, resumeToken: hostToken })).ok, false)
  } finally {
    for (const socket of clients) socket.disconnect()
    await srv.close()
  }
})

test('validPosePlan accepts pose-25 through pose-36 and rejects pose-37', () => {
  assert.equal(
    validPosePlan(
      [
        { cells: [0], images: ['pose-25'] },
        { cells: [1], images: ['pose-30'] },
        { cells: [2], images: ['pose-36'] },
      ],
      3,
    ),
    true,
  )
  assert.equal(validPosePlan([{ cells: [0], images: ['pose-37'] }], 1), false)
})

test('server rejects spoofed non-image upload signature with HTTP 400', async () => {
  const srv = await startTestServer()
  try {
    const draftRes = await fetch(`${srv.baseUrl}/api/sessions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        layoutId: '2x1',
        cols: 1,
        rows: 2,
        totalCells: 2,
        aCells: [0],
        contentType: 'image/jpeg',
      }),
    })
    assert.equal(draftRes.status, 201)
    const draft = await draftRes.json()
    const putRes = await fetch(`${srv.baseUrl}${draft.uploadUrls[0].uploadUrl}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'image/jpeg' },
      body: Buffer.from('not-a-real-jpeg-file-content-123456'),
    })
    assert.equal(putRes.status, 400)
  } finally {
    await srv.close()
  }
})

test('server returns HTTP 429 when session creation rate limit is exceeded', async () => {
  const srv = await startTestServer({
    rateLimits: {
      sessionCreate: { windowMs: 60_000, max: 2 },
    },
  })
  try {
    const payload = JSON.stringify({
      layoutId: '2x1',
      cols: 1,
      rows: 2,
      totalCells: 2,
      aCells: [0],
      contentType: 'image/jpeg',
    })
    const opts = { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: payload }
    assert.equal((await fetch(`${srv.baseUrl}/api/sessions`, opts)).status, 201)
    assert.equal((await fetch(`${srv.baseUrl}/api/sessions`, opts)).status, 201)
    const blocked = await fetch(`${srv.baseUrl}/api/sessions`, opts)
    assert.equal(blocked.status, 429)
    assert.ok(blocked.headers.get('retry-after'))
  } finally {
    await srv.close()
  }
})

test('attachSocketServer rejects connection when requireRedis is true without Redis', async () => {
  const httpServer = createServer()
  const bundle = attachSocketServer(httpServer, { requireRedis: true })
  await new Promise((resolve) => httpServer.listen(0, '127.0.0.1', resolve))
  const port = httpServer.address().port
  const socket = clientIo(`http://127.0.0.1:${port}`, {
    transports: ['websocket'],
    reconnection: false,
  })
  try {
    const err = await new Promise((resolve) => {
      socket.once('connect_error', resolve)
    })
    assert.match(err.message, /Redis/i)
  } finally {
    socket.disconnect()
    await bundle.io.close()
  }
})

const FAKE_PNG = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
  0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
])
const FAKE_MP4 = Buffer.from([
  0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70, 0x6d, 0x70, 0x34, 0x32, 0x00, 0x00, 0x00, 0x00,
  0x6d, 0x70, 0x34, 0x32,
])

test('QR exports API uploads and serves PNG strip + MP4 BTS video', async () => {
  const srv = await startTestServer()
  try {
    const createRes = await fetch(`${srv.baseUrl}/api/exports`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ hasVideo: true, videoContentType: 'video/mp4' }),
    })
    assert.equal(createRes.status, 201)
    const created = await createRes.json()
    assert.ok(created.uploadUrls.image?.uploadUrl)
    assert.ok(created.uploadUrls.video?.uploadUrl)

    const imgPut = await fetch(`${srv.baseUrl}${created.uploadUrls.image.uploadUrl}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'image/png' },
      body: FAKE_PNG,
    })
    assert.equal(imgPut.status, 200)

    const vidPut = await fetch(`${srv.baseUrl}${created.uploadUrls.video.uploadUrl}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'video/mp4' },
      body: FAKE_MP4,
    })
    assert.equal(vidPut.status, 200)

    const pubRes = await fetch(`${srv.baseUrl}/api/exports/${created.id}/publish`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        imageUrl: created.uploadUrls.image.publicUrl,
        videoUrl: created.uploadUrls.video.publicUrl,
      }),
    })
    assert.equal(pubRes.status, 200)

    const fetched = await fetch(`${srv.baseUrl}/api/exports/${created.id}`).then((r) => r.json())
    assert.equal(fetched.status, 'ready')
    assert.equal(fetched.videoExt, 'mp4')

    const servedImg = await fetch(`${srv.baseUrl}${fetched.imageUrl}`)
    assert.equal(servedImg.headers.get('content-type'), 'image/png')
    const servedVid = await fetch(`${srv.baseUrl}${fetched.videoUrl}`)
    assert.equal(servedVid.headers.get('content-type'), 'video/mp4')
  } finally {
    await srv.close()
  }
})

test('Live room supports in-room layout switching, resets captures, and rejects invalid or mid-capture changes', { timeout: 10000 }, async () => {
  const srv = await startTestServer()
  const host = clientIo(srv.baseUrl, { transports: ['websocket'], forceNew: true })
  const guest = clientIo(srv.baseUrl, { transports: ['websocket'], forceNew: true })
  try {
    await Promise.all([
      new Promise((resolve) => host.once('connect', resolve)),
      new Promise((resolve) => guest.once('connect', resolve)),
    ])

    const created = await host.emitWithAck('live:create', {
      layoutId: '1x4',
      countdown: 0,
      liveStyle: 'alternating',
      cellOwners: ['host', 'guest', 'host', 'guest'],
    })
    assert.equal(created.ok, true)
    const { roomId } = created

    const joined = await guest.emitWithAck('live:join', { roomId })
    assert.equal(joined.ok, true)

    // Host captures cell 0
    const snap0 = await host.emitWithAck('live:get-capture', { roomId })
    const startHostP = new Promise((resolve) => host.once('live:capture-state', resolve))
    const startGuestP = new Promise((resolve) => guest.once('live:capture-state', resolve))
    assert.equal((await host.emitWithAck('live:start-capture', { roomId, cellIndex: 0, revision: snap0.revision })).ok, true)
    const [started] = await Promise.all([startHostP, startGuestP])
    const committedP = new Promise((resolve) => guest.once('live:capture-state', resolve))
    assert.equal(
      (await host.emitWithAck('live:shot-ready', {
        roomId,
        cellIndex: 0,
        captureId: started.step.id,
        jpeg: FAKE_JPEG,
      })).ok,
      true,
    )
    const committed = await committedP
    assert.ok(committed.photos[0])

    // Guest switches layout to 2x3; both Host and Guest receive canonical settings and reset capture state
    const hostSettingsP = new Promise((resolve) => host.once('live:settings-updated', resolve))
    const guestSettingsP = new Promise((resolve) => guest.once('live:settings-updated', resolve))
    const hostResetP = new Promise((resolve) => host.once('live:capture-state', resolve))
    const guestResetP = new Promise((resolve) => guest.once('live:capture-state', resolve))

    const switchAck = await guest.emitWithAck('live:update-settings', {
      roomId,
      settings: {
        layoutId: '2x3',
        cellOwners: ['host', 'guest', 'host', 'guest', 'host', 'guest'],
      },
    })
    assert.equal(switchAck.ok, true)

    const [hostSettings, guestSettings, hostReset, guestReset] = await Promise.all([
      hostSettingsP,
      guestSettingsP,
      hostResetP,
      guestResetP,
    ])
    assert.equal(hostSettings.layoutId, '2x3')
    assert.equal(guestSettings.layoutId, '2x3')
    assert.equal(hostSettings.cellOwners.length, 6)
    assert.equal(guestSettings.cellOwners.length, 6)
    assert.equal(hostReset.reset, true)
    assert.equal(guestReset.reset, true)
    assert.deepEqual(hostReset.photos, {})
    assert.deepEqual(guestReset.photos, {})

    // Invalid layoutId is rejected
    const invalidAck = await host.emitWithAck('live:update-settings', {
      roomId,
      settings: { layoutId: '99x99' },
    })
    assert.equal(invalidAck.ok, false)

    // Layout switch while capture is active is rejected
    const snapAfterReset = await host.emitWithAck('live:get-capture', { roomId })
    assert.equal(
      (await host.emitWithAck('live:start-capture', { roomId, cellIndex: 0, revision: snapAfterReset.revision })).ok,
      true,
    )
    const midCaptureAck = await guest.emitWithAck('live:update-settings', {
      roomId,
      settings: { layoutId: '2x2' },
    })
    assert.equal(midCaptureAck.ok, false)
  } finally {
    host.disconnect()
    guest.disconnect()
    await srv.close()
  }
})
