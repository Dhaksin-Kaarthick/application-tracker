import { useState, type ChangeEvent } from 'react';
import type { AppState } from '../shared/types.ts';
import { api, type Run } from './api.ts';
import { download } from './download.ts';
import { plural } from './format.ts';
import { LegalLinks } from './SignIn.tsx';
import { supabase } from './session.ts';

async function signOut() {
  await supabase.auth.signOut({ scope: 'local' });
  window.location.hash = '/';
}

export function Settings({ state, run }: { state: AppState; run: Run }) {
  const { settings, applications, cv } = state;
  const [imported, setImported] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [typed, setTyped] = useState('');

  const save = () =>
    download('application-tracker-data.json', 'application/json', JSON.stringify({
      applications: applications.map(({ id: _, match: __, ...application }) => application).reverse(),
      cv: cv && { name: cv.name, text: cv.text },
    }, null, 2));

  const load = async (event: ChangeEvent<HTMLInputElement>) => {
    const input = event.currentTarget;
    const file = input.files?.[0];
    if (!file) return;
    setImported(await run(file.text().then(api.importData)));
    input.value = '';
  };

  const remove = async () => {
    let done = false;
    await run(api.deleteAccount().then(() => {
      done = true;
      return state;
    }));
    if (done) await signOut();
  };

  return (
    <div className="narrow">
      <h1>Settings</h1>
      <section className="panel">
        <h2>Reminder emails</h2>
        <label className="check">
          <input type="checkbox" checked={settings.email_reminders} onChange={(e) => run(api.setEmailReminders(e.target.checked))} />
          <span>Email me when a follow-up is due <span className="quiet">Once a day at most, in the morning, to {settings.email}</span></span>
        </label>
      </section>
      <section className="panel">
        <h2>Your data</h2>
        <p>You have {plural(applications.length, 'application')}{cv && ' and a CV'} saved. Other users can’t see them.</p>
        <div className="actions"><button onClick={save}>Download my data</button></div>
        <label className="upload">
          Import data
          <span className="hint">A file downloaded from here or from the personal version. It’s added to what you have; a CV in the file replaces yours.</span>
          <input type="file" accept=".json,application/json" onChange={load} />
        </label>
        {imported && <p role="status">Data imported.</p>}
      </section>
      <section className="panel">
        <h2>Account</h2>
        <p>Signed in as {settings.email}.</p>
        <div className="actions">
          <button onClick={signOut}>Sign out</button>
          {!confirming && <button className="danger" onClick={() => setConfirming(true)}>Delete account</button>}
        </div>
        {confirming && (
          <div className="form confirm">
            <p>This deletes your account, every application, your reminders and your CV. It can’t be undone.</p>
            <label>Type “delete” to confirm<input value={typed} onChange={(e) => setTyped(e.target.value)} autoFocus /></label>
            <div className="actions">
              <button className="danger" disabled={typed.trim().toLowerCase() !== 'delete'} onClick={remove}>Delete my account</button>
              <button onClick={() => setConfirming(false)}>Keep my account</button>
            </div>
          </div>
        )}
      </section>
      <LegalLinks />
    </div>
  );
}
