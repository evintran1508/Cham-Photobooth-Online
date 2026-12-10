import { createPhotoboothServer } from '../server/index.mjs'

const app = createPhotoboothServer({
  attachSocket: false,
  serveStatic: false,
  enableCleanupTimer: false,
})

export default app.httpServer
