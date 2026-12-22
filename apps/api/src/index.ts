import { createApp } from './app.js';
import { env } from './config/env.js';
import { prisma } from './db/client.js';

const app = createApp({
  corsOrigin: env.CORS_ORIGIN,
  checkDatabase: async () => {
    await prisma.$queryRaw`SELECT 1`;
  },
});

const server = app.listen(env.API_PORT, '0.0.0.0', () => {
  console.info(`WorkshopOS API listening on port ${env.API_PORT}`);
});

async function shutdown(signal: string) {
  console.info(`Received ${signal}; shutting down.`);
  server.close(async (error) => {
    if (error) {
      console.error('HTTP server shutdown failed', error);
      process.exitCode = 1;
    }
    await prisma.$disconnect();
  });
}

process.once('SIGINT', () => void shutdown('SIGINT'));
process.once('SIGTERM', () => void shutdown('SIGTERM'));
