import express from 'express';
import { existsSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { createApp } from './app.ts';
import { Store } from './db.ts';

const root = join(import.meta.dirname, '..');
const port = Number(process.env.PORT ?? 4173);
const store = new Store(join(process.env.DATA_DIR ?? join(root, 'data'), 'tracker.db'));
const app = createApp(store);
const server = createServer(app);

if (process.argv.includes('--dev')) {
  const { createServer: createVite } = await import('vite');
  const vite = await createVite({ root, server: { middlewareMode: true, hmr: { server } } });
  app.use(vite.middlewares);
} else {
  const dist = join(root, 'dist');
  if (!existsSync(dist)) {
    console.error('The interface hasn’t been built yet. Run "npm run build" first, or use "npm run dev".');
    process.exit(1);
  }
  app.use(express.static(dist));
}

server.on('error', (error: NodeJS.ErrnoException) => {
  console.error(error.code === 'EADDRINUSE' ? `Port ${port} is in use. The tracker may already be running.` : error);
  process.exit(1);
});
server.listen(port, '127.0.0.1', () => console.log(`Application tracker: http://localhost:${port}`));
