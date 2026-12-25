import assert from 'node:assert/strict'
import { request } from 'node:http'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { createPhotoboothServer } from '../server/index.mjs'

test('invalid requests get a 400 and the server keeps running', async (t) => {
  const tmpRoot = path.join(os.tmpdir(), 'photobooth-invalid-requests')
  const srv = createPhotoboothServer({
    dataDir: path.join(tmpRoot, 'data'),
    uploadsDir: path.join(tmpRoot, 'uploads'),
    forceLocal: true,
    enableCleanupTimer: false,
  })
  await new Promise((resolve) => srv.httpServer.listen(0, '127.0.0.1', resolve))
  t.after(() => srv.close())
  const { port } = srv.httpServer.address()

  const send = (method, url, body) =>
    new Promise((resolve, reject) => {
      const req = request({ host: '127.0.0.1', port, method, path: url, agent: false, timeout: 2000 }, (res) => {
        res.resume()
        resolve(res.statusCode)
      })
      req.on('timeout', () => req.destroy(new Error('No answer')))
      req.on('error', reject)
      req.end(body)
    })

  assert.equal(await send('GET', '//'), 400)
  assert.equal(await send('POST', '/api/sessions', 'null'), 400)
  assert.equal(await send('POST', '/api/sessions', '{'), 400)
  assert.equal(await send('GET', '/api/health'), 200)
})
