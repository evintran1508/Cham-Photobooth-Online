import { createServer } from 'node:http'
import { attachSocketServer } from '../server/socketServer.mjs'
import { getRedis } from '../server/redis.mjs'

const server = createServer()
attachSocketServer(server, {
  path: '/api/socket-io',
  addTrailingSlash: false,
  redis: getRedis(),
  requireRedis: process.env.VERCEL_ENV === 'production',
})

export default server
