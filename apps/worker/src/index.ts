import { env } from './config/env.js';

console.info('WorkshopOS worker scaffold initialized.', {
  environment: env.NODE_ENV,
  redisConfigured: true,
  note: 'Queue processors are introduced in the background-processing milestone.',
});
