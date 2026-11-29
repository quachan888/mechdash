// Run: npx tsx tests/lib.test.ts
import assert from 'node:assert/strict';
import { parseDateKey, weekStart, payPeriodStart, periodKey, toKey, addDays, endOfMonth } from '../lib/dates';
import { rateSchedule, rateOn, parseMoney } from '../lib/pay';
import { parsePaystub, parsePaystubs } from '../lib/paystub';
import { missingWeeks } from '../lib/paycheck-audit';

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

// --- CSV import ---
import { parseTekmetricCsv, detectColumns } from '../lib/tekmetric-csv';
{
  const csv = 'RO Completed Date,Repair Order Number,Customer Name,Vehicle Description,Job,Category Name,Billed Hours,Labor Sales\n' +
    '11-27-2026 11:48 EST,49706,"Patterson, D",2015 Porsche Panamera 4,"Brakes ""rear""",No Category,2.0,"$1,378.00"\n' +
    '11-27-2026 11:48 EST,#49706,"Patterson, D",2015 Porsche Panamera 4,Inspection,Diagnostics,0.0,0.00\n' +
    ',,,,,,,\n';
  const p = parseTekmetricCsv(csv);
  assert.deepEqual(p.missing, []);
  assert.equal(p.lines.length, 2);
  assert.equal(p.lines[0]!.date, '2026-11-27');
  assert.equal(p.lines[0]!.labor, 1378);
  assert.equal(p.lines[0]!.category, '');
  assert.equal(p.lines[0]!.customer, 'Patterson, D');
  assert.equal(p.lines[0]!.job, 'Brakes "rear"');
  assert.equal(p.lines[1]!.ro, '49706');
  assert.equal(p.lines[1]!.category, 'Diagnostics');
  const m = detectColumns(['Date', 'RO #', 'Hours']);
  assert.deepEqual(m, { date: 0, ro: 1, billed: 2 });
  assert.deepEqual(parseTekmetricCsv('a,b\n1,2\n').missing, ['date', 'ro', 'billed']);
}
console.log('csv tests passed');

// --- Paycheck audit ---
import { auditPaychecks, auditTotals } from '../lib/paycheck-audit';
{
  const sched = rateSchedule([{ rate: 45, effectiveFrom: '2026-01-01' }, { rate: 55, effectiveFrom: '2026-02-01' }]);
  const ros = [{ date: '2026-02-01', hours: 10 }, { date: '2026-02-07', hours: 5 }, { date: '2026-02-08', hours: 3 }, { date: '2026-01-31', hours: 2 }];
  const pc = (id: string, start: string, gross: number) => ({ id, paycheckDate: '2026-02-13', checkNumber: id, periodStart: start, periodEnd: addDays(start, 6), hoursReceived: 15, grossPay: gross, deductions: 0, withholdings: 0, netPay: 0, notes: null });
  const rows = auditPaychecks([pc('a', '2026-02-01', 675), pc('b', '2026-02-01', 825.5), pc('c', '2025-06-01', 100)], ros, sched);
  const a = rows.find((r) => r.id === 'a')!, b = rows.find((r) => r.id === 'b')!, c = rows.find((r) => r.id === 'c')!;
  assert.equal(a.tekHours, 15);
  assert.equal(a.expected, 825);
  assert.equal(a.diff, -150);
  assert.equal(a.status, 'under');
  assert.equal(b.status, 'ok');
  assert.equal(c.status, 'na');
  assert.equal(auditTotals(rows).balance, -149.5);
}
console.log('audit tests passed');
import { presetRange } from '../lib/dates';
assert.deepEqual(presetRange('last_month', '2026-03-31'), ['2026-02-01', '2026-02-28']);
assert.deepEqual(presetRange('last_week', '2026-11-29'), ['2026-11-16', '2026-11-22']);

// Pay stub parsing (synthetic Paychex-style rows; no real data)
{
  const stub = [
    'SAMPLE SHOP LLC 0000-0000 Payrolls by Paychex, Inc.',
    'Jane Tech PAY HRS/UNITS',
    'Hourly 40.5000 50.0000 2025.00 1000.0000 50000.00',
    'Bonus 100.00',
    'Pay Period: 3/1/26 to 3/7/26 Total Hours 40.5000 1000.0000',
    'Check Date: 3/13/26 Check #: 1234 Total Hrs Worked 40.5000 1000.0000',
    'Gross Earnings 2025.00 50100.00',
    'NET PAY ALLOCATIONS',
    'WITHHOLDING DESCRIPTION FILING STATUS CURRENT ($) YTD ($)',
    'Chkg 001 1500.00 40000.00',
    'Social Security 125.55 3000.00',
    'NET PAY 1500.00 40000.00',
    'TOTAL 375.00 9000.00',
    'DEDUCTIONS DESCRIPTION CURRENT ($) YTD ($)',
    'Advance Deducti 50.00',
    'TOTAL 150.00 1100.00',
    'NET PAY THIS PERIOD ($) YTD ($)',
    '1500.00 40000.00',
  ];
  const r = parsePaystub(stub);
  assert.deepEqual(r.fields, {
    periodStart: '2026-03-01', periodEnd: '2026-03-07', paycheckDate: '2026-03-13', checkNumber: '1234',
    hoursReceived: 40.5, grossPay: 2025, withholdings: 375, deductions: 150, netPay: 1500,
  });
  assert.deepEqual(r.warnings, []);
  // No current deductions (YTD only) -> 0 with a warning; a net that doesn't add up -> warning.
  const r2 = parsePaystub(stub.map((l) => (l === 'TOTAL 150.00 1100.00' ? 'TOTAL 1100.00' : l)));
  assert.equal(r2.fields.deductions, 0);
  assert.equal(r2.warnings.length, 2);
  assert.equal(parsePaystub(['hello', 'world']).found, 0);
}

console.log('range tests passed');

// Several stubs in one PDF: one per page, a continuation page, a blank page and a repeat.
{
  const page = (n: string, d: string) => [`Pay Period: ${d} to ${d}`, `Check Date: ${d} Check #: ${n}`, 'Gross Earnings 100.00 900.00'];
  const r = parsePaystubs([page('1', '3/1/26'), ['NET PAY 80.00 700.00'], [], page('2', '3/8/26'), page('1', '3/1/26')]);
  assert.deepEqual(r.stubs.map((x) => [x.page, x.fields.checkNumber, x.fields.netPay]), [[1, '1', 80], [4, '2', undefined]]);
  assert.equal(r.skipped, 1); // the repeated check #1 (blank page joined page 2's stub)
}

// Weeks with Tekmetric hours and no paycheck.
{
  const sched = rateSchedule([{ rate: 50, effectiveFrom: '2026-01-01' }]);
  const ros = [
    { date: '2026-03-02', hours: 10 }, // week of Sun 3/1: paid
    { date: '2026-03-10', hours: 4 }, // week of Sun 3/8: missing
    { date: '2026-03-12', hours: 0 },
    { date: '2026-03-16', hours: 2 }, // week of Sun 3/15: check not due until 3/27
  ];
  const m = missingWeeks([{ periodStart: '2026-03-01', periodEnd: '2026-03-07' }], ros, sched, '2026-03-20');
  assert.deepEqual(m, [
    { start: '2026-03-15', end: '2026-03-21', checkDay: '2026-03-27', tekHours: 2, expected: 100, upcoming: true },
    { start: '2026-03-08', end: '2026-03-14', checkDay: '2026-03-20', tekHours: 4, expected: 200, upcoming: false },
  ]);
  console.log('paystub + missing-week tests passed');
}
