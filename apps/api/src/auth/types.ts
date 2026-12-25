export type AuthPrincipal = {
  userId: string;
  sessionId: string;
  email: string;
  displayName: string;
};

declare global {
  // Express exposes Request through this global namespace for augmentation.
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      auth?: AuthPrincipal;
    }
  }
}
