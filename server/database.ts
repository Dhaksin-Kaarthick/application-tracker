import pg from 'pg';
import { SUPABASE_CA } from './supabase-ca.ts';

export interface Tx {
  query<T>(sql: string, params?: unknown[]): Promise<{ rows: T[] }>;
}

export interface Database {
  /** Runs `work` in one transaction with full access. Undoes everything if it throws. */
  transaction<T>(work: (tx: Tx) => Promise<T>): Promise<T>;
}

/** Runs `work` as one signed-in user: the database itself hides everyone else's rows. */
export function asUser<T>(db: Database, userId: string, work: (tx: Tx) => Promise<T>): Promise<T> {
  return db.transaction(async (tx) => {
    await tx.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub: userId, role: 'authenticated' })]);
    await tx.query('set local role authenticated');
    return work(tx);
  });
}

export function connect(address: string, password: string): Database {
  const url = new URL(address);
  const pool = new pg.Pool({
    host: url.hostname,
    port: Number(url.port),
    user: decodeURIComponent(url.username),
    password,
    database: url.pathname.slice(1),
    // Refuses to connect to anything but the real database server.
    ssl: { ca: SUPABASE_CA },
    max: 5,
    idleTimeoutMillis: 10_000,
    connectionTimeoutMillis: 10_000,
  });
  pool.on('error', (error) => console.error('Idle database connection failed:', error.message));

  return {
    async transaction(work) {
      const client = await pool.connect();
      let broken: Error | undefined;
      try {
        await client.query('begin');
        const result = await work({ query: async (sql, params) => ({ rows: (await client.query(sql, params)).rows }) });
        await client.query('commit');
        return result;
      } catch (error) {
        await client.query('rollback').catch((e: Error) => (broken = e));
        throw error;
      } finally {
        client.release(broken);
      }
    },
  };
}
