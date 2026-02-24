import { io } from 'socket.io-client';

const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || 'http://localhost:4000';

export function createSocket({ query = {} } = {}) {
  return io(SOCKET_URL, {
    autoConnect: false,
    transports: ['websocket'],
    query
  });
}
