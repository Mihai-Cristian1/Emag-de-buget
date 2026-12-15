import type { Server as HttpServer } from 'node:http';
import { Server } from 'socket.io';

export interface RealtimeOptions {
  frontendOrigin: string;
}

export function createRealtimeServer(
  httpServer: HttpServer,
  options: RealtimeOptions,
): Server {
  return new Server(httpServer, {
    cors: {
      origin: options.frontendOrigin,
      methods: ['GET', 'POST'],
    },
  });
}
