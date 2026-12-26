import nodemailer from 'nodemailer';
import { daysBetween, today } from '../shared/dates.ts';
import type { Database } from './database.ts';

export interface Email {
  to: string;
  subject: string;
  text: string;
  html: string;
  unsubscribeUrl: string;
}
export type Send = (email: Email) => Promise<void>;

/** Gmail works without owning a domain. It needs an app password, not the account's own password. */
export function gmailSender(user: string, password: string): Send {
  const transport = nodemailer.createTransport({ host: 'smtp.gmail.com', port: 465, secure: true, auth: { user, pass: password.replaceAll(' ', '') } });
  return async ({ unsubscribeUrl, ...email }) => {
    await transport.sendMail({
      from: { name: 'Application tracker', address: user },
      ...email,
      headers: { 'List-Unsubscribe': `<${unsubscribeUrl}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' },
    });
  };
}

interface Due {
  id: number;
  note: string;
  due_on: string;
  application_id: number;
  role: string;
  company: string;
}

const escape = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

export function reminderEmail(to: string, due: Due[], now: string, appUrl: string, token: string): Email {
  const when = (date: string) => {
    const days = daysBetween(date, now);
    return days === 0 ? 'due today' : days === 1 ? 'due yesterday' : `due ${days} days ago`;
  };
  const link = (d: Due) => `${appUrl}/#/application/${d.application_id}`;
  const stop = `${appUrl}/#/unsubscribe/${token}`;
  return {
    to,
    subject: due.length === 1 ? '1 follow-up is due' : `${due.length} follow-ups are due`,
    text: [
      ...due.map((d) => `${d.note} (${when(d.due_on)})\n${d.role} at ${d.company}\n${link(d)}`),
      `Stop these emails: ${stop}`,
    ].join('\n\n'),
    html: `<div style="font-family:sans-serif;font-size:16px;line-height:1.5;color:#2a1b3f;max-width:560px">
${due.map((d) => `<p><strong>${escape(d.note)}</strong> (${when(d.due_on)})<br><a href="${escape(link(d))}">${escape(d.role)} at ${escape(d.company)}</a></p>`).join('\n')}
<p style="font-size:13px;color:#564b69"><a href="${escape(stop)}" style="color:#564b69">Stop these emails</a></p>
</div>`,
    unsubscribeUrl: `${appUrl}/api/unsubscribe?token=${token}`,
  };
}

const SEND_FROM_HOUR = 8;

/**
 * Emails everyone who has a newly due reminder, at most once a day each, from 8am their time.
 * Safe to run often or twice at once: each person is claimed in the database before sending.
 */
export async function sendDueReminders(db: Database, send: Send, appUrl: string, dailyLimit: number, now = new Date()) {
  const { people, room } = await db.transaction(async (tx) => {
    const sent = await tx.query<{ count: number }>(
      "select count(*)::int as count from tracker.profiles where last_emailed_at > $1::timestamptz - interval '24 hours'",
      [now.toISOString()],
    );
    const candidates = await tx.query<{ user_id: string; email: string; time_zone: string; unsubscribe_token: string; last_emailed_on: string | null }>(
      `select p.user_id, u.email, p.time_zone, p.unsubscribe_token, p.last_emailed_on::text
       from tracker.profiles p join auth.users u on u.id = p.user_id
       where p.email_reminders and u.email_confirmed_at is not null and u.email <> '' and exists (
         select 1 from tracker.reminders r join tracker.applications a on a.id = r.application_id
         where r.user_id = p.user_id and not r.done and r.emailed_at is null
           and r.due_on <= ($1::timestamptz at time zone 'UTC')::date + 1 and a.status not in ('rejected', 'withdrawn'))
       order by p.last_emailed_at nulls first`,
      [now.toISOString()],
    );
    return { people: candidates.rows, room: dailyLimit - sent.rows[0].count };
  });

  const result = { sent: 0, failed: 0 };
  for (const person of people) {
    if (result.sent + result.failed >= room) break;
    const localToday = today(person.time_zone, now);
    const localHour = Number(new Intl.DateTimeFormat('en-GB', { timeZone: person.time_zone, hour: '2-digit', hourCycle: 'h23' }).format(now));
    if (localHour < SEND_FROM_HOUR) continue;

    const claim = await db.transaction(async (tx) => {
      const claimed = await tx.query(
        `update tracker.profiles set last_emailed_on = $2, last_emailed_at = $3
         where user_id = $1 and email_reminders and (last_emailed_on is null or last_emailed_on < $2) returning 1`,
        [person.user_id, localToday, now.toISOString()],
      );
      if (!claimed.rows.length) return null;
      const due = await tx.query<Due & { fresh: boolean }>(
        `select r.id, r.note, r.due_on::text, r.application_id, a.role, a.company, r.emailed_at is null as fresh
         from tracker.reminders r join tracker.applications a on a.id = r.application_id
         where r.user_id = $1 and not r.done and r.due_on <= $2 and a.status not in ('rejected', 'withdrawn')
         order by r.due_on, r.id limit 50`,
        [person.user_id, localToday],
      );
      const fresh = due.rows.filter((d) => d.fresh).map((d) => d.id);
      if (fresh.length) await tx.query('update tracker.reminders set emailed_at = $2 where id = any($1::int[])', [fresh, now.toISOString()]);
      return { due: due.rows, fresh };
    });
    if (!claim) continue;

    const release = () =>
      db.transaction(async (tx) => {
        await tx.query('update tracker.profiles set last_emailed_on = $2, last_emailed_at = null where user_id = $1', [
          person.user_id, person.last_emailed_on,
        ]);
        await tx.query('update tracker.reminders set emailed_at = null where id = any($1::int[])', [claim.fresh]);
      });
    if (!claim.fresh.length) {
      await release();
      continue;
    }
    try {
      await send(reminderEmail(person.email, claim.due, localToday, appUrl, person.unsubscribe_token));
      result.sent++;
    } catch (error) {
      // Try again on the next run. Log no address: only what the mail server said.
      console.error('Reminder email failed:', (error as { code?: string }).code ?? 'unknown', (error as { responseCode?: number }).responseCode ?? '');
      result.failed++;
      await release();
    }
  }
  return result;
}

export async function unsubscribe(db: Database, token: string): Promise<boolean> {
  if (!/^[0-9a-f-]{36}$/i.test(token)) return false;
  const { rows } = await db.transaction((tx) =>
    tx.query('update tracker.profiles set email_reminders = false where unsubscribe_token = $1 returning 1', [token]),
  );
  return rows.length > 0;
}
