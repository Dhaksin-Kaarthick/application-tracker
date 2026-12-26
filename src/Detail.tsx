import { useState, type FormEvent } from 'react';
import { calendarFile, googleCalendarUrl } from '../shared/calendar.ts';
import { today } from '../shared/dates.ts';
import { isClosed, STATUS_LABEL, STATUSES, type Application, type Match, type SkillResult, type Status, type StatusEvent } from '../shared/types.ts';
import { api, type Run } from './api.ts';
import { ApplicationForm } from './ApplicationForm.tsx';
import { download } from './download.ts';
import { dueText, inDays, plural, shortDate } from './format.ts';

function Skills({ title, skills, found }: { title: string; skills: SkillResult[]; found: boolean }) {
  if (!skills.length) return null;
  return (
    <>
      <h3>{title}</h3>
      <ul className={`skills ${found ? 'found' : 'absent'}`}>
        {skills.map((s) => (
          <li key={s.name}>
            <strong>{s.name}</strong>
            {!found && <q>{s.context}</q>}
          </li>
        ))}
      </ul>
    </>
  );
}

function Fit({ match }: { match: Match }) {
  const total = match.matched.length + match.missing.length;
  if (total === 0) {
    return <p>No skills from the tracker’s list appear in this job description, so there’s nothing to compare. Check that the full text was pasted.</p>;
  }
  return (
    <>
      <p className="verdict">Your CV shows {match.matched.length} of the {plural(total, 'skill')} this job asks for.</p>
      <div className="meter" role="img" aria-label={`Match score ${match.score}%`}>
        <i style={{ width: `${match.score}%` }} />
      </div>
      <p className="quiet">Match score {match.score}%. Required skills count double.</p>
      <Skills title="Missing and required" skills={match.missing.filter((s) => s.required)} found={false} />
      <Skills title="Missing, nice to have" skills={match.missing.filter((s) => !s.required)} found={false} />
      <Skills title="On your CV" skills={match.matched} found />
      <p className="quiet">This looks for skill names and common spellings. If you have a missing skill, name it on your CV the way the job does.</p>
    </>
  );
}

function Reminders({ app, run }: { app: Application; run: Run }) {
  const add = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    if (await run(api.addReminder(app.id, { due_on: String(data.get('due_on')), note: String(data.get('note')) }))) form.reset();
  };
  return (
    <section className="panel">
      <h2>Reminders</h2>
      {isClosed(app.status) && app.reminders.some((r) => !r.done) && (
        <p className="quiet">Paused while this application is {STATUS_LABEL[app.status].toLowerCase()}.</p>
      )}
      <ul className="reminders">
        {app.reminders.map((r) => (
          <li key={r.id} className={r.done ? 'done' : ''}>
            <label>
              <input type="checkbox" checked={r.done} onChange={(e) => run(api.updateReminder(r.id, { done: e.target.checked }))} />
              <span>{r.done ? `${r.note}, due ${shortDate(r.due_on)}` : dueText(r)}</span>
            </label>
            {!r.done && (
              <>
                <a
                  target="_blank"
                  rel="noreferrer"
                  href={googleCalendarUrl(
                    { ...app, ...r },
                    `${window.location.origin}/#/application/${app.id}`,
                    Intl.DateTimeFormat().resolvedOptions().timeZone,
                  )}
                >
                  Add to Google Calendar
                </a>
                <button className="link" onClick={() => download('follow-up.ics', 'text/calendar', calendarFile({ ...app, ...r }))}>
                  Other calendar
                </button>
              </>
            )}
            <button className="link" aria-label={`Delete reminder: ${r.note}`} onClick={() => run(api.deleteReminder(r.id))}>Delete</button>
          </li>
        ))}
      </ul>
      <form className="add-reminder" onSubmit={add}>
        <label>Remind me to<input name="note" maxLength={200} defaultValue="Follow up" required /></label>
        <label>On<input name="due_on" type="date" defaultValue={inDays(7)} required /></label>
        <button>Add reminder</button>
      </form>
    </section>
  );
}

function HistoryItem({ event, run }: { event: StatusEvent; run: Run }) {
  const [editing, setEditing] = useState(false);
  const label = STATUS_LABEL[event.status];

  const save = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (await run(api.moveEvent(event.id, String(new FormData(e.currentTarget).get('date'))))) setEditing(false);
  };

  return (
    <li>
      <span className="stage"><i className={`swatch ${event.status}`} />{label}</span>
      {editing ? (
        <form onSubmit={save}>
          <input name="date" type="date" aria-label={`${label} date`} required max={today()} defaultValue={event.date} autoFocus />
          <button className="primary">Save date</button>
          <button type="button" onClick={() => setEditing(false)}>Cancel</button>
        </form>
      ) : (
        <>
          <span className="quiet">{shortDate(event.date)}</span>
          <button className="link" aria-label={`Change ${label.toLowerCase()} date`} onClick={() => setEditing(true)}>Change date</button>
        </>
      )}
    </li>
  );
}

export function Detail({ app, hasCv, run }: { app: Application; hasCv: boolean; run: Run }) {
  const [editing, setEditing] = useState(false);

  const save = async (values: object) => {
    if (await run(api.updateApplication(app.id, values))) setEditing(false);
  };
  const remove = async () => {
    if (!window.confirm(`Delete ${app.role} at ${app.company}? Its reminders and history are deleted too. This can’t be undone.`)) return;
    if (await run(api.deleteApplication(app.id))) window.location.hash = '/';
  };

  if (editing) {
    return (
      <div className="narrow">
        <h1>Edit application</h1>
        <ApplicationForm app={app} onSubmit={save} onCancel={() => setEditing(false)} />
      </div>
    );
  }

  const facts = [['Location', app.location], ['Salary', app.salary], ['Contact', app.contact], ['Notes', app.notes]].filter(([, v]) => v);
  return (
    <>
      <div className="detail-head">
        <div>
          <h1>{app.role}</h1>
          <p>{app.company}{app.url && <> (<a href={app.url} target="_blank" rel="noreferrer">view job</a>)</>}</p>
        </div>
        <label>
          Status
          <select value={app.status} onChange={(e) => run(api.updateApplication(app.id, { status: e.target.value as Status }))}>
            {STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
          </select>
        </label>
      </div>

      <div className="columns">
        <div>
          <Reminders app={app} run={run} />
          <section className="panel">
            <h2>History</h2>
            <ol className="history">
              {app.events.map((e) => (
                <HistoryItem key={e.id} event={e} run={run} />
              ))}
            </ol>
          </section>
          <section className="panel">
            <h2>Details</h2>
            {facts.length > 0 && (
              <dl>{facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
            )}
            <div className="actions">
              <button onClick={() => setEditing(true)}>Edit details</button>
              <button className="danger" onClick={remove}>Delete application</button>
            </div>
          </section>
        </div>
        <section className="panel fit">
          <h2>CV and job description</h2>
          {app.match ? <Fit match={app.match} /> : (
            <>
              <p>{app.job_description ? 'Add your CV to see which of this job’s skills it shows.' : 'Paste the job description to see which of its skills your CV shows.'}</p>
              <div className="actions">
                {!app.job_description && <button className="primary" onClick={() => setEditing(true)}>Add job description</button>}
                {!hasCv && <a className="button" href="#/cv">Add your CV</a>}
              </div>
            </>
          )}
          {app.job_description && (
            <details>
              <summary>Read the job description</summary>
              <p className="prose">{app.job_description}</p>
            </details>
          )}
        </section>
      </div>
    </>
  );
}
