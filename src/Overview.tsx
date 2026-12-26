import { useState } from 'react';
import { STATUS_LABEL, STATUSES, type AppState, type Status } from '../shared/types.ts';
import { api, type Run } from './api.ts';
import { dueItems, inDays, plural, relativeDay } from './format.ts';
import { Timeline } from './Timeline.tsx';

export function Overview({ state, run }: { state: AppState; run: Run }) {
  const [filter, setFilter] = useState<Status | 'all'>('all');
  const [search, setSearch] = useState('');
  const { applications, cv } = state;

  if (applications.length === 0) {
    return (
      <div className="empty panel" data-tilt>
        <h1>Add the first job you’ve applied for</h1>
        <p>You’ll see how long each application has been waiting, and get a follow-up date for every one.</p>
        <div className="actions">
          <a className="button primary" href="#/new">Add application</a>
          {!cv && <a className="button" href="#/cv">Add your CV</a>}
        </div>
      </div>
    );
  }

  const due = dueItems(applications);
  const query = search.trim().toLowerCase();
  const shown = applications.filter(
    (a) => (filter === 'all' || a.status === filter) && `${a.company} ${a.role} ${a.location}`.toLowerCase().includes(query),
  );

  return (
    <>
      <h1>{due.length ? `${plural(due.length, 'follow-up')} due` : 'Nothing to follow up today'}</h1>
      {due.length > 0 && (
        <ul className="due">
          {due.map(({ app, reminder }) => (
            <li key={reminder.id}>
              <div>
                <strong>{reminder.note}</strong>
                <a href={`#/application/${app.id}`}>{app.role} at {app.company}</a>
              </div>
              <span className="when">Due {relativeDay(reminder.due_on)}</span>
              <div className="actions">
                <button onClick={() => run(api.updateReminder(reminder.id, { due_on: inDays(3) }))}>Postpone 3 days</button>
                <button className="primary" onClick={() => run(api.updateReminder(reminder.id, { done: true }))}>Mark done</button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <div className="filters">
        <div role="group" aria-label="Filter by status">
          {(['all', ...STATUSES] as const).map((s) => {
            const count = s === 'all' ? applications.length : applications.filter((a) => a.status === s).length;
            if (count === 0 && s !== filter) return null;
            return (
              <button key={s} aria-pressed={filter === s} onClick={() => setFilter(s)}>
                {s !== 'all' && <i className={`swatch ${s}`} />}
                {s === 'all' ? 'All' : STATUS_LABEL[s]} {count}
              </button>
            );
          })}
        </div>
        <input type="search" aria-label="Search applications" placeholder="Search company or role" value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>

      {shown.length ? <Timeline apps={shown} /> : <p className="quiet">No applications match. Clear the search or choose another status.</p>}
    </>
  );
}
