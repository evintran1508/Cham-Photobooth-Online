import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { io as clientIo } from 'socket.io-client'
import { createPhotoboothServer } from '../server/index.mjs'

const EVENTS = [
  'relay:watch',
  'live:signal',
  'live:preview-frame',
  'live:media-state',
  'live:editor-sync',
  'live:editor-complete',
  'live:return-to-booth',
  'live:shot-preview',
  'live:editor-start',
  'live:swap-cells',
]

test('Live events without a valid payload do not take the server down', async () => {
  const tmpRoot = await mkdtemp(path.join(os.tmpdir(), 'photobooth-test-'))
  const srv = createPhotoboothServer({
    dataDir: path.join(tmpRoot, 'data'),
    uploadsDir: path.join(tmpRoot, 'uploads'),
    forceLocal: true,
  })
  await new Promise((resolve) => srv.httpServer.listen(0, '127.0.0.1', resolve))
  const socket = clientIo(`http://127.0.0.1:${srv.httpServer.address().port}`, {
    transports: ['websocket'],
    forceNew: true,
  })
  try {
    await new Promise((resolve) => socket.once('connect', resolve))
    for (const event of EVENTS) {
      socket.emit(event)
      socket.emit(event, null)
      socket.emit(event, { roomId: { toString: 1, valueOf: 1 } })
    }
    const reply = await socket.timeout(2000).emitWithAck('live:sync-time')
    assert.equal(typeof reply.serverTime, 'number')
  } finally {
    socket.disconnect()
    await srv.close()
    await rm(tmpRoot, { recursive: true, force: true })
  }
})
