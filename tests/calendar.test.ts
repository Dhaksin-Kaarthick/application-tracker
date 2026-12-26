import assert from 'node:assert/strict';
import { test } from 'node:test';
import { googleCalendarUrl } from '../shared/calendar.ts';

test('the Google Calendar link carries the reminder safely', () => {
  const reminder = { due_on: '2027-01-26', note: 'Follow up', role: 'R&D engineer', company: 'Smith & Co #1', contact: 'hr@example.com' };
  const url = new URL(googleCalendarUrl(reminder, 'https://site.example/#/application/7', 'Asia/Kolkata'));
  assert.equal(url.origin + url.pathname, 'https://calendar.google.com/calendar/render');
  assert.deepEqual(Object.fromEntries(url.searchParams), {
    action: 'TEMPLATE',
    text: 'Follow up: R&D engineer at Smith & Co #1',
    dates: '20270126T090000/20270126T091500',
    ctz: 'Asia/Kolkata',
    details: 'Contact: hr@example.com\nhttps://site.example/#/application/7',
  });
  assert.equal(url.hash, '');
});
