import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { MotionToggle, useMotion } from './Backdrop.tsx';
import './auth.css';
import { BOT_CHECK_KEY, BotCheck } from './BotCheck.tsx';
import BorderGlow from './react-bits/BorderGlow.tsx';
import { authMessage, supabase } from './session.ts';

type Mode = 'in' | 'up' | 'forgot';

const home = () => `${window.location.origin}/`;

/** Google's own logo; their branding rules ask for these exact shapes and colours. */
function GoogleLogo() {
  return (
    <svg viewBox="0 0 48 48" width="20" height="20" aria-hidden="true">
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
  );
}

export function Wordmark() {
  return <a className="wordmark" href="#/"><i aria-hidden="true" />Application tracker</a>;
}

/** True for one sweep of light round the card, every few seconds. */
function useSweep(): boolean {
  const moving = useMotion();
  const [on, setOn] = useState(true);
  useEffect(() => {
    if (!moving) return;
    // The sweep takes four seconds. Switching off first lets it start again.
    const timer = setInterval(() => {
      setOn(false);
      requestAnimationFrame(() => setOn(true));
    }, 6500);
    return () => clearInterval(timer);
  }, [moving]);
  return moving && on;
}

function Card({ children }: { children: ReactNode }) {
  const sweep = useSweep();
  return (
    <main className="gate">
      <Wordmark />
      <div data-tilt>
        <BorderGlow
          animated={sweep}
          backgroundColor="#1b1030"
          borderRadius={26}
          glowRadius={48}
          glowIntensity={1.4}
          glowColor="255 95 80"
          colors={['#7f9bff', '#ffc24b', '#4fd6a0']}
          fillOpacity={0.45}
        >
          <div className="gate-card auth-form">{children}</div>
        </BorderGlow>
      </div>
      <LegalLinks />
    </main>
  );
}

export function LegalLinks() {
  return (
    <p className="legal-links">
      <a href="/privacy.html">Privacy policy</a>
      <a href="/terms.html">Terms</a>
      <MotionToggle />
    </p>
  );
}

function Problem({ message }: { message: string | null }) {
  return message && <p className="problem" role="alert">{message}</p>;
}

function PasswordField({ label, hint, isNew = false, autoFocus }: { label: string; hint?: string; isNew?: boolean; autoFocus?: boolean }) {
  const [shown, setShown] = useState(false);
  return (
    <div className="password">
      <label>
        {label}
        {hint && <span className="hint">{hint}</span>}
        <input
          name="password" type={shown ? 'text' : 'password'} required minLength={isNew ? 8 : undefined} maxLength={72} autoFocus={autoFocus}
          autoComplete={isNew ? 'new-password' : 'current-password'} placeholder={isNew ? 'Choose a password' : 'Enter your password'}
        />
      </label>
      <button type="button" className="link" aria-label={shown ? 'Hide password' : 'Show password'} onClick={() => setShown(!shown)}>
        <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" />
          <circle cx="12" cy="12" r="3" />
          {shown && <path d="M4 20 20 4" />}
        </svg>
      </button>
    </div>
  );
}

export function SignIn({ initial = 'in' }: { initial?: Mode }) {
  const [mode, setMode] = useState<Mode>(initial);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(() => {
    // Sign-in links that fail come back with the reason in the address.
    const params = new URLSearchParams(window.location.search || window.location.hash.slice(1));
    return params.has('error') ? 'That sign-in link didn’t work. It may have expired. Try again.' : null;
  });
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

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
    const captcha = captchaToken ? { captchaToken } : {};
    setBusy(true);
    setProblem(null);
    const { error } =
      mode === 'in' ? await supabase.auth.signInWithPassword({ email, password, options: captcha })
      : mode === 'up' ? await supabase.auth.signUp({ email, password, options: { emailRedirectTo: home(), ...captcha } })
      : await supabase.auth.resetPasswordForEmail(email, { redirectTo: home(), ...captcha });
    setBusy(false);
    // A token only works once, so get a fresh one for the next try.
    setCaptchaToken(null);
    setAttempt((n) => n + 1);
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
      <h1>{mode === 'in' ? 'Welcome back' : mode === 'up' ? 'Create your account' : 'Set a new password'}</h1>
      {mode === 'in' && <p className="quiet">Your applications are where you left them.</p>}
      {mode === 'up' && <p className="quiet">It’s free and takes about a minute.</p>}
      {mode === 'forgot' && <p className="quiet">Enter your email and we’ll send you a link.</p>}
      {mode !== 'forgot' && (
        <>
          <button className="google" onClick={google}><GoogleLogo /><span>Continue with Google</span></button>
          <p className="or">or</p>
        </>
      )}
      <form className="form" onSubmit={submit}>
        <label>Email<input name="email" type="email" autoComplete="email" placeholder="name@example.com" required maxLength={254} /></label>
        {mode === 'in' && (
          <div>
            <PasswordField key="in" label="Password" />
            <button type="button" className="link forgot" onClick={() => change('forgot')}>Forgot password?</button>
          </div>
        )}
        {mode === 'up' && <PasswordField key="up" label="Password" hint="At least 8 characters." isNew />}
        {BOT_CHECK_KEY && <BotCheck key={attempt} siteKey={BOT_CHECK_KEY} onToken={setCaptchaToken} />}
        <Problem message={problem} />
        {mode === 'up' && (
          <p className="quiet">
            By creating an account you agree to the <a href="/terms.html">terms</a>. The <a href="/privacy.html">privacy policy</a> explains
            how your data is used.
          </p>
        )}
        <button className="primary" disabled={busy || (BOT_CHECK_KEY !== undefined && !captchaToken)}>
          {mode === 'in' ? 'Sign in' : mode === 'up' ? 'Create account' : 'Send link'}
        </button>
      </form>
      <p className="switch">
        {mode === 'in' ? 'New here? ' : mode === 'up' ? 'Already have an account? ' : 'Remembered it? '}
        <button className="link" onClick={() => change(mode === 'in' ? 'up' : 'in')}>{mode === 'in' ? 'Create an account' : 'Sign in'}</button>
      </p>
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
        <PasswordField label="New password" hint="At least 8 characters." isNew autoFocus />
        <Problem message={problem} />
        <button className="primary" disabled={busy}>Save password</button>
      </form>
    </Card>
  );
}
