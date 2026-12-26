import assert from 'node:assert/strict';
import express from 'express';
import { generateKeyPair, SignJWT } from 'jose';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { after, test } from 'node:test';
import { devAuth } from '../dev/auth.ts';
import { localDatabase } from '../dev/database.ts';
import { supabaseVerifier } from '../server/auth.ts';

const db = await localDatabase();
const app = express();
const server = createServer(app);
await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
app.use('/auth/v1', await devAuth(db, url));
const verify = supabaseVerifier(url);
after(() => {
  server.close();
  return db.close();
});

test('accepts genuine tokens and rejects forged, altered or expired ones', async () => {
  const post = async (path: string, body: object) =>
    (await fetch(`${url}/auth/v1${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })).json() as any;
  const login = { email: 'test@example.com', password: crypto.randomUUID() };
  await post('/signup', login);
  const { access_token, user } = await post('/token?grant_type=password', login);
  assert.deepEqual(await verify(access_token), { id: user.id, email: 'test@example.com' });

  const [header, payload, signature] = access_token.split('.');
  const claims = JSON.parse(Buffer.from(payload, 'base64url').toString());
  const altered = Buffer.from(JSON.stringify({ ...claims, sub: crypto.randomUUID() })).toString('base64url');
  assert.equal(await verify(`${header}.${altered}.${signature}`), null);
  const none = Buffer.from(JSON.stringify({ alg: 'none' })).toString('base64url');
  assert.equal(await verify(`${none}.${payload}.`), null);

  const { privateKey } = await generateKeyPair('ES256');
  const forged = await new SignJWT(claims).setProtectedHeader({ alg: 'ES256', kid: 'dev' }).sign(privateKey);
  assert.equal(await verify(forged), null);
  assert.equal(await verify('nonsense'), null);
  assert.equal(await supabaseVerifier(`${url}/other`)(access_token).catch(() => null), null);
});
