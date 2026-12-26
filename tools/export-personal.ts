// Turns the personal tracker's database into a file the website can import (Settings, Import data).
// Usage: npm run export-personal -- ../data/tracker.db my-data.json
import { writeFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';

const [from, to] = process.argv.slice(2);
if (!from || !to) throw new Error('Usage: npm run export-personal -- <tracker.db> <output.json>');
const db = new DatabaseSync(from, { readOnly: true });
const events = db.prepare('SELECT status, date FROM events WHERE application_id = ? ORDER BY date, id');
const reminders = db.prepare('SELECT due_on, note, done FROM reminders WHERE application_id = ? ORDER BY due_on, id');
const applications = db.prepare('SELECT * FROM applications ORDER BY id').all().map(({ id, ...application }) => ({
  ...application,
  events: events.all(id!),
  reminders: reminders.all(id!).map((r) => ({ ...r, done: Boolean(r.done) })),
}));
const cv = db.prepare('SELECT name, text FROM cv').get() ?? null;
writeFileSync(to, JSON.stringify({ applications, cv }, null, 2));
console.log(`Saved ${applications.length} applications${cv ? ' and your CV' : ''} to ${to}`);
