import { useEffect, useRef, useState } from 'react';

interface Turnstile {
  render(element: HTMLElement, options: Record<string, unknown>): string;
  remove(id: string): void;
}
declare global {
  interface Window {
    turnstile?: Turnstile;
  }
}

/** Public by design. Without it the check is off, as in development. */
export const BOT_CHECK_KEY: string | undefined = import.meta.env.VITE_TURNSTILE_SITE_KEY || undefined;

let loading: Promise<Turnstile> | undefined;
function load(): Promise<Turnstile> {
  loading ??= new Promise<Turnstile>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    script.onload = () => (window.turnstile ? resolve(window.turnstile) : reject(new Error('Turnstile did not start')));
    script.onerror = () => reject(new Error('Turnstile did not load'));
    document.head.append(script);
  }).catch((error) => {
    loading = undefined; // Let the next attempt try again.
    throw error;
  });
  return loading;
}

/** Cloudflare's "are you human" check. Each token works once: change the `key` to get a new one. */
export function BotCheck({ siteKey, onToken }: { siteKey: string; onToken: (token: string | null) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let id: string | undefined;
    let gone = false;
    load().then(
      (turnstile) => {
        if (gone || !box.current) return;
        id = turnstile.render(box.current, {
          sitekey: siteKey,
          size: 'flexible',
          theme: 'light',
          callback: (token: string) => onToken(token),
          'expired-callback': () => onToken(null),
          'error-callback': () => {
            onToken(null);
            setFailed(true);
            return true;
          },
        });
      },
      () => !gone && setFailed(true),
    );
    return () => {
      gone = true;
      if (id) window.turnstile?.remove(id);
    };
  }, [siteKey, onToken]);

  return (
    <div className="bot-check">
      <div ref={box} />
      {failed && (
        <p className="problem" role="alert">
          The security check couldn’t load. Turn off any ad or script blocker for this site and reload the page, or continue with Google.
        </p>
      )}
    </div>
  );
}
