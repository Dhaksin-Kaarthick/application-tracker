import { createClient } from '@supabase/supabase-js';

export const supabase = createClient(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY, {
  auth: { flowType: 'pkce' },
});

/** Supabase's wording varies, so known problems get our own. */
export function authMessage(error: { code?: string; message: string }): string {
  switch (error.code) {
    case 'invalid_credentials':
      return 'That email and password don’t match an account.';
    case 'email_not_confirmed':
      return 'Open the link in the confirmation email first, then sign in.';
    case 'weak_password':
      return 'Choose a stronger password, with at least 8 characters.';
    case 'same_password':
      return 'Choose a password that’s different from your current one.';
    case 'captcha_failed':
      return 'The security check didn’t go through. Try again.';
    case 'over_email_send_rate_limit':
    case 'over_request_rate_limit':
      return 'Too many attempts. Wait a few minutes, then try again.';
    default:
      if (/error sending .*email/i.test(error.message)) return 'The email couldn’t be sent. Try again later, or continue with Google.';
      return error.message || 'Sign-in isn’t working right now. Try again in a minute.';
  }
}
