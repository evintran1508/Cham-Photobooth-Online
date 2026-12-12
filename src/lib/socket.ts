import { io, type Socket } from 'socket.io-client'

export function createSocket(): Socket {
  const url = import.meta.env.VITE_SOCKET_URL || undefined
  const onVercel = import.meta.env.IS_VERCEL && !url
  const path = import.meta.env.VITE_SOCKET_PATH || (onVercel ? '/api/socket-io' : '/socket.io')
  const transports = onVercel ? ['websocket'] : ['websocket', 'polling']

  return io(url, {
    auth: { binaryLivePhotos: true },
    path,
    transports,
    addTrailingSlash: !onVercel,
  })
}
