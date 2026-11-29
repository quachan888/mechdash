// Run: npx tsx tests/lib.test.ts
import assert from 'node:assert/strict';
import { parseDateKey, weekStart, payPeriodStart, periodKey, toKey, addDays, endOfMonth } from '../lib/dates';
import { rateSchedule, rateOn, parseMoney } from '../lib/pay';

assert.equal(parseDateKey('11/28/2026'), '2026-11-28');
assert.equal(parseDateKey('1/2/26'), '2026-01-02');
assert.equal(parseDateKey('2026-11-28T00:00:00Z'), '2026-11-28');
assert.equal(parseDateKey('11/28/2026 4:12 PM'), '2026-11-28');
assert.equal(parseDateKey('Nov 28, 2026'), '2026-11-28');
assert.equal(parseDateKey('2/31/2026'), null);
assert.equal(parseDateKey(''), null);
assert.equal(toKey(new Date('2026-11-28T00:00:00Z')), '2026-11-28');
assert.equal(toKey('2026-11-28T12:00:00.000Z'), '2026-11-28');
assert.equal(weekStart('2026-11-29'), '2026-11-23'); // Sunday -> previous Monday
assert.equal(weekStart('2026-11-23'), '2026-11-23');
assert.equal(payPeriodStart('2026-11-28'), '2026-11-22'); // Saturday -> Sunday before
assert.equal(payPeriodStart('2026-11-29'), '2026-11-29');
assert.equal(periodKey('2026-12-31', 'week'), '2026-12-28');
assert.equal(addDays('2026-12-31', 1), '2027-01-01');
assert.equal(endOfMonth('2026-02-10'), '2026-02-28');

const s = rateSchedule([{ rate: 55, effectiveFrom: '2026-02-01T12:00:00.000Z' }, { rate: 45, effectiveFrom: new Date('2026-01-01T12:00:00Z') }]);
assert.equal(rateOn('2025-12-31', s), 45);
assert.equal(rateOn('2026-01-31', s), 45);
assert.equal(rateOn('2026-02-01', s), 55);
assert.equal(rateOn(new Date('2026-02-01T00:00:00Z'), s), 55);
assert.equal(rateOn('2026-02-01', []), 0);

assert.equal(parseMoney('$1,234.50'), 1234.5);
assert.equal(parseMoney('(12.00)'), -12);
assert.equal(parseMoney('-$3'), -3);
assert.equal(parseMoney(''), 0);
assert.equal(parseMoney('1.5'), 1.5);
console.log('lib tests passed');
