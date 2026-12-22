import { randomUUID } from 'node:crypto';

import cors from 'cors';
import express, { type Application, type ErrorRequestHandler } from 'express';
import helmet from 'helmet';

type AppDependencies = {
  checkDatabase: () => Promise<void>;
  corsOrigin?: string;
};

export function createApp({
  checkDatabase,
  corsOrigin = 'http://localhost:3000',
}: AppDependencies): Application {
  const app = express();

  app.disable('x-powered-by');
  app.use(helmet());
  app.use(cors({ origin: corsOrigin, credentials: true }));
  app.use(express.json({ limit: '1mb' }));
  app.use((request, response, next) => {
    const requestId = request.header('x-request-id')?.slice(0, 100) || randomUUID();
    response.setHeader('x-request-id', requestId);
    next();
  });

  app.get('/', (_request, response) => {
    response.status(200).json({ name: 'WorkshopOS API', status: 'ok' });
  });

  app.get('/health/live', (_request, response) => {
    response.status(200).json({ status: 'ok' });
  });

  app.get('/health/ready', async (_request, response) => {
    try {
      await checkDatabase();
      response.status(200).json({ status: 'ready', checks: { database: 'ok' } });
    } catch {
      response.status(503).json({ status: 'not_ready', checks: { database: 'unavailable' } });
    }
  });

  app.use((_request, response) => {
    response.status(404).json({
      error: {
        code: 'NOT_FOUND',
        message: 'The requested resource was not found.',
      },
    });
  });

  const errorHandler: ErrorRequestHandler = (error: unknown, _request, response, next) => {
    if (response.headersSent) {
      next(error);
      return;
    }
    console.error('Unhandled request error', error);
    response.status(500).json({
      error: {
        code: 'INTERNAL_SERVER_ERROR',
        message: 'An unexpected error occurred.',
      },
    });
  };

  app.use(errorHandler);
  return app;
}
