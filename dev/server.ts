import express from 'express';
import { mkdirSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { createApp } from '../server/app.ts';
import { supabaseVerifier } from '../server/auth.ts';
import { sendDueReminders } from '../server/email.ts';
import { devAuth } from './auth.ts';
import { localDatabase } from './database.ts';

const root = join(import.meta.dirname, '..');
const port = Number(process.env.PORT ?? 5180);
const url = `http://localhost:${port}`;
const folder = process.env.DATA_DIR ?? join(root, 'data/dev');
mkdirSync(folder, { recursive: true });

process.env.VITE_SUPABASE_URL = url;
process.env.VITE_SUPABASE_PUBLISHABLE_KEY = 'dev';

const db = await localDatabase(folder);
const app = express();
app.use('/auth/v1', await devAuth(db, url));
// Prints what the hourly job would send.
app.post('/dev/send-reminders', async (_req, res) => {
  const emails: object[] = [];
  const result = await sendDueReminders(db, async (email) => void emails.push(email), url, 80);
  res.json({ ...result, emails });
});
app.use(createApp(db, supabaseVerifier(url)));
const server = createServer(app);
const { createServer: createVite } = await import('vite');
const vite = await createVite({ root, server: { middlewareMode: true, ws: { server } } });
app.use(vite.middlewares);
server.listen(port, '127.0.0.1', () => console.log(`Development site: ${url}`));
