import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, test } from 'node:test';

import { Pool, type QueryResultRow } from 'pg';

const databaseUrl = process.env.DATABASE_URL;
const pool = databaseUrl ? new Pool({ connectionString: databaseUrl, max: 4 }) : null;

after(async () => {
  await pool?.end();
});

test(
  'PostgreSQL outbox claims do not overlap and expired leases can be reclaimed',
  { skip: !pool, timeout: 20_000 },
  async () => {
    if (!pool) return;
    const eventIds = [randomUUID(), randomUUID()];
    const first = await pool.connect();
    const second = await pool.connect();

    try {
      await pool.query(
        `INSERT INTO outbox_events (id, event_type, aggregate_type, aggregate_id, payload)
         VALUES
           ($1::uuid, 'test.outbox.lease', 'TEST', $1::uuid::text, '{"case":"lease"}'::jsonb),
           ($2::uuid, 'test.outbox.lease', 'TEST', $2::uuid::text, '{"case":"lease"}'::jsonb)`,
        eventIds,
      );

      const claimSql = `WITH candidates AS (
        SELECT id
        FROM outbox_events
        WHERE id = ANY($1::uuid[])
          AND published_at IS NULL
          AND failed_at IS NULL
          AND available_at <= CURRENT_TIMESTAMP
          AND (locked_at IS NULL OR locked_at < CURRENT_TIMESTAMP - INTERVAL '5 minutes')
        ORDER BY occurred_at, id
        FOR UPDATE SKIP LOCKED
        LIMIT 1
      )
      UPDATE outbox_events AS event
      SET locked_at = CURRENT_TIMESTAMP,
          attempts = event.attempts + 1
      FROM candidates
      WHERE event.id = candidates.id
      RETURNING event.id`;

      await first.query('BEGIN');
      const firstClaim = await first.query<QueryResultRow & { id: string }>(claimSql, [eventIds]);
      assert.equal(firstClaim.rowCount, 1);

      await second.query('BEGIN');
      const secondClaim = await second.query<QueryResultRow & { id: string }>(claimSql, [eventIds]);
      assert.equal(secondClaim.rowCount, 1);
      assert.notEqual(secondClaim.rows[0]!.id, firstClaim.rows[0]!.id);

      await first.query('COMMIT');
      await second.query('COMMIT');

      await pool.query(
        `UPDATE outbox_events
         SET locked_at = CURRENT_TIMESTAMP - INTERVAL '6 minutes'
         WHERE id = $1`,
        [firstClaim.rows[0]!.id],
      );

      const reclaimed = await pool.query<QueryResultRow & { id: string }>(
        `WITH candidates AS (
          SELECT id
          FROM outbox_events
          WHERE id = $1::uuid
            AND published_at IS NULL
            AND failed_at IS NULL
            AND available_at <= CURRENT_TIMESTAMP
            AND locked_at < CURRENT_TIMESTAMP - INTERVAL '5 minutes'
          FOR UPDATE SKIP LOCKED
        )
        UPDATE outbox_events AS event
        SET locked_at = CURRENT_TIMESTAMP,
            attempts = event.attempts + 1
        FROM candidates
        WHERE event.id = candidates.id
        RETURNING event.id`,
        [firstClaim.rows[0]!.id],
      );
      assert.equal(reclaimed.rowCount, 1);
      assert.equal(reclaimed.rows[0]!.id, firstClaim.rows[0]!.id);

      const attempts = await pool.query<QueryResultRow & { attempts: number }>(
        'SELECT attempts FROM outbox_events WHERE id = $1',
        [firstClaim.rows[0]!.id],
      );
      assert.equal(attempts.rows[0]!.attempts, 2);
    } finally {
      await first.query('ROLLBACK').catch(() => undefined);
      await second.query('ROLLBACK').catch(() => undefined);
      first.release();
      second.release();
      await pool.query('DELETE FROM outbox_events WHERE id = ANY($1::uuid[])', [eventIds]);
    }
  },
);


test(
  'worker heartbeats are visible while running and excluded after graceful shutdown',
  { skip: !pool, timeout: 10_000 },
  async () => {
    if (!pool) return;
    const workerId = 'test-' + randomUUID();
    try {
      await pool.query(
        `INSERT INTO worker_heartbeats (worker_id, status, last_seen_at, updated_at)
         VALUES ($1, 'RUNNING', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
         ON CONFLICT (worker_id) DO UPDATE
         SET status = 'RUNNING',
             last_seen_at = CURRENT_TIMESTAMP,
             updated_at = CURRENT_TIMESTAMP`,
        [workerId],
      );
      const running = await pool.query(
        `SELECT worker_id
         FROM worker_heartbeats
         WHERE worker_id = $1
           AND status = 'RUNNING'
           AND last_seen_at > CURRENT_TIMESTAMP - INTERVAL '120 seconds'`,
        [workerId],
      );
      assert.equal(running.rowCount, 1);

      await pool.query(
        `UPDATE worker_heartbeats
         SET status = 'STOPPED', updated_at = CURRENT_TIMESTAMP
         WHERE worker_id = $1`,
        [workerId],
      );
      const stopped = await pool.query(
        `SELECT worker_id
         FROM worker_heartbeats
         WHERE worker_id = $1 AND status = 'RUNNING'`,
        [workerId],
      );
      assert.equal(stopped.rowCount, 0);
    } finally {
      await pool.query('DELETE FROM worker_heartbeats WHERE worker_id = $1', [workerId]);
    }
  },
);
