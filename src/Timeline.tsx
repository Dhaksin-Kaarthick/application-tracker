import type { CSSProperties } from 'react';
import { addDays, daysBetween, today } from '../shared/dates.ts';
import { isClosed, STATUS_LABEL, type Application } from '../shared/types.ts';
import { dueText, nextReminder, plural, quietDays, shortDate, timelineOrder } from './format.ts';

const PAST = 42;
const FUTURE = 14;
const SPAN = PAST + FUTURE;

function Track({ app, start, now }: { app: Application; start: string; now: string }) {
  const at = (date: string) => Math.min(100, Math.max(0, (daysBetween(start, date) / SPAN) * 100));
  const reminder = nextReminder(app);
  const last = app.events.at(-1);
  const closed = isClosed(app.status);

  return (
    <div className="track" aria-hidden="true">
      {app.events.map((event, i) => {
        if (closed && event === last) {
          return <i key={event.id} className={`end ${event.status}`} style={{ left: `${at(event.date)}%` }} />;
        }
        const from = at(event.date);
        const to = at(app.events[i + 1]?.date ?? now);
        return (
          <i
            key={event.id}
            className={`segment ${event.status} ${event.date < start ? 'earlier' : ''}`}
            // Anchored at its end, so a stage that began today never runs past the Today line.
            style={{ right: `${100 - to}%`, width: `max(14px, ${to - from}%)` }}
            title={`${STATUS_LABEL[event.status]} ${shortDate(event.date)}`}
          />
        );
      })}
      {reminder && (
        <i
          className={`flag ${reminder.due_on <= now ? 'late' : ''}`}
          style={{ left: `${at(reminder.due_on)}%` }}
          title={dueText(reminder)}
        />
      )}
    </div>
  );
}

function NextStep({ app }: { app: Application }) {
  const reminder = nextReminder(app);
  const quiet = quietDays(app);
  if (isClosed(app.status)) return <span className="quiet">Closed {shortDate(app.events.at(-1)!.date)}</span>;
  if (reminder) return <span className={reminder.due_on <= today() ? 'late-text' : ''}>{dueText(reminder)}</span>;
  if (quiet !== null) return <span className="late-text">No news for {quiet} days</span>;
  return <span className="quiet">No reminder set</span>;
}

export function Timeline({ apps }: { apps: Application[] }) {
  const now = today();
  const start = addDays(now, -PAST);
  const ticks = [0, 14, 28, 42].map((d) => ({ left: (d / SPAN) * 100, label: d === PAST ? 'Today' : shortDate(addDays(start, d)) }));

  return (
    <div className="timeline">
      <div className="axis" aria-hidden="true">
        <div className="scale">
          {ticks.map((t) => <span key={t.label} style={{ left: `${t.left}%` }}>{t.label}</span>)}
        </div>
      </div>
      <ul>
        {timelineOrder(apps).map((app, index) => {
          const total = app.match ? app.match.matched.length + app.match.missing.length : 0;
          return (
            <li key={app.id} className={isClosed(app.status) ? 'closed' : ''} style={{ '--order': Math.min(index, 10) } as CSSProperties}>
              <a className="row" href={`#/application/${app.id}`}>
                <span className="who">
                  <strong>{app.role}</strong>
                  <span>{app.company}</span>
                </span>
                <Track app={app} start={start} now={now} />
                <span className="next">
                  <span className="state"><i className={`swatch ${app.status}`} />{STATUS_LABEL[app.status]}</span>
                  <NextStep app={app} />
                  {total > 0 && <span className="quiet">CV shows {app.match!.matched.length} of {plural(total, 'skill')}</span>}
                </span>
              </a>
            </li>
          );
        })}
      </ul>
      <p className="legend" aria-hidden="true">
        <span><i className="flag" />Next reminder</span>
        <span><i className="flag late" />Reminder due</span>
      </p>
    </div>
  );
}
