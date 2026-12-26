import { useState } from 'react';
import { api } from './api.ts';

export function Unsubscribe({ token }: { token: string }) {
  const [message, setMessage] = useState<string | null>(null);
  // A button, because some mail apps open every link in advance.
  const stop = () =>
    api.unsubscribe(token).then(
      () => setMessage('Reminder emails are off. You can turn them on again in Settings.'),
      (error: Error) => setMessage(error.message),
    );
  return (
    <main className="gate">
      <div className="panel gate-card">
        <h1>Stop reminder emails?</h1>
        {message ? <p role="status">{message}</p> : <p>Your reminders will still show in the tracker.</p>}
        <div className="actions">
          {!message && <button className="primary" onClick={stop}>Stop emails</button>}
          <a className="button" href="/">Open the tracker</a>
        </div>
      </div>
    </main>
  );
}
