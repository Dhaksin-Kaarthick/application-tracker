import pg from 'pg';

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

export function connect(connectionString: string, ca?: string): Database {
  const pool = new pg.Pool({
    connectionString,
    // Always check that we're talking to the real database server.
    ssl: ca ? { ca } : true,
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
