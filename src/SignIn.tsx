import { useState, type FormEvent, type ReactNode } from 'react';
import { authMessage, supabase } from './session.ts';

type Mode = 'in' | 'up' | 'forgot';

const home = () => `${window.location.origin}/`;

function Card({ children }: { children: ReactNode }) {
  return <main className="gate"><div className="panel">{children}</div></main>;
}

function Problem({ message }: { message: string | null }) {
  return message && <p className="problem" role="alert">{message}</p>;
}

export function SignIn() {
  const [mode, setMode] = useState<Mode>('in');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(() => {
    // Sign-in links that fail come back with the reason in the address.
    const params = new URLSearchParams(window.location.search || window.location.hash.slice(1));
    return params.has('error') ? 'That sign-in link didn’t work. It may have expired. Try again.' : null;
  });
  const [sentTo, setSentTo] = useState<string | null>(null);

  const change = (next: Mode) => {
    setMode(next);
    setProblem(null);
    setSentTo(null);
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const email = String(form.get('email')).trim();
    const password = String(form.get('password') ?? '');
    setBusy(true);
    setProblem(null);
    const { error } =
      mode === 'in' ? await supabase.auth.signInWithPassword({ email, password })
      : mode === 'up' ? await supabase.auth.signUp({ email, password, options: { emailRedirectTo: home() } })
      : await supabase.auth.resetPasswordForEmail(email, { redirectTo: home() });
    setBusy(false);
    if (error) setProblem(authMessage(error));
    else if (mode !== 'in') setSentTo(email);
  };

  const google = async () => {
    setProblem(null);
    const { error } = await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: home() } });
    if (error) setProblem(authMessage(error));
  };

  if (sentTo) {
    return (
      <Card>
        <h1>Check your email</h1>
        <p>
          {mode === 'up'
            ? `If ${sentTo} is new here, a confirmation link is on its way. Open it, then sign in.`
            : `If ${sentTo} has an account, a link to set a new password is on its way.`}
        </p>
        <p className="quiet">It can take a few minutes. Look in your spam folder too.</p>
        {mode === 'up' && (
          <p>
            Used this address before, even with Google? Then no email is sent. Sign in with Google, or choose “Forgot password?” to
            set a password.
          </p>
        )}
        <button onClick={() => change('in')}>Back to sign in</button>
      </Card>
    );
  }

  return (
    <Card>
      <h1>{mode === 'in' ? 'Know where every job application stands' : mode === 'up' ? 'Create your account' : 'Set a new password'}</h1>
      {mode === 'in' && <p>Track each application, get reminded to follow up, and see how your CV fits the job.</p>}
      {mode === 'forgot' && <p>Enter your email and we’ll send you a link.</p>}
      {mode !== 'forgot' && (
        <>
          <button className="google" onClick={google}>Continue with Google</button>
          <p className="or">or use your email</p>
        </>
      )}
      <form className="form" onSubmit={submit}>
        <label>Email<input name="email" type="email" autoComplete="email" required maxLength={254} /></label>
        {mode !== 'forgot' && (
          <label>
            Password
            {mode === 'up' && <span className="hint">At least 8 characters.</span>}
            <input
              name="password" type="password" required minLength={mode === 'up' ? 8 : undefined} maxLength={72}
              autoComplete={mode === 'up' ? 'new-password' : 'current-password'}
            />
          </label>
        )}
        <Problem message={problem} />
        <button className="primary" disabled={busy}>
          {mode === 'in' ? 'Sign in' : mode === 'up' ? 'Create account' : 'Send link'}
        </button>
      </form>
      <div className="switch">
        {mode !== 'in' && <button className="link" onClick={() => change('in')}>Sign in instead</button>}
        {mode === 'in' && <button className="link" onClick={() => change('up')}>Create an account</button>}
        {mode === 'in' && <button className="link" onClick={() => change('forgot')}>Forgot password?</button>}
      </div>
    </Card>
  );
}

export function NewPassword({ onDone }: { onDone: () => void }) {
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password: String(new FormData(event.currentTarget).get('password')) });
    setBusy(false);
    if (error) setProblem(authMessage(error));
    else onDone();
  };

  return (
    <Card>
      <h1>Set a new password</h1>
      <form className="form" onSubmit={submit}>
        <label>
          New password
          <span className="hint">At least 8 characters.</span>
          <input name="password" type="password" autoComplete="new-password" required minLength={8} maxLength={72} autoFocus />
        </label>
        <Problem message={problem} />
        <button className="primary" disabled={busy}>Save password</button>
      </form>
    </Card>
  );
}
