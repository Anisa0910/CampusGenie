import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { closeDatabaseConnection } from './server/src/config/database.ts';
import { getServerConfig } from './server/src/config/env.ts';
import { errorHandler } from './server/src/middleware/errorHandler.ts';
import { securityHeaders } from './server/src/middleware/security.ts';
import apiRouter from './server/src/routes/index.ts';
import {
  ensureFeaturedDemoAccounts,
  seedDemoAcademicData,
  seedDemoStudentAccounts,
} from './server/src/services/demo/academicDemoStore.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function createApp() {
  const config = getServerConfig();
  const app = express();

  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use(securityHeaders);
  app.use(express.json({ limit: '1mb' }));

  app.use('/api', apiRouter);

  if (config.nodeEnv !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (req, res, next) => {
        if (req.path.startsWith('/api')) {
          return next();
        }
        return res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.use(errorHandler);

  return { app, config };
}

async function runStartupSeeding(): Promise<void> {
  // Idempotent academic demo seeding (never overwrites real user data; no hardcoded passwords)
  try {
    const academicReport = await seedDemoAcademicData();
    console.log(
      `[CampusGenie] Academic DEMO DATA ready (${academicReport.storageMode}): inserted=${academicReport.inserted.subjects} subjects, skipped=${academicReport.skippedExisting.subjects} subjects`,
    );
    const demoStudentPassword = process.env.DEMO_STUDENT_PASSWORD?.trim();
    if (demoStudentPassword) {
      const accountReport = await seedDemoStudentAccounts({ password: demoStudentPassword });
      console.log(
        `[CampusGenie] Demo student accounts ready: created=${accountReport.created.length}, skipped=${accountReport.skippedExisting.length}`,
      );
    }
    if (process.env.DEMO_LOGIN_ENABLED?.trim().toLowerCase() !== 'false') {
      const featured = await ensureFeaturedDemoAccounts();
      console.log(
        `[CampusGenie] Featured demo login profiles ready: ${featured.ready}/6`,
      );
    }
  } catch (seedErr) {
    const errName = seedErr instanceof Error ? seedErr.name : 'Unavailable';
    console.warn(`[CampusGenie] Demo data startup seeding skipped (${errName}).`);
  }
}

const { app, config } = await createApp();

const server = app.listen(config.port, '0.0.0.0', () => {
  console.log(`[CampusGenie] Server listening on http://0.0.0.0:${config.port} (${config.nodeEnv})`);
  void runStartupSeeding();
});

server.on('error', (err) => {
  const errName = err instanceof Error ? err.name : 'ServerError';
  console.error(`[CampusGenie] HTTP server error (${errName})`);
});

process.on('unhandledRejection', (reason) => {
  const errName = reason instanceof Error ? reason.name : 'UnhandledRejection';
  console.warn(`[CampusGenie] Suppressed transient unhandled rejection (${errName})`);
});

async function shutdown(signal: string): Promise<void> {
  console.log(`[CampusGenie] Received ${signal}, closing server...`);
  server.close(async () => {
    await closeDatabaseConnection();
    process.exit(0);
  });
}

process.on('SIGTERM', () => {
  void shutdown('SIGTERM');
});
process.on('SIGINT', () => {
  void shutdown('SIGINT');
});
