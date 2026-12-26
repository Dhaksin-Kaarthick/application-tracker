import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Application, Status } from '../shared/types.ts';
import { inDays, timelineOrder } from '../src/format.ts';

const app = (id: number, status: Status, due?: number, done = false) =>
  ({ id, status, reminders: due === undefined ? [] : [{ id, due_on: inDays(due), note: '', done }] }) as unknown as Application;

test('due follow-ups come first, then other open jobs, then closed ones', () => {
  const apps = [
    app(8, 'rejected', -9), // closed, so its reminder is paused
    app(7, 'applied', 3),
    app(6, 'applied', 0),
    app(5, 'applied'),
    app(4, 'interview', -5),
    app(3, 'applied', -7, true), // already done
    app(2, 'withdrawn'),
    app(1, 'saved', -1),
  ];
  assert.deepEqual(timelineOrder(apps).map((a) => a.id), [4, 1, 6, 7, 5, 3, 8, 2]);
});
