import { createDecipheriv } from 'node:crypto';
import { hostname } from 'node:os';

import { Pool, type PoolClient, type QueryResultRow } from 'pg';

import { env } from './config/env.js';
import { retryDelaySeconds } from './retry.js';

type OutboxEvent = QueryResultRow & {
  id: string;
  event_type: string;
  aggregate_id: string;
  payload: unknown;
  attempts: number;
};

type EmailMessage = {
  to: string;
  subject: string;
  text: string;
  html: string;
};

export class PermanentDeliveryError extends Error {}

const pool = new Pool({
  connectionString: env.DATABASE_URL,
  max: 5,
  application_name: 'workshopos-outbox-worker',
});

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => {
    const entities: Record<string, string> = {
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;',
    };
    return entities[character]!;
  });
}

function requiredString(payload: Record<string, unknown>, key: string): string {
  const value = payload[key];
  if (typeof value !== 'string' || value.length === 0) {
    throw new PermanentDeliveryError('Outbox event is missing required field: ' + key);
  }
  return value;
}

function assertNotExpired(payload: Record<string, unknown>): void {
  const expiresAt = requiredString(payload, 'expiresAt');
  const expiry = new Date(expiresAt);
  if (Number.isNaN(expiry.getTime()) || expiry.getTime() <= Date.now()) {
    throw new PermanentDeliveryError('The outbox message expired before it could be delivered.');
  }
}

function decryptToken(payload: Record<string, unknown>): string {
  const ciphertext = requiredString(payload, 'tokenCiphertext');
  const nonce = requiredString(payload, 'tokenNonce');
  const tag = requiredString(payload, 'tokenTag');
  try {
    const decipher = createDecipheriv(
      'aes-256-gcm',
      Buffer.from(env.AUTH_TOKEN_ENCRYPTION_KEY, 'base64'),
      Buffer.from(nonce, 'base64url'),
    );
    decipher.setAuthTag(Buffer.from(tag, 'base64url'));
    return Buffer.concat([
      decipher.update(Buffer.from(ciphertext, 'base64url')),
      decipher.final(),
    ]).toString('utf8');
  } catch {
    throw new PermanentDeliveryError('Outbox token payload could not be decrypted.');
  }
}

function emailTemplate(
  title: string,
  intro: string,
  actionLabel: string,
  url: string,
): EmailMessage {
  const safeTitle = escapeHtml(title);
  const safeIntro = escapeHtml(intro);
  const safeLabel = escapeHtml(actionLabel);
  const safeUrl = escapeHtml(url);
  return {
    to: '',
    subject: title,
    text: intro + '\n\n' + actionLabel + ': ' + url,
    html:
      '<div style="font-family:Arial,sans-serif;max-width:560px;margin:32px auto;color:#17211b">' +
      '<h1 style="font-size:24px">' +
      safeTitle +
      '</h1><p style="line-height:1.6">' +
      safeIntro +
      '</p><p><a href="' +
      safeUrl +
      '" style="display:inline-block;padding:12px 18px;background:#18794e;color:#fff;text-decoration:none;border-radius:8px">' +
      safeLabel +
      '</a></p><p style="color:#66736b;font-size:12px">If you did not expect this message, you can ignore it.</p></div>',
  };
}

function buildMessage(event: OutboxEvent): EmailMessage {
  if (!event.payload || typeof event.payload !== 'object' || Array.isArray(event.payload)) {
    throw new PermanentDeliveryError('Outbox event payload must be an object.');
  }
  const payload = event.payload as Record<string, unknown>;

  if (event.event_type === 'auth.password_reset.requested') {
    assertNotExpired(payload);
    const token = decryptToken(payload);
    const email = requiredString(payload, 'email');
    const url = env.APP_BASE_URL + '/reset-password?token=' + encodeURIComponent(token);
    return {
      ...emailTemplate(
        'Reset your WorkshopOS password',
        'A password reset was requested for your account. This link expires soon.',
        'Reset password',
        url,
      ),
      to: email,
    };
  }

  if (event.event_type === 'organization.invitation.created') {
    assertNotExpired(payload);
    const token = decryptToken(payload);
    const email = requiredString(payload, 'email');
    const organizationName = requiredString(payload, 'organizationName');
    const role = requiredString(payload, 'role');
    const url = env.APP_BASE_URL + '/invitations/accept?token=' + encodeURIComponent(token);
    return {
      ...emailTemplate(
        'You are invited to ' + organizationName,
        'You have been invited to join ' +
          organizationName +
          ' as ' +
          role +
          '. The invitation expires on ' +
          requiredString(payload, 'expiresAt') +
          '.',
        'Review invitation',
        url,
      ),
      to: email,
    };
  }

  if (
    event.event_type === 'reservation.created' ||
    event.event_type === 'reservation.cancelled' ||
    event.event_type === 'reservation.attendance_recorded'
  ) {
    const email = requiredString(payload, 'email');
    const reference = requiredString(payload, 'reference');
    const workshopTitle = requiredString(payload, 'workshopTitle');
    const organizationName = requiredString(payload, 'organizationName');
    const startsAt = requiredString(payload, 'startsAt');
    const status = typeof payload.status === 'string' ? payload.status : '';
    const isCreated = event.event_type === 'reservation.created';
    const isAttendance = event.event_type === 'reservation.attendance_recorded';
    const title = isCreated
      ? 'Reservation confirmed'
      : isAttendance
        ? 'Workshop attendance updated'
        : 'Reservation cancelled';
    const intro = isCreated
      ? 'Your reservation for ' +
        workshopTitle +
        ' with ' +
        organizationName +
        ' is confirmed. Reference: ' +
        reference +
        '. Session starts: ' +
        startsAt +
        '.'
      : isAttendance
        ? 'Your attendance for ' +
          workshopTitle +
          ' has been recorded as ' +
          status +
          '. Reference: ' +
          reference +
          '.'
        : 'Your reservation for ' +
          workshopTitle +
          ' has been cancelled. Reference: ' +
          reference +
          '.';
    const message = emailTemplate(
      title,
      intro,
      'View my reservations',
      env.APP_BASE_URL + '/account/reservations',
    );
    return { ...message, to: email };
  }

  throw new PermanentDeliveryError('Unsupported outbox event type: ' + event.event_type);
}

async function sendEmail(event: OutboxEvent, message: EmailMessage): Promise<void> {
  if (env.EMAIL_PROVIDER === 'console') {
    console.info(
      JSON.stringify({
        level: 'info',
        event: 'outbox.email.development_skipped',
        eventId: event.id,
        eventType: event.event_type,
        subject: message.subject,
      }),
    );
    return;
  }

  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: 'Bearer ' + env.EMAIL_API_KEY,
      'Content-Type': 'application/json',
      'Idempotency-Key': 'workshopos-outbox-' + event.id,
    },
    body: JSON.stringify({
      from: env.EMAIL_FROM,
      to: [message.to],
      subject: message.subject,
      text: message.text,
      html: message.html,
    }),
    signal: AbortSignal.timeout(15_000),
  });

  if (!response.ok) {
    // Provider response bodies can contain recipient data or request metadata.
    // Keep only the status code so retries and persisted errors remain safe to log.
    if (response.status >= 400 && response.status < 500 && response.status !== 429) {
      throw new PermanentDeliveryError(
        'Email provider rejected the message (HTTP ' + response.status + ').',
      );
    }
    throw new Error('Email provider request failed (HTTP ' + response.status + ').');
  }
}

async function writeHeartbeat(workerId: string, status: 'RUNNING' | 'STOPPED'): Promise<void> {
  await pool.query(
    `INSERT INTO worker_heartbeats (worker_id, status, last_seen_at, updated_at)
     VALUES ($1, $2, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
     ON CONFLICT (worker_id) DO UPDATE
     SET status = EXCLUDED.status,
         last_seen_at = EXCLUDED.last_seen_at,
         updated_at = CURRENT_TIMESTAMP`,
    [workerId, status],
  );
}

async function claimBatch(client: PoolClient): Promise<OutboxEvent[]> {
  await client.query('BEGIN');
  try {
    const result = await client.query<OutboxEvent>(
      `WITH candidates AS (
        SELECT id
        FROM outbox_events
        WHERE published_at IS NULL
          AND failed_at IS NULL
          AND available_at <= CURRENT_TIMESTAMP
          AND (locked_at IS NULL OR locked_at < CURRENT_TIMESTAMP - INTERVAL '5 minutes')
        ORDER BY occurred_at, id
        FOR UPDATE SKIP LOCKED
        LIMIT $1
      )
      UPDATE outbox_events AS event
      SET locked_at = CURRENT_TIMESTAMP,
          attempts = event.attempts + 1
      FROM candidates
      WHERE event.id = candidates.id
      RETURNING event.id, event.event_type, event.aggregate_id, event.payload, event.attempts`,
      [env.WORKER_BATCH_SIZE],
    );
    await client.query('COMMIT');
    return result.rows;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  }
}

async function markDelivered(eventId: string): Promise<void> {
  await pool.query(
    `UPDATE outbox_events
     SET published_at = CURRENT_TIMESTAMP, locked_at = NULL, last_error = NULL
     WHERE id = $1 AND published_at IS NULL`,
    [eventId],
  );
}

async function markFailed(event: OutboxEvent, error: unknown): Promise<void> {
  const message = (error instanceof Error ? error.message : 'Unknown delivery error').slice(
    0,
    4_000,
  );
  const permanent = error instanceof PermanentDeliveryError;
  const exhausted = event.attempts >= env.WORKER_MAX_ATTEMPTS;
  if (permanent || exhausted) {
    await pool.query(
      `UPDATE outbox_events
       SET failed_at = CURRENT_TIMESTAMP, locked_at = NULL, last_error = $2
       WHERE id = $1 AND published_at IS NULL`,
      [event.id, message],
    );
    console.error(
      JSON.stringify({
        level: 'error',
        event: 'outbox.delivery.failed',
        eventId: event.id,
        eventType: event.event_type,
        attempts: event.attempts,
        error: message,
      }),
    );
    return;
  }
  await pool.query(
    `UPDATE outbox_events
     SET available_at = CURRENT_TIMESTAMP + ($2 * INTERVAL '1 second'),
         locked_at = NULL,
         last_error = $3
     WHERE id = $1 AND published_at IS NULL`,
    [event.id, retryDelaySeconds(event.attempts), message],
  );
  console.warn(
    JSON.stringify({
      level: 'warn',
      event: 'outbox.delivery.retry_scheduled',
      eventId: event.id,
      eventType: event.event_type,
      attempts: event.attempts,
      error: message,
    }),
  );
}

async function processEvent(event: OutboxEvent): Promise<void> {
  const message = buildMessage(event);
  await sendEmail(event, message);
  await markDelivered(event.id);
}

export async function runWorker(): Promise<void> {
  const workerId = env.WORKER_INSTANCE_ID ?? 'outbox-' + hostname() + '-' + process.pid;
  await writeHeartbeat(workerId, 'RUNNING');
  console.info(
    JSON.stringify({
      level: 'info',
      event: 'outbox.worker.started',
      workerId,
      provider: env.EMAIL_PROVIDER,
      pollIntervalMs: env.WORKER_POLL_INTERVAL_MS,
      batchSize: env.WORKER_BATCH_SIZE,
    }),
  );

  let stopping = false;
  const stop = () => {
    stopping = true;
  };
  process.once('SIGINT', stop);
  process.once('SIGTERM', stop);

  try {
    while (!stopping) {
      const client = await pool.connect();
      let events: OutboxEvent[];
      try {
        events = await claimBatch(client);
      } finally {
        client.release();
      }

      if (events.length === 0) {
        await writeHeartbeat(workerId, 'RUNNING');
        await new Promise((resolve) => setTimeout(resolve, env.WORKER_POLL_INTERVAL_MS));
        continue;
      }

      await Promise.all(
        events.map(async (event) => {
          if (stopping) return;
          try {
            await processEvent(event);
          } catch (error) {
            await markFailed(event, error);
          }
        }),
      );
      await writeHeartbeat(workerId, 'RUNNING');
    }
  } finally {
    process.removeListener('SIGINT', stop);
    process.removeListener('SIGTERM', stop);
    await writeHeartbeat(workerId, 'STOPPED').catch((error: unknown) => {
      console.error(
        JSON.stringify({
          level: 'error',
          event: 'outbox.worker.heartbeat_stop_failed',
          workerId,
          errorName: error instanceof Error ? error.name : 'UnknownError',
        }),
      );
    });
    await pool.end();
    console.info(JSON.stringify({ level: 'info', event: 'outbox.worker.stopped', workerId }));
  }
}
