import assert from 'node:assert/strict';
import test from 'node:test';
import { heat, streak } from '../../src/streak.js';

test('the 53-week grid spans leap day and clips both boundaries before counting or choosing best', () => {
  const days = Object.freeze([
    '2025-01-02', '2024-02-29', '2023-12-31', '2024-01-01', '2025-01-01',
    '2024-02-29', '2023-12-31', '2024-01-01', '2023-12-31',
  ]);
  const { columns, best, total } = heat(days, '2025-01-01', 53);
  assert.equal(columns.length, 53);
  assert.deepEqual(columns[0][0], { day: '2024-01-01', count: 2, level: 2 });
  assert.deepEqual(columns[8][3], { day: '2024-02-29', count: 2, level: 2 });
  assert.deepEqual(columns[52], [
    { day: '2024-12-30', count: 0, level: 0 }, { day: '2024-12-31', count: 0, level: 0 },
    { day: '2025-01-01', count: 1, level: 1 }, null, null, null, null,
  ]);
  assert.equal(total, 5);
  assert.deepEqual(best, { day: '2024-01-01', count: 2 });
});

test('a century without leap day keeps February 28 and March 1 consecutive', () => {
  const days = Object.freeze(['2100-03-01', '2100-02-27', '2100-02-28', '2100-03-01', '2100-03-05']);
  for (const [today, active, current] of [
    ['2100-03-01', true, 3], ['2100-03-02', false, 3], ['2100-03-03', false, 0],
  ]) {
    assert.deepEqual(streak(days, today), { current, longest: 3, active, last: '2100-03-01' });
  }
  assert.throws(() => streak([...days, '2100-02-29'], '1970-01-01'), RangeError);
  assert.throws(() => heat([...days, '2100-02-29'], '1970-01-01', 1), RangeError);
});

test('the last supported date accepts 10,000 contributions and counts them differently for run and heat', () => {
  const last = '9999-12-31';
  const days = Object.freeze(Array(10_000).fill(last));
  assert.deepEqual(streak(days, last), { current: 1, longest: 1, active: true, last });
  const result = heat(days, last, 1);
  assert.deepEqual(result.columns[0][4], { day: last, count: 10_000, level: 4 });
  assert.deepEqual(result.columns[0].slice(5), [null, null]);
  assert.deepEqual(result.best, { day: last, count: 10_000 });
  assert.equal(result.total, 10_000);
  assert.throws(() => heat([...days, last], last, 1), RangeError);
  assert.throws(() => heat([...days, null], last, Infinity), TypeError);
});

test('a new grid owns its columns, cells and best record on every call', () => {
  const days = Object.freeze(['2026-12-06', '2026-11-30']);
  const first = heat(days, '2026-12-06', 1);
  const second = heat(days, '2026-12-06', 1);
  assert.deepEqual(first, second);
  assert.notEqual(first, second);
  assert.notEqual(first.columns, second.columns);
  assert.notEqual(first.columns[0], second.columns[0]);
  first.columns[0].forEach((cell, i) => assert.notEqual(cell, second.columns[0][i]));
  assert.notEqual(first.best, second.best);
});
