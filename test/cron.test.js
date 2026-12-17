'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { parseCron, matches, nextRuns, explain } = require('../lib/cron');

const fmt = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;

test('daily 09:51 from a Thursday morning', () => {
  const runs = nextRuns(parseCron('51 9 * * *'), new Date(2026, 11, 17, 9, 50), 3);
  assert.deepEqual(runs.map(fmt), ['2026-12-17 09:51', '2026-12-18 09:51', '2026-12-19 09:51']);
});

test('strictly after: exact fire time rolls to the next day', () => {
  const runs = nextRuns(parseCron('51 9 * * *'), new Date(2026, 11, 17, 9, 51, 0), 1);
  assert.equal(fmt(runs[0]), '2026-12-18 09:51');
});

test('steps and weekday range skip the weekend', () => {
  // 2026-12-18 is a Friday; 17:45 + */15 in 9-17 MON-FRI -> next is Monday 09:00.
  const runs = nextRuns(parseCron('*/15 9-17 * * MON-FRI'), new Date(2026, 11, 18, 17, 45), 2);
  assert.deepEqual(runs.map(fmt), ['2026-12-21 09:00', '2026-12-21 09:15']);
});

test('lists, names and Sunday as 7', () => {
  const parsed = parseCron('0 12 1 JAN,MAR 7');
  assert.deepEqual(parsed.month.values, [1, 3]);
  assert.deepEqual(parsed.dayOfWeek.values, [0]);
});

test('DOM/DOW OR semantics when both restricted', () => {
  const parsed = parseCron('0 0 13 * FRI');
  // 2026-12-18 is a Friday (not the 13th): matches via day-of-week.
  assert.equal(matches(parsed, new Date(2026, 11, 18, 0, 0)), true);
  // 2027-01-13 is a Wednesday: matches via day-of-month.
  assert.equal(matches(parsed, new Date(2027, 0, 13, 0, 0)), true);
  // 2026-12-19 Saturday: neither.
  assert.equal(matches(parsed, new Date(2026, 11, 19, 0, 0)), false);
});

test('leap day only fires in leap years', () => {
  const runs = nextRuns(parseCron('0 0 29 2 *'), new Date(2026, 11, 17), 1);
  assert.equal(fmt(runs[0]), '2028-02-29 00:00');
});

test('aliases expand', () => {
  assert.equal(parseCron('@daily').expression, '0 0 * * *');
  assert.equal(parseCron('@weekly').expression, '0 0 * * 0');
  assert.throws(() => parseCron('@reboot'), /unknown alias/);
});

test('range with step and start/step form', () => {
  assert.deepEqual(parseCron('5/20 * * * *').minute.values, [5, 25, 45]);
  assert.deepEqual(parseCron('0 9-17/4 * * *').hour.values, [9, 13, 17]);
});

test('invalid expressions are rejected with clear errors', () => {
  assert.throws(() => parseCron('61 * * * *'), /out of range/);
  assert.throws(() => parseCron('* * * *'), /expected 5 fields/);
  assert.throws(() => parseCron('*/0 * * * *'), /invalid step/);
  assert.throws(() => parseCron('0 0 * FOO *'), /invalid month/);
  assert.throws(() => parseCron('0 17-9 * * *'), /starts after it ends/);
});

test('explain reads like English', () => {
  assert.equal(explain(parseCron('51 9 * * *')), 'at 09:51');
  assert.equal(
    explain(parseCron('*/15 9-17 * * MON-FRI')),
    'at minute 0, 15, 30, 45 of hour 9, 10, 11, 12, 13, 14, 15, 16, 17, on Monday, Tuesday, Wednesday, Thursday, Friday',
  );
  assert.equal(explain(parseCron('0 0 1 1 *')), 'at 00:00, on day 1 of the month, in January');
  assert.equal(explain(parseCron('* * * * *')), 'every minute');
});
