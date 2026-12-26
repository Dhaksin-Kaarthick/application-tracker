import type { Session } from '@supabase/supabase-js';
import { useEffect, useState } from 'react';
import { Landing } from './Landing.tsx';
import { NewPassword, SignIn } from './SignIn.tsx';
import { readHash } from './route.ts';
import { supabase } from './session.ts';
import { Tracker } from './Tracker.tsx';
import { Unsubscribe } from './Unsubscribe.tsx';

export function App() {
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  const [resetting, setResetting] = useState(false);
  const [route, setRoute] = useState(readHash);
  const [token] = useState(() => /^unsubscribe\/(.+)/.exec(readHash())?.[1]);

  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((event, next) => {
      if (event === 'PASSWORD_RECOVERY') setResetting(true);
      setSession(next);
    });
    const onHash = () => {
      setRoute(readHash());
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', onHash);
    return () => {
      data.subscription.unsubscribe();
      window.removeEventListener('hashchange', onHash);
    };
  }, []);

  const signingIn = route === 'sign-in' || route === 'sign-up';
  useEffect(() => {
    if (session && signingIn) window.location.replace('#/');
  }, [session, signingIn]);

  if (token) return <Unsubscribe token={token} />;
  if (session === undefined) return null;
  if (!session) {
    // Links into the tracker, such as from a reminder email, go straight to signing in.
    const failed = new URLSearchParams(window.location.search).has('error');
    if (route === '' && !failed) return <Landing />;
    return <SignIn key={route} initial={route === 'sign-up' ? 'up' : 'in'} />;
  }
  if (resetting) return <NewPassword onDone={() => setResetting(false)} />;
  // The key gives each person a fresh screen, so one user's data never lingers for the next.
  return <Tracker key={session.user.id} />;
}
