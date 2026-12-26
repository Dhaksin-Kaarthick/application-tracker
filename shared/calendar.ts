import { addDays } from './dates.ts';

const escape = (s: string) => s.replace(/([\\;,])/g, '\\$1').replace(/\r?\n/g, '\\n');
const compact = (date: string) => date.replaceAll('-', '');

/** Calendar lines may hold at most 75 bytes; longer ones continue on the next line after a space. */
function fold(line: string): string {
  const encoder = new TextEncoder();
  let out = '';
  let bytes = 0;
  for (const char of line) {
    const size = encoder.encode(char).length;
    if (bytes + size > 74) {
      out += '\r\n ';
      bytes = 1;
    }
    out += char;
    bytes += size;
  }
  return out;
}

export function calendarFile(r: { id: number; due_on: string; note: string; company: string; role: string; contact: string }) {
  const title = `${r.note}: ${r.role} at ${r.company}`;
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Application tracker//EN',
    'BEGIN:VEVENT',
    `UID:reminder-${r.id}@application-tracker.local`,
    `DTSTAMP:${new Date().toISOString().replace(/[-:]|\.\d+/g, '')}`,
    `DTSTART;VALUE=DATE:${compact(r.due_on)}`,
    `DTEND;VALUE=DATE:${compact(addDays(r.due_on, 1))}`,
    `SUMMARY:${escape(title)}`,
    ...(r.contact ? [`DESCRIPTION:${escape(`Contact: ${r.contact}`)}`] : []),
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    `DESCRIPTION:${escape(title)}`,
    'TRIGGER:PT9H',
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
    '',
  ].map(fold).join('\r\n');
}

/** Opens Google Calendar with the reminder filled in, at 9am so its usual notification fires. The person presses Save there. */
export function googleCalendarUrl(
  r: { due_on: string; note: string; company: string; role: string; contact: string },
  link: string,
  timeZone: string,
): string {
  const day = compact(r.due_on);
  const url = new URL('https://calendar.google.com/calendar/render');
  url.search = new URLSearchParams({
    action: 'TEMPLATE',
    text: `${r.note}: ${r.role} at ${r.company}`.slice(0, 300),
    dates: `${day}T090000/${day}T091500`,
    ctz: timeZone,
    details: [r.contact && `Contact: ${r.contact}`, link].filter(Boolean).join('\n'),
  }).toString();
  return url.href;
}
