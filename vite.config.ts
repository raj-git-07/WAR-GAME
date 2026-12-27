import { defineConfig, type Plugin } from 'vite';
import { WebSocketServer } from 'ws';
// @ts-expect-error ESM JS module shared with standalone node relay
import { attachMultiplayerRelay } from './server/mp-server.mjs';

function operationThunderMpPlugin(): Plugin {
  return {
    name: 'operation-thunder-mp-ws',
    configureServer(server) {
      if (!server.httpServer) return;
      const wss = new WebSocketServer({ noServer: true });
      attachMultiplayerRelay(wss);
      server.httpServer.on('upgrade', (req, socket, head) => {
        if (req.url && req.url.startsWith('/ws')) {
          wss.handleUpgrade(req, socket, head, (ws) => {
            wss.emit('connection', ws, req);
          });
        }
      });
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [operationThunderMpPlugin()],
  server: {
    host: true,
    port: 5175,
    open: false,
  },
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 900,
  },
});
