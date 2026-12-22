export type AuthPrincipal = {
  userId: string;
  sessionId: string;
  email: string;
  displayName: string;
};

declare module 'express-serve-static-core' {
  interface Request {
    auth?: AuthPrincipal;
  }
}
