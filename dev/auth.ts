import express from 'express';
import { exportJWK, generateKeyPair, SignJWT } from 'jose';
import type { Database } from '../server/database.ts';

/**
 * A stand-in for Supabase sign-in, so the site can be developed offline.
 * Only dev/server.ts uses it, and only on this computer. It keeps test passwords unhashed.
 */
export async function devAuth(db: Database, baseUrl: string) {
  const { publicKey, privateKey } = await generateKeyPair('ES256');
  const jwk = { ...(await exportJWK(publicKey)), kid: 'dev', alg: 'ES256', use: 'sig' };
  type Row = { id: string; email: string };
  const refresh = new Map<string, Row>();

  const userJson = (u: Row) => ({
    id: u.id, aud: 'authenticated', role: 'authenticated', email: u.email, app_metadata: { provider: 'email' }, user_metadata: {},
    identities: [], created_at: new Date().toISOString(),
  });
  const session = async (u: Row) => {
    const token = crypto.randomUUID();
    refresh.set(token, u);
    const access_token = await new SignJWT({ email: u.email, role: 'authenticated' })
      .setProtectedHeader({ alg: 'ES256', kid: 'dev' }).setSubject(u.id).setIssuer(`${baseUrl}/auth/v1`)
      .setAudience('authenticated').setIssuedAt().setExpirationTime('1h').sign(privateKey);
    return { access_token, token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: token, user: userJson(u) };
  };
  const one = async (sql: string, params: unknown[]) => (await db.transaction((tx) => tx.query<Row>(sql, params))).rows[0];

  const app = express.Router();
  app.use(express.json());
  app.get('/.well-known/jwks.json', (_req, res) => void res.json({ keys: [jwk] }));
  app.post('/signup', async (req, res) => {
    const { email, password } = req.body;
    await one(
      `insert into auth.users (email, email_confirmed_at, dev_password) values (lower($1), now(), $2)
       on conflict (email) do nothing returning id, email`, [email, password]);
    // Like Supabase with email confirmation on: no session until the address is confirmed.
    res.json(userJson({ id: crypto.randomUUID(), email }));
  });
  app.post('/token', async (req, res) => {
    let user: Row | undefined;
    if (req.query.grant_type === 'password') {
      user = await one('select id, email from auth.users where email = lower($1) and dev_password = $2', [req.body.email, req.body.password]);
    } else if (req.query.grant_type === 'refresh_token') {
      user = refresh.get(req.body.refresh_token);
      refresh.delete(req.body.refresh_token);
    }
    if (user) res.json(await session(user));
    else res.status(400).json({ code: 'invalid_credentials', error_code: 'invalid_credentials', msg: 'Invalid login credentials' });
  });
  app.post('/recover', (_req, res) => void res.json({}));
  app.post('/logout', (_req, res) => void res.status(204).end());
  return app;
}
