export type AuthPrincipal = {
  userId: string;
  sessionId: string;
  email: string;
  displayName: string;
};

declare module 'express' {
  interface Request {
    auth?: AuthPrincipal;
  }
}
