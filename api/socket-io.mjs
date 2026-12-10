import { createServer } from 'node:http'
import { attachSocketServer } from '../server/socketServer.mjs'

const SOCKET_PATH = '/api/socket-io/socket.io'

const server = createServer((req, res) => {
  if (req.url && req.url.startsWith(SOCKET_PATH)) return
  res.statusCode = 200
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.end(JSON.stringify({ ok: true, socketPath: SOCKET_PATH }))
})

attachSocketServer(server, { path: SOCKET_PATH })

export default server
