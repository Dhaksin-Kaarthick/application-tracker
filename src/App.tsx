import type { Session } from '@supabase/supabase-js';
import { useEffect, useState } from 'react';
import { NewPassword, SignIn } from './SignIn.tsx';
import { readHash } from './route.ts';
import { supabase } from './session.ts';
import { Tracker } from './Tracker.tsx';
import { Unsubscribe } from './Unsubscribe.tsx';

export function App() {
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  const [resetting, setResetting] = useState(false);
  const [token] = useState(() => /^unsubscribe\/(.+)/.exec(readHash())?.[1]);

  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((event, next) => {
      if (event === 'PASSWORD_RECOVERY') setResetting(true);
      setSession(next);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  if (token) return <Unsubscribe token={token} />;
  if (session === undefined) return null;
  if (!session) return <SignIn />;
  if (resetting) return <NewPassword onDone={() => setResetting(false)} />;
  // The key gives each person a fresh screen, so one user's data never lingers for the next.
  return <Tracker key={session.user.id} />;
}
