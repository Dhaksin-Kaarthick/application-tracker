import type { AppState } from '../shared/types.ts';
import { supabase } from './session.ts';

async function send<T>(method: string, path: string, body?: BodyInit, headers?: Record<string, string>): Promise<T> {
  const { data: auth } = await supabase.auth.getSession();
  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      method,
      body,
      headers: {
        ...headers,
        'X-Time-Zone': Intl.DateTimeFormat().resolvedOptions().timeZone,
        ...(auth.session && { Authorization: `Bearer ${auth.session.access_token}` }),
      },
    });
  } catch {
    throw new Error('Can’t reach the tracker. Check your internet connection, then try again.');
  }
  if (res.status === 401) await supabase.auth.signOut({ scope: 'local' });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data) throw new Error(data?.error ?? 'Something went wrong on the server. Try again.');
  return data as T;
}

const json = <T = AppState>(method: string, path: string, body: unknown) =>
  send<T>(method, path, JSON.stringify(body), { 'Content-Type': 'application/json' });

export const api = {
  state: () => send<AppState>('GET', '/state'),
  createApplication: (body: object) => json<{ id: number; state: AppState }>('POST', '/applications', body),
  updateApplication: (id: number, body: object) => json('PATCH', `/applications/${id}`, body),
  deleteApplication: (id: number) => send<AppState>('DELETE', `/applications/${id}`),
  moveEvent: (id: number, date: string) => json('PATCH', `/events/${id}`, { date }),
  addReminder: (applicationId: number, body: { due_on: string; note: string }) =>
    json('POST', `/applications/${applicationId}/reminders`, body),
  updateReminder: (id: number, body: { due_on?: string; done?: boolean }) => json('PATCH', `/reminders/${id}`, body),
  deleteReminder: (id: number) => send<AppState>('DELETE', `/reminders/${id}`),
  setEmailReminders: (on: boolean) => json('PATCH', '/settings', { email_reminders: on }),
  importData: (file: string) => send<AppState>('POST', '/import', file, { 'Content-Type': 'application/json' }),
  deleteAccount: () => send<{ ok: true }>('DELETE', '/account'),
  unsubscribe: (token: string) => send<{ ok: true }>('POST', `/unsubscribe?token=${encodeURIComponent(token)}`),
  deleteCv: () => send<AppState>('DELETE', '/cv'),
  pasteCv: (text: string) => json('PUT', '/cv', { text }),
  uploadCv: (file: File) =>
    send<AppState>('POST', '/cv/upload', file, {
      'Content-Type': 'application/octet-stream',
      'X-File-Name': encodeURIComponent(file.name),
    }),
};

/** Runs a change, shows the result, and reports any error. Resolves to whether it worked. */
export type Run = (change: Promise<AppState>) => Promise<boolean>;
