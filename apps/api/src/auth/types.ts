export type AuthPrincipal = {
  userId: string;
  sessionId: string;
  email: string;
  displayName: string;
};

declare global {
  namespace Express {
    interface Request {
      auth?: AuthPrincipal;
    }
  }
}

export {};
