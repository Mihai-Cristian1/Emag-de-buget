import http from 'node:http';
import { createApp } from './app';
import { loadConfig } from './config/env';
import { closeContext, createContext } from './context';
import { createRealtimeServer } from './realtime/socket';

const config = loadConfig();
const context = createContext(config);
const app = createApp(context);
const httpServer = http.createServer(app);
const io = createRealtimeServer(httpServer, {
  frontendOrigin: config.frontendOrigin,
});

httpServer.listen(config.port, config.host, () => {
  console.log(`[api] The One Stop Shop API listening on http://${config.host}:${config.port}`);
});

let shuttingDown = false;
function shutdown(): void {
  if (shuttingDown) {
    return;
  }
  shuttingDown = true;

  io.close();
  httpServer.close(() => {
    closeContext(context);
    process.exit(0);
  });
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
