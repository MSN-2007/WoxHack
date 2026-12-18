import http from 'node:http';
import os from 'node:os';
import { env } from './config/env';
import { createApp } from './app';
import { initSockets } from './sockets';
import { startScheduler } from './services/scheduler';
import { prisma } from './prisma/client';
import { logger } from './utils/logger';

function lanAddresses(): string[] {
  return Object.values(os.networkInterfaces())
    .flat()
    .filter((i): i is os.NetworkInterfaceInfo => !!i && i.family === 'IPv4' && !i.internal)
    .map((i) => i.address);
}

async function main() {
  await prisma.$connect();
  const app = createApp();
  const server = http.createServer(app);
  initSockets(server);
  const stopScheduler = startScheduler();

  server.listen(env.PORT, env.HOST, () => {
    logger.info(`ClimateSOS listening on http://localhost:${env.PORT}`);
    for (const ip of lanAddresses()) logger.info(`  on your network: http://${ip}:${env.PORT}`);
  });

  const shutdown = async (signal: string) => {
    logger.info({ signal }, 'Shutting down');
    stopScheduler();
    server.close();
    await prisma.$disconnect();
    process.exit(0);
  };
  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
}

main().catch((err) => {
  logger.fatal({ err }, 'Failed to start');
  process.exit(1);
});
