import { runWorker } from './outbox.js';

void runWorker().catch((error: unknown) => {
  console.error(
    JSON.stringify({
      level: 'error',
      event: 'outbox.worker.stopped_unexpectedly',
      errorName: error instanceof Error ? error.name : 'UnknownError',
    }),
  );
  process.exitCode = 1;
});
