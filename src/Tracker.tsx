import { useCallback, useEffect, useState } from 'react';
import type { AppState } from '../shared/types.ts';
import { api, type Run } from './api.ts';
import { ApplicationForm } from './ApplicationForm.tsx';
import { CvPage } from './CvPage.tsx';
import { Detail } from './Detail.tsx';
import { dueItems } from './format.ts';
import { readHash } from './route.ts';
import { Overview } from './Overview.tsx';
import { Settings } from './Settings.tsx';

export function Tracker() {
  const [state, setState] = useState<AppState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [route, setRoute] = useState(readHash);

  const run: Run = useCallback(async (change) => {
    try {
      setState(await change);
      setError(null);
      return true;
    } catch (e) {
      setError((e as Error).message);
      return false;
    }
  }, []);

  useEffect(() => {
    run(api.state());
    const onHash = () => {
      setRoute(readHash());
      setError(null);
      window.scrollTo(0, 0);
    };
    // Reminders become due while the page sits open, so refresh when the user comes back.
    const onFocus = () => document.visibilityState === 'visible' && run(api.state());
    window.addEventListener('hashchange', onHash);
    document.addEventListener('visibilitychange', onFocus);
    return () => {
      window.removeEventListener('hashchange', onHash);
      document.removeEventListener('visibilitychange', onFocus);
    };
  }, [run]);

  const due = state ? dueItems(state.applications).length : 0;
  useEffect(() => {
    document.title = due ? `(${due}) Application tracker` : 'Application tracker';
  }, [due]);

  const create = async (values: object) => {
    let id = 0;
    const ok = await run(
      api.createApplication(values).then((result) => {
        id = result.id;
        return result.state;
      }),
    );
    if (ok) window.location.hash = `/application/${id}`;
  };

  let page = null;
  if (state) {
    const [section, id] = route.split('/');
    const application = section === 'application' ? state.applications.find((a) => a.id === Number(id)) : undefined;
    if (section === 'cv') page = <CvPage cv={state.cv} run={run} />;
    else if (section === 'settings') page = <Settings state={state} run={run} />;
    else if (section === 'new') {
      page = (
        <div className="narrow">
          <h1>Add application</h1>
          <ApplicationForm onSubmit={create} onCancel={() => (window.location.hash = '/')} />
        </div>
      );
    } else if (section === 'application') {
      page = application ? (
        <Detail key={application.id} app={application} hasCv={state.cv !== null} run={run} />
      ) : (
        <div className="empty panel">
          <h1>This application was deleted</h1>
          <a className="button" href="#/">Back to applications</a>
        </div>
      );
    } else page = <Overview state={state} run={run} />;
  }

  const current = (match: boolean) => (match ? ('page' as const) : undefined);
  return (
    <>
      <header className="topbar">
        <nav aria-label="Main">
          <a href="#/" aria-current={current(route === '')}>Applications</a>
          <a href="#/cv" aria-current={current(route === 'cv')}>Your CV</a>
          <a href="#/settings" aria-current={current(route === 'settings')}>Settings</a>
        </nav>
        {route !== 'new' && <a className="button primary" href="#/new">Add<span className="wide"> application</span></a>}
      </header>
      {error && (
        <div className="error" role="alert">
          <span>{error}</span>
          <button onClick={() => setError(null)}>Dismiss</button>
        </div>
      )}
      <main>
        {page ?? (error ? <button onClick={() => run(api.state())}>Try again</button> : <p className="quiet" role="status">Loading your applications…</p>)}
      </main>
    </>
  );
}
