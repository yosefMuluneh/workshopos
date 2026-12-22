import { randomUUID } from 'node:crypto';

import { SignJWT, jwtVerify } from 'jose';
import type { PrismaClient } from '../generated/prisma/client.js';

import { createOpaqueToken, encryptToken, hashOpaqueToken } from './crypto.js';
import { AuthError } from './errors.js';
import { burnPasswordVerification, hashPassword, verifyPassword } from './password.js';
import type { AuthPrincipal } from './types.js';

type AuthConfig = {
  accessTokenSecret: string;
  accessTokenTtlSeconds: number;
  refreshTokenTtlDays: number;
  passwordResetTtlMinutes: number;
  tokenEncryptionKey: Buffer;
};

type UserRecord = {
  id: string;
  email: string;
  displayName: string;
  status: string;
};

export type PublicUser = Pick<UserRecord, 'id' | 'email' | 'displayName'>;

export type AuthSessionResult = {
  accessToken: string;
  refreshToken: string;
  sessionId: string;
  user: PublicUser;
};

export type SessionSummary = {
  id: string;
  createdAt: Date;
  expiresAt: Date;
  current: boolean;
};

type PasswordResetPayload = {
  email: string;
  tokenCiphertext: string;
  tokenNonce: string;
  tokenTag: string;
  expiresAt: string;
};

export class AuthService {
  private readonly accessTokenKey: Uint8Array;

  constructor(
    private readonly db: PrismaClient,
    private readonly config: AuthConfig,
    private readonly onPasswordResetRequested?: (email: string, token: string) => void,
  ) {
    this.accessTokenKey = new TextEncoder().encode(config.accessTokenSecret);
  }

  private publicUser(user: UserRecord): PublicUser {
    return { id: user.id, email: user.email, displayName: user.displayName };
  }

  private async signAccessToken(userId: string, sessionId: string): Promise<string> {
    return new SignJWT({ sid: sessionId, typ: 'access' })
      .setProtectedHeader({ alg: 'HS256' })
      .setIssuer('workshopos-api')
      .setAudience('workshopos-web')
      .setSubject(userId)
      .setIssuedAt()
      .setExpirationTime(this.config.accessTokenTtlSeconds + 's')
      .sign(this.accessTokenKey);
  }

  private async sessionResult(
    user: UserRecord,
    sessionId: string,
    refreshToken: string,
  ): Promise<AuthSessionResult> {
    return {
      accessToken: await this.signAccessToken(user.id, sessionId),
      refreshToken,
      sessionId,
      user: this.publicUser(user),
    };
  }

  async register(input: {
    email: string;
    password: string;
    displayName: string;
  }): Promise<AuthSessionResult> {
    const email = input.email.trim().toLowerCase();
    const passwordHash = await hashPassword(input.password);
    const refreshToken = createOpaqueToken();
    const sessionId = randomUUID();
    const now = new Date();
    const expiresAt = new Date(now.getTime() + this.config.refreshTokenTtlDays * 86_400_000);

    const user = await this.db.$transaction(async (tx) => {
      const created = await tx.user.create({
        data: {
          email,
          passwordHash,
          displayName: input.displayName.trim(),
        },
      });
      await tx.refreshSession.create({
        data: {
          id: sessionId,
          userId: created.id,
          familyId: sessionId,
          tokenHash: hashOpaqueToken(refreshToken),
          expiresAt,
        },
      });
      await tx.auditLog.create({
        data: {
          actorUserId: created.id,
          action: 'AUTH_REGISTER',
          targetType: 'USER',
          targetId: created.id,
        },
      });
      return created;
    });

    return this.sessionResult(user, sessionId, refreshToken);
  }

  async login(emailInput: string, password: string): Promise<AuthSessionResult> {
    const email = emailInput.trim().toLowerCase();
    const user = await this.db.user.findUnique({ where: { email } });

    if (!user) {
      await burnPasswordVerification(password);
      throw new AuthError(401, 'INVALID_CREDENTIALS', 'Email or password is incorrect.');
    }

    const passwordMatches = await verifyPassword(password, user.passwordHash);
    if (!passwordMatches || user.status !== 'ACTIVE') {
      throw new AuthError(401, 'INVALID_CREDENTIALS', 'Email or password is incorrect.');
    }

    const refreshToken = createOpaqueToken();
    const sessionId = randomUUID();
    const now = new Date();
    const expiresAt = new Date(now.getTime() + this.config.refreshTokenTtlDays * 86_400_000);

    await this.db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM users WHERE id = ${user.id} FOR UPDATE`;
      const currentUser = await tx.user.findUnique({ where: { id: user.id } });
      if (
        !currentUser ||
        currentUser.passwordHash !== user.passwordHash ||
        currentUser.status !== 'ACTIVE'
      ) {
        throw new AuthError(401, 'INVALID_CREDENTIALS', 'Email or password is incorrect.');
      }

      await tx.refreshSession.create({
        data: {
          id: sessionId,
          userId: user.id,
          familyId: sessionId,
          tokenHash: hashOpaqueToken(refreshToken),
          expiresAt,
        },
      });
      await tx.auditLog.create({
        data: {
          actorUserId: user.id,
          action: 'AUTH_LOGIN',
          targetType: 'USER',
          targetId: user.id,
          metadata: { sessionId },
        },
      });
    });

    return this.sessionResult(user, sessionId, refreshToken);
  }

  async refresh(refreshToken: string): Promise<AuthSessionResult> {
    const tokenHash = hashOpaqueToken(refreshToken);
    const nextRefreshToken = createOpaqueToken();
    const nextSessionId = randomUUID();
    const now = new Date();
    const nextExpiresAt = new Date(
      now.getTime() + this.config.refreshTokenTtlDays * 86_400_000,
    );

    const outcome = await this.db.$transaction(async (tx) => {
      const initialSession = await tx.refreshSession.findUnique({
        where: { tokenHash },
      });
      if (!initialSession) return { kind: 'invalid' as const };

      await tx.$queryRaw`SELECT id FROM users WHERE id = ${initialSession.userId} FOR UPDATE`;
      const current = await tx.refreshSession.findUnique({
        where: { tokenHash },
        include: { user: true },
      });
      if (!current) return { kind: 'invalid' as const };

      if (current.revokedAt) {
        await tx.refreshSession.updateMany({
          where: { familyId: current.familyId, revokedAt: null },
          data: { revokedAt: now },
        });
        await tx.auditLog.create({
          data: {
            actorUserId: current.userId,
            action: 'AUTH_REFRESH_REUSE_DETECTED',
            targetType: 'REFRESH_SESSION',
            targetId: current.id,
          },
        });
        return { kind: 'reuse' as const };
      }

      if (current.expiresAt <= now || current.user.status !== 'ACTIVE') {
        await tx.refreshSession.updateMany({
          where: { familyId: current.familyId, revokedAt: null },
          data: { revokedAt: now },
        });
        return { kind: 'invalid' as const };
      }

      const claimed = await tx.refreshSession.updateMany({
        where: {
          id: current.id,
          revokedAt: null,
          expiresAt: { gt: now },
        },
        data: {
          revokedAt: now,
          replacedBySessionId: nextSessionId,
        },
      });

      if (claimed.count !== 1) {
        const latest = await tx.refreshSession.findUnique({ where: { id: current.id } });
        if (latest?.revokedAt) {
          await tx.refreshSession.updateMany({
            where: { familyId: current.familyId, revokedAt: null },
            data: { revokedAt: now },
          });
          await tx.auditLog.create({
            data: {
              actorUserId: current.userId,
              action: 'AUTH_REFRESH_REUSE_DETECTED',
              targetType: 'REFRESH_SESSION',
              targetId: current.id,
            },
          });
          return { kind: 'reuse' as const };
        }
        return { kind: 'invalid' as const };
      }

      await tx.refreshSession.create({
        data: {
          id: nextSessionId,
          userId: current.userId,
          familyId: current.familyId,
          tokenHash: hashOpaqueToken(nextRefreshToken),
          expiresAt: nextExpiresAt,
        },
      });
      await tx.auditLog.create({
        data: {
          actorUserId: current.userId,
          action: 'AUTH_REFRESH',
          targetType: 'REFRESH_SESSION',
          targetId: nextSessionId,
          metadata: { replacedSessionId: current.id },
        },
      });

      return { kind: 'ok' as const, user: current.user };
    });

    if (outcome.kind !== 'ok') {
      throw new AuthError(401, 'INVALID_REFRESH_TOKEN', 'The refresh session is no longer valid.');
    }

    return this.sessionResult(outcome.user, nextSessionId, nextRefreshToken);
  }

  async authenticateAccessToken(token: string): Promise<AuthPrincipal> {
    let userId: string;
    let sessionId: string;

    try {
      const verified = await jwtVerify(token, this.accessTokenKey, {
        algorithms: ['HS256'],
        issuer: 'workshopos-api',
        audience: 'workshopos-web',
      });
      if (
        typeof verified.payload.sub !== 'string' ||
        typeof verified.payload.sid !== 'string' ||
        verified.payload.typ !== 'access'
      ) {
        throw new Error('Invalid access-token claims');
      }
      userId = verified.payload.sub;
      sessionId = verified.payload.sid;
    } catch {
      throw new AuthError(401, 'UNAUTHENTICATED', 'Authentication is required.');
    }

    const session = await this.db.refreshSession.findFirst({
      where: {
        id: sessionId,
        userId,
        revokedAt: null,
        expiresAt: { gt: new Date() },
        user: { is: { status: 'ACTIVE' } },
      },
      include: { user: true },
    });

    if (!session) {
      throw new AuthError(401, 'UNAUTHENTICATED', 'Authentication is required.');
    }

    return {
      userId: session.user.id,
      sessionId: session.id,
      email: session.user.email,
      displayName: session.user.displayName,
    };
  }

  async revokeRefreshToken(refreshToken: string | undefined): Promise<void> {
    if (!refreshToken) return;

    const tokenHash = hashOpaqueToken(refreshToken);
    await this.db.$transaction(async (tx) => {
      const initialSession = await tx.refreshSession.findUnique({ where: { tokenHash } });
      if (!initialSession) return;

      await tx.$queryRaw`SELECT id FROM users WHERE id = ${initialSession.userId} FOR UPDATE`;
      const session = await tx.refreshSession.findUnique({ where: { tokenHash } });
      if (!session) return;

      const result = await tx.refreshSession.updateMany({
        where: { familyId: session.familyId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      if (result.count > 0) {
        await tx.auditLog.create({
          data: {
            actorUserId: session.userId,
            action: 'AUTH_LOGOUT',
            targetType: 'REFRESH_SESSION',
            targetId: session.id,
            metadata: { revokedFamilySessionCount: result.count },
          },
        });
      }
    });
  }

  async revokeAllSessions(userId: string): Promise<number> {
    return this.db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM users WHERE id = ${userId} FOR UPDATE`;
      const result = await tx.refreshSession.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      await tx.auditLog.create({
        data: {
          actorUserId: userId,
          action: 'AUTH_LOGOUT_ALL',
          targetType: 'USER',
          targetId: userId,
          metadata: { revokedSessionCount: result.count },
        },
      });
      return result.count;
    });
  }

  async listSessions(userId: string, currentSessionId: string): Promise<SessionSummary[]> {
    const sessions = await this.db.refreshSession.findMany({
      where: {
        userId,
        revokedAt: null,
        expiresAt: { gt: new Date() },
      },
      orderBy: { createdAt: 'desc' },
      select: { id: true, createdAt: true, expiresAt: true },
    });
    return sessions.map((session) => ({
      ...session,
      current: session.id === currentSessionId,
    }));
  }

  async revokeSession(userId: string, sessionId: string): Promise<boolean> {
    return this.db.$transaction(async (tx) => {
      const initialSession = await tx.refreshSession.findFirst({
        where: { id: sessionId, userId },
      });
      if (!initialSession) return false;

      await tx.$queryRaw`SELECT id FROM users WHERE id = ${userId} FOR UPDATE`;
      const session = await tx.refreshSession.findFirst({
        where: { id: sessionId, userId },
      });
      if (!session) return false;

      const result = await tx.refreshSession.updateMany({
        where: { familyId: session.familyId, userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      if (result.count === 0) return false;

      await tx.auditLog.create({
        data: {
          actorUserId: userId,
          action: 'AUTH_SESSION_REVOKED',
          targetType: 'REFRESH_SESSION',
          targetId: sessionId,
          metadata: { revokedFamilySessionCount: result.count },
        },
      });
      return true;
    });
  }

  async requestPasswordReset(emailInput: string): Promise<void> {
    const email = emailInput.trim().toLowerCase();
    const user = await this.db.user.findUnique({ where: { email } });
    if (!user || user.status !== 'ACTIVE') return;

    const resetToken = await this.db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${user.id}, 0)) IS NULL AS locked`;
      const now = new Date();
      const recentRequest = await tx.passwordResetToken.findFirst({
        where: {
          userId: user.id,
          usedAt: null,
          createdAt: { gt: new Date(now.getTime() - 60_000) },
          expiresAt: { gt: now },
        },
        select: { id: true },
      });
      if (recentRequest) return null;

      const token = createOpaqueToken();
      const expiresAt = new Date(
        now.getTime() + this.config.passwordResetTtlMinutes * 60_000,
      );
      const encrypted = encryptToken(token, this.config.tokenEncryptionKey);
      const payload: PasswordResetPayload = {
        email: user.email,
        tokenCiphertext: encrypted.ciphertext,
        tokenNonce: encrypted.nonce,
        tokenTag: encrypted.tag,
        expiresAt: expiresAt.toISOString(),
      };

      await tx.passwordResetToken.create({
        data: {
          userId: user.id,
          tokenHash: hashOpaqueToken(token),
          expiresAt,
        },
      });
      await tx.outboxEvent.create({
        data: {
          eventType: 'auth.password_reset.requested',
          aggregateType: 'USER',
          aggregateId: user.id,
          payload,
        },
      });
      await tx.auditLog.create({
        data: {
          actorUserId: user.id,
          action: 'AUTH_PASSWORD_RESET_REQUESTED',
          targetType: 'USER',
          targetId: user.id,
        },
      });
      return token;
    });

    if (resetToken) this.onPasswordResetRequested?.(user.email, resetToken);
  }

  async resetPassword(token: string, newPassword: string): Promise<void> {
    const tokenHash = hashOpaqueToken(token);
    const passwordHash = await hashPassword(newPassword);
    const now = new Date();

    const outcome = await this.db.$transaction(async (tx) => {
      const initialToken = await tx.passwordResetToken.findUnique({
        where: { tokenHash },
      });
      if (!initialToken) return { kind: 'invalid' as const };

      await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${initialToken.userId}, 0)) IS NULL AS locked`;
      const resetToken = await tx.passwordResetToken.findUnique({
        where: { tokenHash },
      });
      if (!resetToken || resetToken.usedAt || resetToken.expiresAt <= now) {
        return { kind: 'invalid' as const };
      }

      const claimed = await tx.passwordResetToken.updateMany({
        where: {
          id: resetToken.id,
          usedAt: null,
          expiresAt: { gt: now },
        },
        data: { usedAt: now },
      });
      if (claimed.count !== 1) return { kind: 'invalid' as const };

      await tx.user.update({
        where: { id: resetToken.userId },
        data: { passwordHash },
      });
      await tx.refreshSession.updateMany({
        where: { userId: resetToken.userId, revokedAt: null },
        data: { revokedAt: now },
      });
      await tx.passwordResetToken.updateMany({
        where: { userId: resetToken.userId, usedAt: null },
        data: { usedAt: now },
      });
      await tx.auditLog.create({
        data: {
          actorUserId: resetToken.userId,
          action: 'AUTH_PASSWORD_RESET_COMPLETED',
          targetType: 'USER',
          targetId: resetToken.userId,
        },
      });
      return { kind: 'ok' as const };
    });

    if (outcome.kind !== 'ok') {
      throw new AuthError(
        400,
        'INVALID_RESET_TOKEN',
        'The password reset link is invalid or expired.',
      );
    }
  }
}
