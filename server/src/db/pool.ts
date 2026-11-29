import pg from 'pg';
import { env } from '../config/env.js';
import { childLogger } from '../lib/logger.js';

const log = childLogger('db');

// Return DATE columns as plain 'YYYY-MM-DD' strings instead of JS Dates shifted by timezone.
pg.types.setTypeParser(1082, (v) => v);
// BIGINT counts (COUNT(*)) as numbers; values in this app stay well below 2^53.
pg.types.setTypeParser(20, (v) => Number(v));

export const pool = new pg.Pool({ connectionString: env.DATABASE_URL, max: 15 });

pool.on('error', (err) => log.error({ err }, 'Idle Postgres client error'));

export type Queryable = Pick<pg.Pool, 'query'> | pg.PoolClient;

export async function query<T extends pg.QueryResultRow = Record<string, unknown>>(
  text: string,
  params: unknown[] = [],
  client: Queryable = pool
): Promise<T[]> {
  const res = await client.query<T>(text, params);
  return res.rows;
}

export async function queryOne<T extends pg.QueryResultRow = Record<string, unknown>>(
  text: string,
  params: unknown[] = [],
  client: Queryable = pool
): Promise<T | null> {
  const rows = await query<T>(text, params, client);
  return rows[0] ?? null;
}

export async function withTransaction<T>(fn: (client: pg.PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw err;
  } finally {
    client.release();
  }
}

/** pgvector literal for a number[] embedding. */
export function toVector(values: number[] | null | undefined): string | null {
  if (!values || values.length === 0) return null;
  return `[${values.map((v) => (Number.isFinite(v) ? v : 0)).join(',')}]`;
}
