import { PGlite } from '@electric-sql/pglite';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Database } from '../server/database.ts';

const MIGRATIONS = join(import.meta.dirname, '../supabase/migrations');

/** The parts of Supabase the migrations rely on. */
const SUPABASE_STANDIN = `
  create role anon nologin;
  create role authenticated nologin;
  create schema auth;
  create table auth.users (id uuid primary key default gen_random_uuid(), email text unique, email_confirmed_at timestamptz, dev_password text);
  create function auth.uid() returns uuid language sql stable as
    $$ select (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')::uuid $$;
  grant usage on schema auth to authenticated;
`;

/** A real Postgres that runs inside Node: in memory, or saved to a folder. For development and tests only. */
export async function localDatabase(folder?: string): Promise<Database & { close(): Promise<void> }> {
  const pg = await PGlite.create(folder);
  const ready = await pg.query("select 1 from pg_namespace where nspname = 'tracker'");
  if (!ready.rows.length) {
    await pg.exec(SUPABASE_STANDIN);
    for (const file of readdirSync(MIGRATIONS).sort()) await pg.exec(readFileSync(join(MIGRATIONS, file), 'utf8'));
  }
  return {
    transaction: (work) => pg.transaction((tx) => work({ query: (sql, params) => tx.query(sql, params) })),
    close: () => pg.close(),
  };
}
