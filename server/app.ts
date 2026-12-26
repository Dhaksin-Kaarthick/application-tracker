import express, { type ErrorRequestHandler, type Request, type Response } from 'express';
import { isDate, isTimeZone, today } from '../shared/dates.ts';
import { STATUSES, type ApplicationFields, type Status } from '../shared/types.ts';
import type { Verify } from './auth.ts';
import { readCv } from './cv.ts';
import type { Database } from './database.ts';
import { FIELDS, Store, type ImportedApplication } from './db.ts';
import { unsubscribe } from './email.ts';
import { UserError } from './errors.ts';

const LONG_TEXT = 50_000;
const CV_TEXT = 200_000;

function text(value: unknown, label: string, max: number): string {
  if (typeof value !== 'string') throw new UserError(`${label} must be text.`);
  if (value.length > max) throw new UserError(`${label} is too long. Keep it under ${max.toLocaleString('en')} characters.`);
  return value.replaceAll('\0', '').trim();
}

function date(value: unknown, label: string): string {
  if (!isDate(value)) throw new UserError(`${label} isn’t a valid date.`);
  return value;
}

function status(value: unknown): Status {
  if (!STATUSES.includes(value as Status)) throw new UserError('Choose a status from the list.');
  return value as Status;
}

/** Validates whichever application fields are present. */
function fields(body: Record<string, unknown>): Partial<ApplicationFields> {
  const out: Partial<ApplicationFields> = {};
  for (const field of FIELDS) {
    const value = body[field];
    if (value === undefined) continue;
    if (field === 'applied_on') {
      out.applied_on = value === null || value === '' ? null : date(value, 'Applied on');
      continue;
    }
    const label = field[0].toUpperCase() + field.slice(1).replace('_', ' ');
    out[field] = text(value, label, field === 'job_description' || field === 'notes' ? LONG_TEXT : 500);
  }
  if (out.company === '') throw new UserError('Enter the company name.');
  if (out.role === '') throw new UserError('Enter the job title.');
  if (out.url && !/^https?:\/\//i.test(out.url)) {
    if (/^[\w-]+(\.[\w-]+)+([/?#]|$)/.test(out.url)) out.url = `https://${out.url}`;
    else throw new UserError('The job link should start with https://');
  }
  return out;
}

function completeFields(body: Record<string, unknown>): ApplicationFields {
  const { company, role, ...rest } = fields(body);
  if (!company) throw new UserError('Enter the company name.');
  if (!role) throw new UserError('Enter the job title.');
  return { url: '', location: '', salary: '', contact: '', notes: '', job_description: '', applied_on: null, ...rest, company, role };
}

function list(value: unknown, label: string, max: number): Record<string, unknown>[] {
  if (!Array.isArray(value) || value.length > max || value.some((v) => typeof v !== 'object' || v === null)) {
    throw new UserError(`This isn’t a tracker data file, or it has too many ${label}.`);
  }
  return value;
}

function importedApplication(body: Record<string, unknown>): ImportedApplication {
  const events = list(body.events, 'status changes', 200)
    .map((e) => ({ status: status(e.status), date: date(e.date, 'A status date') }));
  if (events.some((e, i) => i > 0 && e.date < events[i - 1].date)) throw new UserError('The file has status dates out of order.');
  const current = status(body.status);
  if (events.at(-1)?.status !== current) throw new UserError('The file has an application whose status doesn’t match its history.');
  return {
    ...completeFields(body),
    status: current,
    events,
    reminders: list(body.reminders, 'reminders', 50).map((r) => ({
      due_on: date(r.due_on, 'A reminder date'),
      note: text(r.note, 'A reminder', 200) || 'Follow up',
      done: r.done === true,
    })),
  };
}

function idOf(req: Request): number {
  const id = Number(req.params.id);
  // Out-of-range ids can't exist; 0 never matches a row.
  return Number.isInteger(id) && id > 0 && id < 2 ** 31 ? id : 0;
}

export function createApp(db: Database, verify: Verify) {
  const app = express();
  app.disable('x-powered-by');
  const api = express.Router();
  api.use((_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });

  // Reached from an email, where nobody is signed in. The token is a long random id.
  api.post('/unsubscribe', async (req, res) => {
    if (await unsubscribe(db, String(req.query.token ?? ''))) res.json({ ok: true });
    else res.status(404).json({ error: 'This link has expired. Sign in and turn off reminder emails in Settings.' });
  });

  // Everything below needs a signed-in user.
  api.use(async (req, res, next) => {
    const token = /^Bearer (\S+)$/.exec(req.headers.authorization ?? '')?.[1];
    const user = token ? await verify(token) : null;
    if (!user) {
      res.status(401).json({ error: 'Your session has ended. Sign in again.' });
      return;
    }
    const zone = req.headers['x-time-zone'];
    const timeZone = isTimeZone(zone) ? zone : 'UTC';
    res.locals.timeZone = timeZone;
    res.locals.store = new Store(db, user, today(timeZone));
    next();
  });
  const storeOf = (res: Response) => res.locals.store as Store;
  const stateOf = (res: Response) => storeOf(res).state(res.locals.timeZone);
  /** Every change answers with the whole state, so the page never shows stale data. */
  const reply = async (res: Response, found: boolean) => {
    if (found) res.json(await stateOf(res));
    else res.status(404).json({ error: 'That item no longer exists. Reload the page.' });
  };

  // Its own size limit, so it comes before the general JSON reader.
  api.post('/import', express.json({ limit: '4mb' }), async (req, res) => {
    const cv = req.body?.cv;
    await storeOf(res).importAll(
      list(req.body?.applications, 'applications', 500).map(importedApplication),
      cv ? { name: text(cv.name, 'The CV name', 200), text: text(cv.text, 'The CV', CV_TEXT) } : null,
    );
    await reply(res, true);
  });

  api.use(express.json({ limit: '1mb' }));

  api.get('/state', (_req, res) => reply(res, true));

  api.post('/applications', async (req, res) => {
    const body = req.body ?? {};
    const id = await storeOf(res).create({
      ...completeFields(body),
      status: status(body.status ?? 'applied'),
      status_on: body.status_on ? date(body.status_on, 'The status date') : null,
      follow_up_on: body.follow_up_on ? date(body.follow_up_on, 'Follow-up date') : null,
    });
    res.status(201).json({ id, state: await stateOf(res) });
  });

  api.patch('/applications/:id', async (req, res) => {
    const body = req.body ?? {};
    const changes = { ...fields(body), ...(body.status !== undefined && { status: status(body.status) }) };
    await reply(res, await storeOf(res).update(idOf(req), changes));
  });

  api.delete('/applications/:id', async (req, res) => reply(res, await storeOf(res).remove(idOf(req))));

  api.post('/applications/:id/reminders', async (req, res) => {
    const dueOn = date(req.body?.due_on, 'Reminder date');
    const note = text(req.body?.note ?? '', 'Reminder', 200) || 'Follow up';
    await reply(res, await storeOf(res).addReminder(idOf(req), dueOn, note));
  });

  api.patch('/reminders/:id', async (req, res) => {
    const { due_on, done } = req.body ?? {};
    if (done !== undefined && typeof done !== 'boolean') throw new UserError('Done must be true or false.');
    const dueOn = due_on === undefined ? undefined : date(due_on, 'Reminder date');
    await reply(res, await storeOf(res).updateReminder(idOf(req), { done, due_on: dueOn }));
  });

  api.delete('/reminders/:id', async (req, res) => reply(res, await storeOf(res).removeReminder(idOf(req))));

  api.patch('/events/:id', async (req, res) => {
    await reply(res, await storeOf(res).moveEvent(idOf(req), date(req.body?.date, 'The date')));
  });

  api.put('/cv', async (req, res) => {
    const cv = text(req.body?.text, 'Your CV', CV_TEXT);
    if (cv.length < 40) throw new UserError('Paste the full text of your CV.');
    await storeOf(res).saveCv('Pasted CV', cv);
    await reply(res, true);
  });

  api.delete('/cv', async (_req, res) => reply(res, await storeOf(res).removeCv()));

  api.post('/cv/upload', express.raw({ type: 'application/octet-stream', limit: '4mb' }), async (req, res) => {
    let name = 'CV';
    try {
      name = text(decodeURIComponent(String(req.headers['x-file-name'] ?? 'CV')).slice(0, 200), 'The file name', 200);
    } catch {
      // A malformed name fails the file type check in readCv.
    }
    if (!Buffer.isBuffer(req.body)) throw new UserError('Choose a file to upload.');
    await storeOf(res).saveCv(name, text(await readCv(name, req.body), 'Your CV', CV_TEXT));
    await reply(res, true);
  });

  api.patch('/settings', async (req, res) => {
    if (typeof req.body?.email_reminders !== 'boolean') throw new UserError('Choose on or off.');
    await storeOf(res).setEmailReminders(req.body.email_reminders);
    await reply(res, true);
  });

  api.delete('/account', async (_req, res) => {
    await storeOf(res).deleteAccount();
    res.json({ ok: true });
  });

  api.use((_req, res) => {
    res.status(404).json({ error: 'Not found.' });
  });

  const onError: ErrorRequestHandler = (error, _req, res, _next) => {
    if (error instanceof UserError) res.status(400).json({ error: error.message });
    else if (error?.type === 'entity.too.large') res.status(413).json({ error: 'That file is too large. The limit is 4 MB.' });
    else if (error?.status >= 400 && error.status < 500) res.status(error.status).json({ error: 'The request couldn’t be read.' });
    else {
      // Database errors can quote the row, which may hold CV text. Log only what's safe.
      console.error('Request failed:', error?.code ?? error?.name, error?.stack?.split('\n').slice(1, 5).join('\n'));
      res.status(500).json({ error: 'Something went wrong and the change wasn’t saved. Try again in a minute.' });
    }
  };
  api.use(onError);
  app.use('/api', api);
  return app;
}
