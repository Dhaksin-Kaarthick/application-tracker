import { useState, type FormEvent } from 'react';
import { today } from '../shared/dates.ts';
import { STATUS_LABEL, type Application, type Status } from '../shared/types.ts';
import { inDays } from './format.ts';

interface Props {
  /** The application being edited; leave out to add a new one. */
  app?: Application;
  onSubmit: (values: object) => Promise<unknown>;
  onCancel: () => void;
}

export function ApplicationForm({ app, onSubmit, onCancel }: Props) {
  const [status, setStatus] = useState<Status>(app?.status ?? 'applied');
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.currentTarget));
    setBusy(true);
    await onSubmit(values);
    setBusy(false);
  };

  return (
    <form className="form panel" onSubmit={submit}>
      <div className="pair">
        <label>Company<input name="company" required maxLength={500} defaultValue={app?.company} autoFocus /></label>
        <label>Job title<input name="role" required maxLength={500} defaultValue={app?.role} /></label>
      </div>
      {!app && (
        <label>
          Status
          <select name="status" value={status} onChange={(e) => setStatus(e.target.value as Status)}>
            {(['saved', 'applied', 'interview', 'offer'] as const).map((s) => (
              <option key={s} value={s}>{s === 'saved' ? 'Saved, not applied yet' : STATUS_LABEL[s]}</option>
            ))}
          </select>
        </label>
      )}
      <div className="pair">
        {(app ? app.applied_on !== null : status !== 'saved') && (
          <label>Applied on<input name="applied_on" type="date" required max={today()} defaultValue={app?.applied_on ?? today()} /></label>
        )}
        {!app && (status === 'interview' || status === 'offer') && (
          <label>
            {status === 'interview' ? 'Interviewing since' : 'Offer received on'}
            <input name="status_on" type="date" required max={today()} defaultValue={today()} />
          </label>
        )}
        {!app && (
          <label>
            {status === 'saved' ? 'Remind me to apply on' : 'Remind me to follow up on'}
            <input key={status === 'saved' ? 'apply' : 'follow'} name="follow_up_on" type="date" defaultValue={inDays(status === 'saved' ? 2 : 7)} />
          </label>
        )}
      </div>
      <label>
        Job description
        <span className="hint">Paste the full text to compare it with your CV.</span>
        <textarea name="job_description" rows={9} maxLength={50000} defaultValue={app?.job_description} />
      </label>
      <label>Link to the job<input name="url" inputMode="url" maxLength={500} defaultValue={app?.url} placeholder="https://" /></label>
      <div className="pair">
        <label>Location<input name="location" maxLength={500} defaultValue={app?.location} /></label>
        <label>Salary<input name="salary" maxLength={500} defaultValue={app?.salary} /></label>
      </div>
      <label>
        Contact
        <span className="hint">Who to follow up with: a name, email or phone number.</span>
        <input name="contact" maxLength={500} defaultValue={app?.contact} />
      </label>
      <label>Notes<textarea name="notes" rows={3} maxLength={50000} defaultValue={app?.notes} /></label>
      <div className="actions">
        <button className="primary" disabled={busy}>{app ? 'Save changes' : 'Add application'}</button>
        <button type="button" onClick={onCancel}>Cancel</button>
      </div>
    </form>
  );
}
