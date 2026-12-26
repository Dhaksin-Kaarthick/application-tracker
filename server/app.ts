import express, { type ErrorRequestHandler, type Request } from 'express';
import { isDate } from '../shared/dates.ts';
import { STATUSES, type ApplicationFields, type Status } from '../shared/types.ts';
import { calendarFile } from './calendar.ts';
import { readCv } from './cv.ts';
import { FIELDS, type Store } from './db.ts';
import { UserError } from './errors.ts';

const LOCAL = /^(localhost|127\.0\.0\.1)(:\d+)?$/;

function text(value: unknown, label: string, max: number): string {
  if (typeof value !== 'string') throw new UserError(`${label} must be text.`);
  if (value.length > max) throw new UserError(`${label} is too long. Keep it under ${max.toLocaleString('en')} characters.`);
  return value.trim();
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
    out[field] = text(value, label, field === 'job_description' || field === 'notes' ? 50_000 : 500);
  }
  if (out.company === '') throw new UserError('Enter the company name.');
  if (out.role === '') throw new UserError('Enter the job title.');
  if (out.url && !/^https?:\/\//i.test(out.url)) {
    if (/^[\w-]+(\.[\w-]+)+([/?#]|$)/.test(out.url)) out.url = `https://${out.url}`;
    else throw new UserError('The job link should start with https://');
  }
  return out;
}

const idOf = (req: Request) => Number(req.params.id);

export function createApp(store: Store) {
  const app = express();
  app.disable('x-powered-by');

  // There is no login, so refuse requests other websites could make through the browser.
  app.use((req, res, next) => {
    const origin = req.headers.origin;
    const sameOrigin = !origin || origin === `http://${req.headers.host}`;
    if (!LOCAL.test(req.headers.host ?? '') || !sameOrigin) {
      res.status(403).json({ error: 'This app only accepts requests from your own computer.' });
      return;
    }
    next();
  });

  const api = express.Router();
  api.use(express.json({ limit: '1mb' }));

  api.get('/state', (_req, res) => {
    res.json(store.state());
  });

  api.post('/applications', (req, res) => {
    const body = req.body ?? {};
    const { company, role, ...rest } = fields(body);
    if (!company) throw new UserError('Enter the company name.');
    if (!role) throw new UserError('Enter the job title.');
    const id = store.create({
      url: '', location: '', salary: '', contact: '', notes: '', job_description: '', applied_on: null,
      ...rest,
      company,
      role,
      status: status(body.status ?? 'applied'),
      status_on: body.status_on ? date(body.status_on, 'The status date') : null,
      follow_up_on: body.follow_up_on ? date(body.follow_up_on, 'Follow-up date') : null,
    });
    res.status(201).json({ id, state: store.state() });
  });

  /** Every change answers with the whole state, so the page never shows stale data. */
  const reply = (res: express.Response, found: boolean) => {
    if (found) res.json(store.state());
    else res.status(404).json({ error: 'That item no longer exists. Reload the page.' });
  };

  api.patch('/applications/:id', (req, res) => {
    const body = req.body ?? {};
    reply(res, store.update(idOf(req), { ...fields(body), ...(body.status !== undefined && { status: status(body.status) }) }));
  });

  api.delete('/applications/:id', (req, res) => reply(res, store.remove(idOf(req))));

  api.post('/applications/:id/reminders', (req, res) => {
    const dueOn = date(req.body?.due_on, 'Reminder date');
    const note = text(req.body?.note ?? '', 'Reminder', 200) || 'Follow up';
    const found = store.exists(idOf(req));
    if (found) store.addReminder(idOf(req), dueOn, note);
    reply(res, found);
  });

  api.patch('/reminders/:id', (req, res) => {
    const { due_on, done } = req.body ?? {};
    if (done !== undefined && typeof done !== 'boolean') throw new UserError('Done must be true or false.');
    reply(res, store.updateReminder(idOf(req), { done, due_on: due_on === undefined ? undefined : date(due_on, 'Reminder date') }));
  });

  api.patch('/events/:id', (req, res) => {
    reply(res, store.moveEvent(idOf(req), date(req.body?.date, 'The date')));
  });

  api.delete('/reminders/:id', (req, res) => reply(res, store.removeReminder(idOf(req))));

  api.get('/reminders/:id/calendar.ics', (req, res) => {
    const reminder = store.reminderForCalendar(idOf(req));
    if (!reminder) return reply(res, false);
    res.type('text/calendar').attachment('follow-up.ics').send(calendarFile(reminder));
  });

  api.put('/cv', (req, res) => {
    const cv = text(req.body?.text, 'Your CV', 200_000);
    if (cv.length < 40) throw new UserError('Paste the full text of your CV.');
    store.saveCv('Pasted CV', cv);
    reply(res, true);
  });

  api.post('/cv/upload', express.raw({ type: 'application/octet-stream', limit: '10mb' }), async (req, res) => {
    let name = 'CV';
    try {
      name = decodeURIComponent(String(req.headers['x-file-name'] ?? 'CV')).slice(0, 200);
    } catch {
      // A malformed name fails the file type check in readCv.
    }
    if (!Buffer.isBuffer(req.body)) throw new UserError('Choose a file to upload.');
    store.saveCv(name, await readCv(name, req.body));
    reply(res, true);
  });

  api.use((_req, res) => {
    res.status(404).json({ error: 'Not found.' });
  });

  const onError: ErrorRequestHandler = (error, _req, res, _next) => {
    if (error instanceof UserError) res.status(400).json({ error: error.message });
    else if (error?.type === 'entity.too.large') res.status(413).json({ error: 'That’s too large. The limit for a CV file is 10 MB.' });
    else if (error?.status >= 400 && error.status < 500) res.status(error.status).json({ error: 'The request couldn’t be read.' });
    else {
      console.error(error);
      res.status(500).json({ error: 'The change wasn’t saved. Check the window where the tracker is running for details.' });
    }
  };
  api.use(onError);
  app.use('/api', api);
  return app;
}
