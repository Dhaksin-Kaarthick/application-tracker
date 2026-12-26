import { useState, type ChangeEvent, type FormEvent } from 'react';
import type { Cv } from '../shared/types.ts';
import { api, type Run } from './api.ts';
import { plural, shortDate } from './format.ts';

export function CvPage({ cv, run }: { cv: Cv | null; run: Run }) {
  const [busy, setBusy] = useState(false);

  const upload = async (event: ChangeEvent<HTMLInputElement>) => {
    const input = event.currentTarget;
    const file = input.files?.[0];
    if (!file) return;
    setBusy(true);
    await run(api.uploadCv(file));
    setBusy(false);
    input.value = '';
  };
  const paste = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    setBusy(true);
    if (await run(api.pasteCv(String(new FormData(form).get('text'))))) form.reset();
    setBusy(false);
  };

  return (
    <div className="narrow">
      <h1>Your CV</h1>
      <p>Every job description you add is compared with this CV. Other users can’t see it.</p>
      {cv && (
        <section className="panel">
          <h2>{cv.name}</h2>
          <p className="quiet">Updated {shortDate(cv.updated_on)}. {plural(cv.skills.length, 'skill')} found.</p>
          <ul className="skills found">{cv.skills.map((s) => <li key={s}><strong>{s}</strong></li>)}</ul>
          <details>
            <summary>Check the text that was read</summary>
            <p className="prose">{cv.text}</p>
          </details>
          <div className="actions">
            <button className="danger" onClick={() => window.confirm('Delete your CV from the tracker?') && run(api.deleteCv())}>Delete CV</button>
          </div>
        </section>
      )}
      <section className="panel">
        <h2>{cv ? 'Replace it' : 'Add it'}</h2>
        <label className="upload">
          {busy ? 'Reading…' : 'Upload a file'}
          <span className="hint">PDF, DOCX or TXT, up to 4 MB</span>
          <input type="file" accept=".pdf,.docx,.txt,.md" disabled={busy} onChange={upload} />
        </label>
        <form className="form" onSubmit={paste}>
          <label>Or paste the text<textarea name="text" rows={8} required minLength={40} /></label>
          <div className="actions"><button disabled={busy}>Save pasted CV</button></div>
        </form>
      </section>
    </div>
  );
}
