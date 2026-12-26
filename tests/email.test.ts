import assert from 'node:assert/strict';
import { after, beforeEach, test } from 'node:test';
import { localDatabase } from '../dev/database.ts';
import { sendDueReminders, unsubscribe, type Email } from '../server/email.ts';

const db = await localDatabase();
after(() => db.close());
beforeEach(() => db.transaction((tx) => tx.query('delete from auth.users')));

const sql = <T = any>(text: string, params?: unknown[]) => db.transaction(async (tx) => (await tx.query<T>(text, params)).rows);

async function person(email: string, zone: string, due: string, extra: { status?: string; confirmed?: boolean } = {}) {
  const [{ id }] = await sql('insert into auth.users (email, email_confirmed_at) values ($1, $2) returning id', [email, extra.confirmed === false ? null : '2026-01-01']);
  await sql('insert into tracker.profiles (user_id, time_zone) values ($1, $2)', [id, zone]);
  const [a] = await sql("insert into tracker.applications (user_id, company, role, status) values ($1, '<b>Acme</b>', 'Dev', $2) returning id", [id, extra.status ?? 'applied']);
  await sql("insert into tracker.reminders (user_id, application_id, due_on, note) values ($1, $2, $3, 'Follow up')", [id, a.id, due]);
  return id as string;
}

async function run(at: string, limit = 80, fail = false) {
  const emails: Email[] = [];
  const send = async (email: Email) => {
    if (fail) throw new Error('mail server down');
    emails.push(email);
  };
  const result = await sendDueReminders(db, send, 'https://site.example', limit, new Date(at));
  return { ...result, emails, to: emails.map((e) => e.to).sort() };
}

test('sends once, in the morning where each person lives', async () => {
  await person('kolkata@example.com', 'Asia/Kolkata', '2027-03-10');
  await person('la@example.com', 'America/Los_Angeles', '2027-03-10');
  assert.deepEqual((await run('2027-03-10T02:00Z')).to, []); // 07:30 in Kolkata
  assert.deepEqual((await run('2027-03-10T03:00Z')).to, ['kolkata@example.com']); // 08:30 there, still 9 March in LA
  assert.deepEqual((await run('2027-03-10T04:00Z')).to, []);
  assert.deepEqual((await run('2027-03-10T17:00Z')).to, ['la@example.com']);
  assert.deepEqual((await run('2027-03-11T17:00Z')).to, []); // no daily nagging about the same reminder
});

test('skips people it should not email', async () => {
  await person('closed@example.com', 'UTC', '2027-03-10', { status: 'rejected' });
  await person('unconfirmed@example.com', 'UTC', '2027-03-10', { confirmed: false });
  await person('later@example.com', 'UTC', '2027-03-11');
  const off = await person('off@example.com', 'UTC', '2027-03-10');
  const [{ unsubscribe_token }] = await sql('select unsubscribe_token from tracker.profiles where user_id = $1', [off]);
  assert.equal(await unsubscribe(db, unsubscribe_token), true);
  assert.equal(await unsubscribe(db, crypto.randomUUID()), false);
  assert.equal(await unsubscribe(db, 'nonsense'), false);
  assert.deepEqual((await run('2027-03-10T12:00Z')).to, []);
});

test('two runs at once never send twice', async () => {
  await person('a@example.com', 'UTC', '2027-03-10');
  const [one, two] = await Promise.all([run('2027-03-10T12:00Z'), run('2027-03-10T12:00Z')]);
  assert.equal(one.sent + two.sent, 1);
});

test('a failed email is tried again next time', async () => {
  await person('a@example.com', 'UTC', '2027-03-10');
  assert.equal((await run('2027-03-10T12:00Z', 80, true)).failed, 1);
  assert.equal((await run('2027-03-10T13:00Z')).sent, 1);
});

test('stops at the daily limit, then carries on the next day', async () => {
  for (const n of [1, 2, 3]) await person(`p${n}@example.com`, 'UTC', '2027-03-10');
  assert.equal((await run('2027-03-10T08:00Z', 2)).sent, 2);
  assert.equal((await run('2027-03-10T09:00Z', 2)).sent, 0);
  assert.equal((await run('2027-03-11T10:00Z', 2)).sent, 1);
});

test('text from the user is made safe in the email', async () => {
  await person('a@example.com', 'UTC', '2027-03-09');
  const { emails: [email] } = await run('2027-03-10T12:00Z');
  assert.equal(email.subject, '1 follow-up is due');
  assert.match(email.html, /Dev at &lt;b&gt;Acme&lt;\/b&gt;/);
  assert.match(email.text, /Follow up \(due yesterday\)/);
  assert.match(email.unsubscribeUrl, /^https:\/\/site\.example\/api\/unsubscribe\?token=/);
});
