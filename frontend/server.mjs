/**
 * Servidor HTTPS que ejecuta la app de Next.js.
 *
 * next start no sirve HTTPS, así que este servidor carga el certificado,
 * termina TLS y entrega cada petición a Next.js. Las conexiones WebSocket
 * a /ws (wss:// desde el navegador) se reenvían a Fastify con http-proxy.
 * Comprueba antes las variables obligatorias y se cierra limpio con
 * docker compose down.
 */

import { readFileSync } from 'node:fs';
import { createServer } from 'node:https';
import next from 'next';
import httpProxy from 'http-proxy';

const REQUIRED_ENV = ['HTTPS_CERT_PATH', 'HTTPS_KEY_PATH', 'INTERNAL_API_URL'];
const missing = REQUIRED_ENV.filter((name) => !process.env[name]);
if (missing.length > 0) {
  console.error(`[server] Missing required environment variables: ${missing.join(', ')}`);
  process.exit(1);
}

const host = process.env.HOST ?? '0.0.0.0';
const port = Number(process.env.PORT ?? 3000);

let tls;
try {
  tls = {
    cert: readFileSync(process.env.HTTPS_CERT_PATH),
    key: readFileSync(process.env.HTTPS_KEY_PATH)
  };
} catch (error) {
  console.error(`[server] Cannot read the TLS certificate or key: ${error.message}`);
  process.exit(1);
}

const app = next({ dev: false, hostname: host, port });
const handle = app.getRequestHandler();
await app.prepare();

const server = createServer(tls, (req, res) => handle(req, res));

const wsProxy = httpProxy.createProxyServer({ target: process.env.INTERNAL_API_URL, ws: true });
wsProxy.on('error', (error, req, socket) => {
  console.error(`[server] WebSocket proxy error on ${req.url}: ${error.message}`);
  socket.destroy();
});

// Conexiones WebSocket abiertas: server.close() no las cierra y esperaría
// a que terminen solas, así que se cortan a mano al apagar.
const wsSockets = new Set();

server.on('upgrade', (req, socket, head) => {
  if (req.url === '/ws' || req.url.startsWith('/ws?')) {
    wsSockets.add(socket);
    socket.once('close', () => wsSockets.delete(socket));
    wsProxy.ws(req, socket, head);
    return;
  }
  socket.destroy();
});

server.listen(port, host, () => {
  console.log(`[server] HTTPS ready on https://${host}:${port} (API proxied to ${process.env.INTERNAL_API_URL})`);
});

for (const signal of ['SIGTERM', 'SIGINT']) {
  process.on(signal, () => {
    server.close(() => process.exit(0));
    // El navegador lo ve como un corte y reconecta solo (useBoardSocket).
    for (const socket of wsSockets) socket.destroy();
  });
}
