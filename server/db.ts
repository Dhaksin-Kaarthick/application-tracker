import { addDays } from '../shared/dates.ts';
import {
  STATUS_LABEL, type Application, type ApplicationFields, type AppState, type Cv, type Reminder, type Status, type StatusEvent,
} from '../shared/types.ts';
import { asUser, type Database, type Tx } from './database.ts';
import { UserError } from './errors.ts';
import { compare, cvSkills } from './match.ts';

export const FIELDS = [
  'company', 'role', 'url', 'location', 'salary', 'contact', 'notes', 'job_description', 'applied_on',
] as const satisfies readonly (keyof ApplicationFields)[];

const MAX_APPLICATIONS = 500;
const MAX_REMINDERS = 50;

export interface NewApplication extends ApplicationFields {
  status: Status;
  /** When it reached `status`, if that came after applying. Defaults to today. */
  status_on: string | null;
  follow_up_on: string | null;
}

/** An application from a data file, with its whole history. */
export interface ImportedApplication extends ApplicationFields {
  status: Status;
  events: { status: Status; date: string }[];
  reminders: { due_on: string; note: string; done: boolean }[];
}

export interface User {
  id: string;
  email: string;
}

type Child<T> = T & { application_id: number };

/** One person's data. Row level security limits every query here to rows they own. */
export class Store {
  private db: Database;
  private user: User;
  /** Today's date where the user is. */
  private today: string;

  constructor(db: Database, user: User, today: string) {
    this.db = db;
    this.user = user;
    this.today = today;
  }

  private run<T>(work: (tx: Tx) => Promise<T>): Promise<T> {
    return asUser(this.db, this.user.id, work);
  }

  state(timeZone: string): Promise<AppState> {
    return this.run(async (tx) => {
      const profile = await tx.query<{ email_reminders: boolean; time_zone: string }>('select email_reminders, time_zone from tracker.profiles');
      if (profile.rows[0]?.time_zone !== timeZone) {
        await tx.query(
          `insert into tracker.profiles (user_id, time_zone) values ($1, $2)
           on conflict (user_id) do update set time_zone = excluded.time_zone`,
          [this.user.id, timeZone],
        );
      }
      const cvRow = (await tx.query<Omit<Cv, 'skills'>>('select name, text, updated_on::text from tracker.cvs')).rows[0];
      const events = await tx.query<Child<StatusEvent>>(
        'select id, application_id, status, date::text from tracker.events order by events.date, id',
      );
      const reminders = await tx.query<Child<Reminder>>(
        'select id, application_id, due_on::text, note, done from tracker.reminders order by reminders.due_on, id',
      );
      const applications = await tx.query<Omit<Application, 'events' | 'reminders' | 'match'>>(
        `select id, company, role, url, location, salary, contact, notes, job_description, applied_on::text, status
         from tracker.applications order by id desc`,
      );
      const cv = cvRow ? { ...cvRow, skills: cvSkills(cvRow.text) } : null;
      const eventsOf = Map.groupBy(events.rows, (e) => e.application_id);
      const remindersOf = Map.groupBy(reminders.rows, (r) => r.application_id);
      return {
        cv,
        settings: { email: this.user.email, email_reminders: profile.rows[0]?.email_reminders ?? true },
        applications: applications.rows.map((row) => ({
          ...row,
          events: (eventsOf.get(row.id) ?? []).map(({ application_id: _, ...event }) => event),
          reminders: (remindersOf.get(row.id) ?? []).map(({ application_id: _, ...reminder }) => reminder),
          match: cv && row.job_description.trim() ? compare(cv.text, row.job_description) : null,
        })),
      };
    });
  }

  private async insertApplication(tx: Tx, input: ApplicationFields & { status: Status }): Promise<number> {
    const { rows } = await tx.query<{ id: number }>(
      `insert into tracker.applications (${FIELDS.join(', ')}, status)
       values (${FIELDS.map((_, i) => `$${i + 1}`).join(', ')}, $${FIELDS.length + 1}) returning id`,
      [...FIELDS.map((f) => input[f]), input.status],
    );
    return rows[0].id;
  }

  private async checkRoom(tx: Tx, adding: number) {
    const { rows } = await tx.query<{ count: number }>('select count(*)::int as count from tracker.applications');
    if (rows[0].count + adding > MAX_APPLICATIONS) {
      throw new UserError(`You can keep up to ${MAX_APPLICATIONS} applications. Delete some old ones first.`);
    }
  }

  private addEvent(tx: Tx, applicationId: number, status: Status, date: string) {
    return tx.query('insert into tracker.events (application_id, status, date) values ($1, $2, $3)', [applicationId, status, date]);
  }

  private insertReminder(tx: Tx, applicationId: number, dueOn: string, note: string, done = false) {
    return tx.query('insert into tracker.reminders (application_id, due_on, note, done) values ($1, $2, $3, $4)', [
      applicationId, dueOn, note, done,
    ]);
  }

  create(input: NewApplication): Promise<number> {
    return this.run(async (tx) => {
      await this.checkRoom(tx, 1);
      const appliedOn = input.status === 'saved' ? null : (input.applied_on ?? this.today);
      if (appliedOn && appliedOn > this.today) throw new UserError('The applied date can’t be in the future.');
      const id = await this.insertApplication(tx, { ...input, applied_on: appliedOn });
      if (appliedOn) await this.addEvent(tx, id, 'applied', appliedOn);
      if (input.status !== 'applied') {
        const statusOn = input.status_on ?? this.today;
        if (statusOn > this.today) throw new UserError('The status date can’t be in the future.');
        if (appliedOn && statusOn < appliedOn) {
          throw new UserError(`The ${STATUS_LABEL[input.status].toLowerCase()} date can’t be before the date you applied.`);
        }
        await this.addEvent(tx, id, input.status, statusOn);
      }
      if (input.follow_up_on) {
        await this.insertReminder(tx, id, input.follow_up_on, input.status === 'saved' ? 'Send application' : 'Follow up');
      }
      return id;
    });
  }

  importAll(applications: ImportedApplication[], cv: { name: string; text: string } | null): Promise<void> {
    return this.run(async (tx) => {
      await this.checkRoom(tx, applications.length);
      for (const application of applications) {
        const id = await this.insertApplication(tx, application);
        for (const e of application.events) await this.addEvent(tx, id, e.status, e.date);
        for (const r of application.reminders) await this.insertReminder(tx, id, r.due_on, r.note, r.done);
      }
      if (cv) await this.writeCv(tx, cv.name, cv.text);
    });
  }

  /** Changes when a status was reached. Returns false when it doesn't exist. */
  moveEvent(eventId: number, date: string): Promise<boolean> {
    return this.run(async (tx) => {
      const { rows } = await tx.query<{ application_id: number }>('select application_id from tracker.events where id = $1', [eventId]);
      if (!rows.length) return false;
      const applicationId = rows[0].application_id;
      await this.setEventDate(tx, applicationId, eventId, date);
      // The "Applied on" detail is the date of the first application event.
      await tx.query(
        `update tracker.applications set applied_on = $1 where id = $2 and $3 =
           (select id from tracker.events where application_id = $2 and status = 'applied' order by date, id limit 1)`,
        [date, applicationId, eventId],
      );
      return true;
    });
  }

  /** History is read in date order, so a date may not jump past the stages around it. */
  private async setEventDate(tx: Tx, applicationId: number, eventId: number, date: string) {
    const { rows: events } = await tx.query<StatusEvent>(
      'select id, status, date::text from tracker.events where application_id = $1 order by events.date, id',
      [applicationId],
    );
    const index = events.findIndex((e) => e.id === eventId);
    const before = events[index - 1];
    const after = events[index + 1];
    const label = STATUS_LABEL[events[index].status].toLowerCase();
    if (date > this.today) throw new UserError(`The ${label} date can’t be in the future.`);
    if (before && date < before.date) {
      throw new UserError(`The ${label} date can’t be earlier than the ${STATUS_LABEL[before.status].toLowerCase()} date.`);
    }
    if (after && date > after.date) {
      throw new UserError(`The ${label} date can’t be later than the ${STATUS_LABEL[after.status].toLowerCase()} date.`);
    }
    await tx.query('update tracker.events set date = $1 where id = $2', [date, eventId]);
  }

  /** Returns false when the application doesn't exist. */
  update(id: number, changes: Partial<ApplicationFields> & { status?: Status }): Promise<boolean> {
    return this.run(async (tx) => {
      const { rows } = await tx.query<{ status: Status; applied_on: string | null }>(
        'select status, applied_on::text from tracker.applications where id = $1 for update',
        [id],
      );
      const current = rows[0];
      if (!current) return false;

      const changed = FIELDS.filter((f) => changes[f] !== undefined);
      if (changed.length) {
        await tx.query(
          `update tracker.applications set ${changed.map((f, i) => `${f} = $${i + 2}`).join(', ')} where id = $1`,
          [id, ...changed.map((f) => changes[f])],
        );
      }
      if (changes.applied_on && changes.applied_on !== current.applied_on) {
        const first = await tx.query<{ id: number }>(
          "select id from tracker.events where application_id = $1 and status = 'applied' order by date, id limit 1",
          [id],
        );
        if (first.rows.length) await this.setEventDate(tx, id, first.rows[0].id, changes.applied_on);
      }

      if (changes.status && changes.status !== current.status) {
        await tx.query('update tracker.applications set status = $1 where id = $2', [changes.status, id]);
        await this.addEvent(tx, id, changes.status, this.today);
        if (changes.status === 'applied' && !current.applied_on) {
          await tx.query('update tracker.applications set applied_on = $1 where id = $2', [this.today, id]);
          // "Send application" is finished; the next thing to remember is the follow-up.
          await tx.query('update tracker.reminders set done = true where application_id = $1', [id]);
          await this.insertReminder(tx, id, addDays(this.today, 7), 'Follow up');
        }
      }
      return true;
    });
  }

  private async affects(sql: string, params: unknown[]): Promise<boolean> {
    return this.run(async (tx) => (await tx.query(`${sql} returning 1`, params)).rows.length > 0);
  }

  remove(id: number) {
    return this.affects('delete from tracker.applications where id = $1', [id]);
  }

  /** Returns false when the application doesn't exist. */
  addReminder(applicationId: number, dueOn: string, note: string): Promise<boolean> {
    return this.run(async (tx) => {
      const { rows } = await tx.query<{ count: number }>(
        `select (select count(*)::int from tracker.reminders where application_id = a.id) as count
         from tracker.applications a where id = $1`,
        [applicationId],
      );
      if (!rows.length) return false;
      if (rows[0].count >= MAX_REMINDERS) throw new UserError('This application has too many reminders. Delete some first.');
      await this.insertReminder(tx, applicationId, dueOn, note);
      return true;
    });
  }

  updateReminder(id: number, changes: { due_on?: string; done?: boolean }) {
    // A postponed reminder is emailed again on its new date.
    return this.affects(
      `update tracker.reminders set due_on = coalesce($1::date, due_on), done = coalesce($2::boolean, done),
         emailed_at = case when $1::date is null then emailed_at end where id = $3`,
      [changes.due_on ?? null, changes.done ?? null, id],
    );
  }

  removeReminder(id: number) {
    return this.affects('delete from tracker.reminders where id = $1', [id]);
  }

  private writeCv(tx: Tx, name: string, text: string) {
    return tx.query(
      `insert into tracker.cvs (name, text, updated_on) values ($1, $2, $3)
       on conflict (user_id) do update set name = excluded.name, text = excluded.text, updated_on = excluded.updated_on`,
      [name, text, this.today],
    );
  }

  saveCv(name: string, text: string) {
    return this.run((tx) => this.writeCv(tx, name, text));
  }

  removeCv() {
    return this.affects('delete from tracker.cvs where user_id = $1', [this.user.id]);
  }

  setEmailReminders(on: boolean) {
    return this.run((tx) =>
      tx.query(
        `insert into tracker.profiles (user_id, email_reminders) values ($1, $2)
         on conflict (user_id) do update set email_reminders = excluded.email_reminders`,
        [this.user.id, on],
      ),
    );
  }

  /** Deletes the sign-in too; the database then removes everything that belongs to it. */
  deleteAccount() {
    return this.db.transaction((tx) => tx.query('delete from auth.users where id = $1', [this.user.id]));
  }
}
