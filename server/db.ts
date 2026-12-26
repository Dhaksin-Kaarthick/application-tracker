import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { addDays, today } from '../shared/dates.ts';
import {
  STATUS_LABEL, type Application, type ApplicationFields, type AppState, type Cv, type Reminder, type Status, type StatusEvent,
} from '../shared/types.ts';
import { UserError } from './errors.ts';
import { compare, cvSkills } from './match.ts';

export const FIELDS = [
  'company', 'role', 'url', 'location', 'salary', 'contact', 'notes', 'job_description', 'applied_on',
] as const satisfies readonly (keyof ApplicationFields)[];

export interface NewApplication extends ApplicationFields {
  status: Status;
  /** When it reached `status`, if that came after applying. Defaults to today. */
  status_on: string | null;
  follow_up_on: string | null;
}

type Row<T, K extends string = 'application_id'> = T & Record<K, number>;

export class Store {
  private db: DatabaseSync;

  constructor(path: string) {
    if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
    this.db = new DatabaseSync(path);
    this.db.exec(`
      PRAGMA foreign_keys = ON;
      CREATE TABLE IF NOT EXISTS applications (
        id INTEGER PRIMARY KEY,
        company TEXT NOT NULL,
        role TEXT NOT NULL,
        url TEXT NOT NULL,
        location TEXT NOT NULL,
        salary TEXT NOT NULL,
        contact TEXT NOT NULL,
        notes TEXT NOT NULL,
        job_description TEXT NOT NULL,
        applied_on TEXT,
        status TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS events (
        id INTEGER PRIMARY KEY,
        application_id INTEGER NOT NULL REFERENCES applications(id) ON DELETE CASCADE,
        status TEXT NOT NULL,
        date TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS reminders (
        id INTEGER PRIMARY KEY,
        application_id INTEGER NOT NULL REFERENCES applications(id) ON DELETE CASCADE,
        due_on TEXT NOT NULL,
        note TEXT NOT NULL,
        done INTEGER NOT NULL DEFAULT 0
      );
      CREATE TABLE IF NOT EXISTS cv (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        name TEXT NOT NULL,
        text TEXT NOT NULL,
        updated_on TEXT NOT NULL
      );
    `);
  }

  close() {
    this.db.close();
  }

  private transaction<T>(work: () => T): T {
    this.db.exec('BEGIN');
    try {
      const result = work();
      this.db.exec('COMMIT');
      return result;
    } catch (error) {
      this.db.exec('ROLLBACK');
      throw error;
    }
  }

  state(): AppState {
    const cvRow = this.db.prepare('SELECT name, text, updated_on FROM cv').get() as unknown as Omit<Cv, 'skills'> | undefined;
    const cv = cvRow ? { ...cvRow, skills: cvSkills(cvRow.text) } : null;
    const events = this.db.prepare('SELECT * FROM events ORDER BY date, id').all() as unknown as Row<StatusEvent>[];
    const reminders = this.db.prepare('SELECT * FROM reminders ORDER BY due_on, id').all() as unknown as Row<Reminder>[];
    const rows = this.db.prepare('SELECT * FROM applications ORDER BY id DESC').all() as unknown as Application[];
    return {
      cv,
      applications: rows.map((row) => ({
        ...row,
        events: events.filter((e) => e.application_id === row.id).map(({ id, status, date }) => ({ id, status, date })),
        reminders: reminders
          .filter((r) => r.application_id === row.id)
          .map(({ id, due_on, note, done }) => ({ id, due_on, note, done: Boolean(done) })),
        match: cv && row.job_description.trim() ? compare(cv.text, row.job_description) : null,
      })),
    };
  }

  private addEvent(applicationId: number, status: Status, date: string) {
    this.db.prepare('INSERT INTO events (application_id, status, date) VALUES (?, ?, ?)').run(applicationId, status, date);
  }

  create(input: NewApplication): number {
    return this.transaction(() => {
      const appliedOn = input.status === 'saved' ? null : (input.applied_on ?? today());
      const { lastInsertRowid } = this.db
        .prepare(`INSERT INTO applications (${FIELDS.join(', ')}, status) VALUES (${FIELDS.map(() => '?').join(', ')}, ?)`)
        .run(...FIELDS.map((f) => (f === 'applied_on' ? appliedOn : input[f])), input.status);
      const id = Number(lastInsertRowid);
      if (appliedOn) this.addEvent(id, 'applied', appliedOn);
      if (input.status !== 'applied') {
        const statusOn = input.status_on ?? today();
        if (statusOn > today()) throw new UserError('The status date can’t be in the future.');
        if (appliedOn && statusOn < appliedOn) {
          throw new UserError(`The ${STATUS_LABEL[input.status].toLowerCase()} date can’t be before the date you applied.`);
        }
        this.addEvent(id, input.status, statusOn);
      }
      if (input.follow_up_on) this.addReminder(id, input.follow_up_on, input.status === 'saved' ? 'Send application' : 'Follow up');
      return id;
    });
  }

  /** Changes when a status was reached. Returns false when it doesn't exist. */
  moveEvent(eventId: number, date: string): boolean {
    return this.transaction(() => {
      const event = this.db.prepare('SELECT application_id FROM events WHERE id = ?').get(eventId) as
        | { application_id: number }
        | undefined;
      if (!event) return false;
      this.setEventDate(event.application_id, eventId, date);
      // The "Applied on" detail is the date of the first application event.
      this.db
        .prepare(`UPDATE applications SET applied_on = ?1 WHERE id = ?2 AND ?3 =
                  (SELECT id FROM events WHERE application_id = ?2 AND status = 'applied' ORDER BY date, id LIMIT 1)`)
        .run(date, event.application_id, eventId);
      return true;
    });
  }

  /** History is read in date order, so a date may not jump past the stages around it. */
  private setEventDate(applicationId: number, eventId: number, date: string) {
    const events = this.db
      .prepare('SELECT id, status, date FROM events WHERE application_id = ? ORDER BY date, id')
      .all(applicationId) as unknown as StatusEvent[];
    const index = events.findIndex((e) => e.id === eventId);
    const before = events[index - 1];
    const after = events[index + 1];
    const label = STATUS_LABEL[events[index].status].toLowerCase();
    if (date > today()) throw new UserError(`The ${label} date can’t be in the future.`);
    if (before && date < before.date) {
      throw new UserError(`The ${label} date can’t be earlier than the ${STATUS_LABEL[before.status].toLowerCase()} date.`);
    }
    if (after && date > after.date) {
      throw new UserError(`The ${label} date can’t be later than the ${STATUS_LABEL[after.status].toLowerCase()} date.`);
    }
    this.db.prepare('UPDATE events SET date = ? WHERE id = ?').run(date, eventId);
  }

  /** Returns false when the application doesn't exist. */
  update(id: number, changes: Partial<ApplicationFields> & { status?: Status }): boolean {
    return this.transaction(() => {
      const current = this.db.prepare('SELECT status, applied_on FROM applications WHERE id = ?').get(id) as
        | { status: Status; applied_on: string | null }
        | undefined;
      if (!current) return false;

      for (const field of FIELDS) {
        const value = changes[field];
        if (value !== undefined) this.db.prepare(`UPDATE applications SET ${field} = ? WHERE id = ?`).run(value, id);
      }
      if (changes.applied_on && changes.applied_on !== current.applied_on) {
        const first = this.db
          .prepare("SELECT id FROM events WHERE application_id = ? AND status = 'applied' ORDER BY date, id")
          .get(id) as { id: number } | undefined;
        if (first) this.setEventDate(id, first.id, changes.applied_on);
      }

      if (changes.status && changes.status !== current.status) {
        this.db.prepare('UPDATE applications SET status = ? WHERE id = ?').run(changes.status, id);
        this.addEvent(id, changes.status, today());
        if (changes.status === 'applied' && !current.applied_on) {
          this.db.prepare('UPDATE applications SET applied_on = ? WHERE id = ?').run(today(), id);
          // "Send application" is finished; the next thing to remember is the follow-up.
          this.db.prepare('UPDATE reminders SET done = 1 WHERE application_id = ?').run(id);
          this.addReminder(id, addDays(today(), 7), 'Follow up');
        }
      }
      return true;
    });
  }

  remove(id: number): boolean {
    return this.db.prepare('DELETE FROM applications WHERE id = ?').run(id).changes > 0;
  }

  exists(id: number): boolean {
    return this.db.prepare('SELECT 1 FROM applications WHERE id = ?').get(id) !== undefined;
  }

  addReminder(applicationId: number, dueOn: string, note: string) {
    this.db.prepare('INSERT INTO reminders (application_id, due_on, note) VALUES (?, ?, ?)').run(applicationId, dueOn, note);
  }

  updateReminder(id: number, changes: { due_on?: string; done?: boolean }): boolean {
    const { changes: count } = this.db
      .prepare('UPDATE reminders SET due_on = COALESCE(?, due_on), done = COALESCE(?, done) WHERE id = ?')
      .run(changes.due_on ?? null, changes.done === undefined ? null : Number(changes.done), id);
    return count > 0;
  }

  removeReminder(id: number): boolean {
    return this.db.prepare('DELETE FROM reminders WHERE id = ?').run(id).changes > 0;
  }

  reminderForCalendar(id: number) {
    return this.db
      .prepare(`SELECT r.id, r.due_on, r.note, a.company, a.role, a.contact FROM reminders r
                JOIN applications a ON a.id = r.application_id WHERE r.id = ?`)
      .get(id) as { id: number; due_on: string; note: string; company: string; role: string; contact: string } | undefined;
  }

  saveCv(name: string, text: string) {
    this.db
      .prepare('INSERT OR REPLACE INTO cv (id, name, text, updated_on) VALUES (1, ?, ?, ?)')
      .run(name, text, today());
  }
}
