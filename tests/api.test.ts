import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { after, before, test } from 'node:test';
import { createApp } from '../server/app.ts';
import { localDatabase } from '../dev/database.ts';
import { calendarFile } from '../shared/calendar.ts';
import { addDays, today } from '../shared/dates.ts';

const db = await localDatabase();
const newUser = async (email: string) =>
  (await db.transaction((tx) => tx.query<{ id: string }>('insert into auth.users (email, email_confirmed_at) values ($1, now()) returning id', [email]))).rows[0].id;
const alice = await newUser('alice@example.com');
const bob = await newUser('bob@example.com');
// Tokens are checked for real in auth.test.ts; here a token is simply the user's id.
const server = createServer(createApp(db, async (token) => (/^[0-9a-f-]{36}$/.test(token) ? { id: token, email: 'someone@example.com' } : null)));
let base = '';
const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;

before(async () => {
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
});
after(() => {
  server.close();
  return db.close();
});

async function call(method: string, path: string, body?: unknown, user = alice) {
  const res = await fetch(base + path, {
    method,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${user}`, 'X-Time-Zone': zone },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: res.status, body: (await res.json()) as any };
}

test('create, move through statuses, and delete', async () => {
  const applied = addDays(today(), -10);
  const { status, body } = await call('POST', '/applications', {
    company: 'Acme', role: 'Engineer', status: 'applied', applied_on: applied, follow_up_on: today(), url: 'acme.com/jobs',
  });
  assert.equal(status, 201);
  const get = (state: any) => state.applications.find((a: any) => a.id === body.id);
  assert.equal(get(body.state).url, 'https://acme.com/jobs');
  assert.deepEqual(get(body.state).events.map((e: any) => [e.status, e.date]), [['applied', applied]]);
  assert.equal(get(body.state).reminders[0].due_on, today());

  const moved = await call('PATCH', `/applications/${body.id}`, { status: 'interview' });
  assert.equal(get(moved.body).status, 'interview');
  assert.equal(get(moved.body).events.length, 2);

  const redated = await call('PATCH', `/applications/${body.id}`, { applied_on: addDays(applied, -2) });
  assert.equal(get(redated.body).events[0].date, addDays(applied, -2));

  const removed = await call('DELETE', `/applications/${body.id}`);
  assert.equal(get(removed.body), undefined);
  assert.equal((await call('DELETE', `/applications/${body.id}`)).status, 404);
});

test('applying to a saved job sets the date and a follow-up in a week', async () => {
  const { body } = await call('POST', '/applications', { company: 'B', role: 'Dev', status: 'saved', follow_up_on: today() });
  assert.equal(body.state.applications[0].applied_on, null);
  const { body: state } = await call('PATCH', `/applications/${body.id}`, { status: 'applied' });
  const app = state.applications.find((a: any) => a.id === body.id);
  assert.equal(app.applied_on, today());
  assert.deepEqual(app.reminders.map((r: any) => [r.due_on, r.done]), [[today(), true], [addDays(today(), 7), false]]);
});

test('reminders: add, postpone, finish, export', async () => {
  const { body } = await call('POST', '/applications', { company: 'Semi; Co', role: 'Dev', contact: 'Sam' });
  const added = await call('POST', `/applications/${body.id}/reminders`, { due_on: '2027-02-28', note: 'Call, then email' });
  const find = (state: any) => state.applications.find((a: any) => a.id === body.id).reminders[0];
  const { id } = find(added.body);
  assert.equal(find((await call('PATCH', `/reminders/${id}`, { due_on: '2027-03-01' })).body).due_on, '2027-03-01');
  assert.equal(find((await call('PATCH', `/reminders/${id}`, { done: true })).body).done, true);
  const ics = calendarFile({ ...find((await call('GET', '/state')).body), company: 'Semi; Co', role: 'Dev', contact: 'Sam' });
  assert.match(ics, /DTSTART;VALUE=DATE:20270301\r\nDTEND;VALUE=DATE:20270302/);
  assert.match(ics, /SUMMARY:Call\\, then email: Dev at Semi\\; Co/);
});

test('rejects bad input', async () => {
  for (const bad of [
    { role: 'x' },
    { company: 'x', role: ' ' },
    { company: 'x', role: 'x', status: 'nope' },
    { company: 'x', role: 'x', applied_on: '2026-02-31' },
    { company: 'x', role: 'x', url: 'javascript:alert(1)' },
  ]) {
    assert.equal((await call('POST', '/applications', bad)).status, 400, JSON.stringify(bad));
  }
});

test('CV text and uploads feed the comparison', async () => {
  const { body } = await call('POST', '/applications', { company: 'C', role: 'Dev', job_description: 'Must know React and Docker' });
  const upload = (name: string, data: string) =>
    fetch(`${base}/cv/upload`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/octet-stream', 'X-File-Name': encodeURIComponent(name), Authorization: `Bearer ${alice}` },
      body: data,
    });
  const ok = await upload('résumé.txt', 'Front-end developer with five years of React experience.');
  const state = (await ok.json()) as any;
  assert.equal(state.cv.name, 'résumé.txt');
  assert.equal(state.applications.find((a: any) => a.id === body.id).match.score, 50);
  assert.equal((await upload('cv.exe', 'x'.repeat(100))).status, 400);
  assert.equal((await upload('cv.pdf', 'not really a pdf, just some text in here')).status, 400);
});

test('people can never see or change each other’s data', async () => {
  const { body } = await call('POST', '/applications', { company: 'Secret', role: 'Spy', follow_up_on: today() });
  await call('PUT', '/cv', { text: 'A private CV that only Alice should ever be able to read.' });
  const mine = body.state.applications[0];

  const theirs = (await call('GET', '/state', undefined, bob)).body;
  assert.deepEqual([theirs.applications, theirs.cv], [[], null]);
  for (const [method, path, data] of [
    ['PATCH', `/applications/${mine.id}`, { company: 'Hacked' }],
    ['PATCH', `/applications/${mine.id}`, { status: 'rejected' }],
    ['DELETE', `/applications/${mine.id}`],
    ['POST', `/applications/${mine.id}/reminders`, { due_on: today() }],
    ['PATCH', `/reminders/${mine.reminders[0].id}`, { done: true }],
    ['DELETE', `/reminders/${mine.reminders[0].id}`],
    ['PATCH', `/events/${mine.events[0].id}`, { date: addDays(today(), -3) }],
    ['DELETE', '/cv'],
  ] as const) {
    assert.equal((await call(method, path, data, bob)).status, 404, `${method} ${path}`);
  }
  const after = (await call('GET', '/state')).body;
  assert.deepEqual(after.applications.find((a: any) => a.id === mine.id), { ...mine, match: null });
  assert.match(after.cv.text, /private CV/);
});

test('the database itself blocks access across users', async () => {
  const { asUser } = await import('../server/database.ts');
  const { rows } = await db.transaction((tx) => tx.query<{ id: number }>('select id from tracker.applications where user_id = $1 limit 1', [alice]));
  const seen = await asUser(db, bob, (tx) => tx.query('select 1 from tracker.applications'));
  assert.equal(seen.rows.length, 0);
  // Naming another owner, or attaching to their application, is refused outright.
  await assert.rejects(asUser(db, bob, (tx) => tx.query("insert into tracker.applications (user_id, company, role, status) values ($1, 'x', 'x', 'saved')", [alice])), /row-level security/);
  await assert.rejects(asUser(db, bob, (tx) => tx.query("insert into tracker.reminders (application_id, due_on, note) values ($1, '2027-01-01', 'x')", [rows[0].id])), /foreign key/);
  await assert.rejects(db.transaction(async (tx) => { await tx.query('set local role anon'); await tx.query('select 1 from tracker.cvs'); }), /permission denied/);
});

test('signed-out requests are refused', async () => {
  for (const headers of [{}, { Authorization: 'Bearer nonsense' }] as Record<string, string>[]) {
    assert.equal((await fetch(`${base}/state`, { headers })).status, 401);
    assert.equal((await fetch(`${base}/account`, { method: 'DELETE', headers })).status, 401);
  }
});

test('downloaded data can be imported by another account, whole or not at all', async () => {
  const { applications, cv } = (await call('GET', '/state')).body;
  const carol = await newUser('carol@example.com');
  const file = { applications: applications.toReversed(), cv };
  const { status, body } = await call('POST', '/import', file, carol);
  assert.equal(status, 200);
  const plain = (list: any[]) => list.map(({ company, status, events, reminders }) => [
    company, status, events.map((e: any) => [e.status, e.date]), reminders.map((r: any) => [r.due_on, r.note, r.done]),
  ]);
  assert.deepEqual(plain(body.applications), plain(applications));

  const bad = { applications: [applications[0], { ...applications[0], url: 'javascript:alert(1)' }], cv: null };
  assert.equal((await call('POST', '/import', bad, carol)).status, 400);
  assert.equal((await call('POST', '/import', { hello: 1 }, carol)).status, 400);
  assert.equal((await call('GET', '/state', undefined, carol)).body.applications.length, applications.length);
});

test('deleting an account removes everything it owned, and nothing else', async () => {
  const dave = await newUser('dave@example.com');
  await call('POST', '/applications', { company: 'x', role: 'x', follow_up_on: today() }, dave);
  await call('PUT', '/cv', { text: 'Dave has a CV that is certainly longer than forty characters.' }, dave);
  const before = (await call('GET', '/state')).body.applications.length;
  assert.equal((await call('DELETE', '/account', undefined, dave)).status, 200);
  for (const table of ['profiles', 'applications', 'events', 'reminders', 'cvs']) {
    const { rows } = await db.transaction((tx) => tx.query(`select 1 from tracker.${table} where user_id = $1`, [dave]));
    assert.equal(rows.length, 0, table);
  }
  assert.equal((await call('GET', '/state')).body.applications.length, before);
});

test('status dates can be corrected, but stay in order', async () => {
  const { body } = await call('POST', '/applications', { company: 'D', role: 'Dev', status: 'applied', applied_on: addDays(today(), -20) });
  const app = (state: any) => state.applications.find((a: any) => a.id === body.id);
  await call('PATCH', `/applications/${body.id}`, { status: 'interview' });
  const { body: offered } = await call('PATCH', `/applications/${body.id}`, { status: 'offer' });
  const [applied, interview, offer] = app(offered).events;
  const move = (event: any, days: number) => call('PATCH', `/events/${event.id}`, { date: addDays(today(), days) });

  assert.equal((await move(interview, -9)).status, 200);
  const moved = await move(offer, -2);
  assert.deepEqual(app(moved.body).events.map((e: any) => [e.status, e.date]), [
    ['applied', addDays(today(), -20)], ['interview', addDays(today(), -9)], ['offer', addDays(today(), -2)],
  ]);
  assert.match((await move(offer, -10)).body.error, /offer date can’t be earlier than the interviewing date/);
  assert.match((await move(applied, -5)).body.error, /applied date can’t be later than the interviewing date/);
  assert.match((await move(offer, 1)).body.error, /future/);
  assert.equal((await call('PATCH', '/events/9999', { date: today() })).status, 404);
  assert.equal((await call('PATCH', `/events/${offer.id}`, { date: 'soon' })).status, 400);

  // "Applied on" and the applied event are the same fact, whichever one is edited.
  assert.equal(app((await move(applied, -15)).body).applied_on, addDays(today(), -15));
  assert.equal((await call('PATCH', `/applications/${body.id}`, { applied_on: today() })).status, 400);
  assert.equal(app((await call('GET', '/state')).body).applied_on, addDays(today(), -15));
});

test('a job added mid-process keeps the date it reached that stage', async () => {
  const add = (status_on: string) =>
    call('POST', '/applications', { company: 'E', role: 'Dev', status: 'interview', applied_on: addDays(today(), -10), status_on });
  const { body } = await add(addDays(today(), -4));
  assert.deepEqual(body.state.applications[0].events.map((e: any) => e.date), [addDays(today(), -10), addDays(today(), -4)]);
  const count = body.state.applications.length;
  assert.equal((await add(addDays(today(), -11))).status, 400);
  assert.equal((await add(addDays(today(), 1))).status, 400);
  assert.equal((await call('GET', '/state')).body.applications.length, count);
});
