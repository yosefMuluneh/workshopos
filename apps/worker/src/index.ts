import { runWorker } from './outbox.js';

void runWorker().catch((error: unknown) => {
  console.error('WorkshopOS worker stopped unexpectedly.', {
    errorName: error instanceof Error ? error.name : 'UnknownError',
    message: error instanceof Error ? error.message : 'Unknown worker error',
  });
  process.exitCode = 1;
});
