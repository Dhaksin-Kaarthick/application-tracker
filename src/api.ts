import type { AppState } from '../shared/types.ts';

async function send<T>(method: string, path: string, body?: BodyInit, headers?: HeadersInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api${path}`, { method, body, headers });
  } catch {
    throw new Error('The tracker isn’t running. Start it again with "npm run dev", then retry.');
  }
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
  pasteCv: (text: string) => json('PUT', '/cv', { text }),
  uploadCv: (file: File) =>
    send<AppState>('POST', '/cv/upload', file, {
      'Content-Type': 'application/octet-stream',
      'X-File-Name': encodeURIComponent(file.name),
    }),
};

/** Runs a change, shows the result, and reports any error. Resolves to whether it worked. */
export type Run = (change: Promise<AppState>) => Promise<boolean>;
