import type { AuthPrincipal } from './types.js';

declare module 'express' {
  interface Request {
    auth?: AuthPrincipal;
  }
}
