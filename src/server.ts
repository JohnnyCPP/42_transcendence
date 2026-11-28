import { buildApp } from './app.js';
import { env } from './config/env.js';

const app = await buildApp();

await app.listen({
  host: env.HOST,
  port: env.PORT
});


// docker compose stop/down manda SIGTERM; Ctrl+C en local, SIGINT. app.close()
// cierra los WebSockets con 1001 y lanza los hooks onClose (prisma.$disconnect).
// Con once, una segunda señal sale ya con el comportamiento por defecto.
for (const signal of ['SIGTERM', 'SIGINT'] as const) {
  process.once(signal, async () => {
    app.log.info({ signal }, 'shutting down');
    await app.close();
    process.exit(0);
  });
}
