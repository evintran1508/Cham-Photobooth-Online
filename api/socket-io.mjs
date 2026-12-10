import { createServer } from 'node:http'
import { attachSocketServer } from '../server/socketServer.mjs'

const server = createServer()
attachSocketServer(server)

export default server
