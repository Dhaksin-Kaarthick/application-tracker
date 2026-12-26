import { addDays, daysBetween, today } from '../shared/dates.ts';
import { isClosed, type Application, type Reminder } from '../shared/types.ts';

export function shortDate(date: string): string {
  const sameYear = date.slice(0, 4) === today().slice(0, 4);
  return new Date(`${date}T00:00:00`).toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
    year: sameYear ? undefined : 'numeric',
  });
}

export function relativeDay(date: string): string {
  const days = daysBetween(today(), date);
  if (days === 0) return 'today';
  if (days === 1) return 'tomorrow';
  if (days === -1) return 'yesterday';
  if (days < 0) return `${-days} days ago`;
  return days < 14 ? `in ${days} days` : `on ${shortDate(date)}`;
}

/** Reads on from a reminder's note: "Follow up tomorrow", "Follow up, was due 2 days ago". */
export const dueText = (r: Reminder) =>
  r.due_on < today() ? `${r.note}, was due ${relativeDay(r.due_on)}` : `${r.note} ${relativeDay(r.due_on)}`;

export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export function nextReminder(app: Application): Reminder | undefined {
  return isClosed(app.status) ? undefined : app.reminders.find((r) => !r.done);
}

/** Days without news, once it's long enough to matter and nothing is scheduled. */
export function quietDays(app: Application): number | null {
  if (app.status !== 'applied' && app.status !== 'interview') return null;
  if (nextReminder(app)) return null;
  const last = app.events.at(-1)?.date;
  const days = last ? daysBetween(last, today()) : 0;
  return days >= 10 ? days : null;
}

export interface DueItem {
  app: Application;
  reminder: Reminder;
}

export function dueItems(apps: Application[]): DueItem[] {
  const now = today();
  return apps
    .filter((app) => !isClosed(app.status))
    .flatMap((app) => app.reminders.filter((r) => !r.done && r.due_on <= now).map((reminder) => ({ app, reminder })))
    .sort((a, b) => a.reminder.due_on.localeCompare(b.reminder.due_on));
}

/** Due follow-ups first, longest overdue at the top; then other open jobs; closed ones last. */
export function timelineOrder(apps: Application[]): Application[] {
  const now = today();
  const rank = (app: Application) => {
    if (isClosed(app.status)) return '2';
    const due = nextReminder(app)?.due_on;
    return due && due <= now ? `0 ${due}` : '1';
  };
  // The sort is stable, so jobs that tie stay newest first.
  return [...apps].sort((a, b) => rank(a).localeCompare(rank(b)));
}

export const inDays = (n: number) => addDays(today(), n);
