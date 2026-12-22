import express from 'express';

import { env } from './config/env.js';

const app = express();

app.disable('x-powered-by');
app.use(express.json({ limit: '1mb' }));

app.get('/', (_request, response) => {
  response.status(200).json({
    name: 'WorkshopOS API',
    status: 'scaffold',
  });
});

app.listen(env.API_PORT, '0.0.0.0', () => {
  console.info(`WorkshopOS API scaffold listening on port ${env.API_PORT}`);
});
