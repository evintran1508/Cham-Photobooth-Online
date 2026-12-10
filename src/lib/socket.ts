import { io, type Socket } from 'socket.io-client'

export function createSocket(): Socket {
  const url = import.meta.env.VITE_SOCKET_URL || undefined
  const path =
    import.meta.env.VITE_SOCKET_PATH ||
    (import.meta.env.PROD ? '/api/socket-io/socket.io' : '/socket.io')
  const transports = import.meta.env.PROD ? ['websocket'] : ['websocket', 'polling']

  return io(url, {
    path,
    transports,
  })
}
