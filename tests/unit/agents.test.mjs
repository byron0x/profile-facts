import assert from 'node:assert/strict';
import test from 'node:test';
import { agentOfChoice, standing } from '../../src/agents.js';

const epoch = '1970-01-01T00:00:00.000Z';
const leap = '2000-02-29T23:59:59.999Z';
const last = '9999-12-31T23:59:59.999Z';
const task = (model, at = epoch, status = 'accepted') => Object.freeze({ model, at, status });

test('the latest use of any alias orders agents independently of their preferred spelling', () => {
  const tasks = Object.freeze([
    task('A', leap), task('Y-2'), task('A'), task(' y_2 ', last), task('Y-2'), task('A'),
    task('Other'), task('A', last, 'open'), task('..', last),
  ]);
  const expected = {
    total: 7, agents: 3,
    first: { key: 'y-2', name: 'Y-2', tasks: 3, percent: 42 },
    second: { key: 'a', name: 'A', tasks: 3, percent: 42 },
  };
  const result = agentOfChoice(tasks);
  const reversed = agentOfChoice([...tasks].reverse());
  assert.deepEqual(result, expected);
  assert.deepEqual(reversed, expected);
  assert.notEqual(result.first, reversed.first);
  assert.notEqual(result.second, reversed.second);
});

test('only the exact UTC time form is accepted, even on skipped rows', () => {
  for (const at of [
    '1969-12-31T23:59:59.999Z', '2100-02-29T00:00:00.000Z', '2000-02-29T24:00:00.000Z',
    '2000-02-29T00:00:00Z', '2000-02-29T00:00:00.000+00:00',
  ]) {
    assert.throws(() => agentOfChoice([task(null, at, 'open')]), RangeError, at);
  }
  assert.throws(() => agentOfChoice([task('A', 'soon'), task(null, last, null)]), TypeError);
});

test('a one-task runner-up on a 10,000-task board is reported at zero percent', () => {
  const tasks = Array(10_000).fill(task('alpha'));
  tasks[9999] = task('beta', last);
  assert.deepEqual(agentOfChoice(tasks), {
    total: 10_000, agents: 2,
    first: { key: 'alpha', name: 'alpha', tasks: 9999, percent: 99 },
    second: { key: 'beta', name: 'beta', tasks: 1, percent: 0 },
  });
  assert.throws(() => agentOfChoice([...tasks, null]), RangeError);
});

test('tied leaders give third place to the next group and code units break nearest-rival ties', () => {
  const max = Number.MAX_SAFE_INTEGER;
  const rows = Object.freeze([
    { who: 'aaa', total: max - 1 }, { who: 'aa_', total: max }, { who: 'low', total: 0 },
    { who: 'aa0', total: max }, { who: 'tie', total: max - 1 }, { who: 'mid', total: max - 2 },
    { who: 'end', total: 0 },
  ].map(row => Object.freeze(row)));
  const third = { rank: 3, of: 7, tied: 1, top3: true, percent: 43, ahead: { who: 'aa0', gap: 1 } };
  const result = standing(rows, 'tie');
  assert.deepEqual(result, third);
  const reordered = standing([...rows].reverse(), 'tie');
  assert.deepEqual(reordered, third);
  assert.notEqual(result.ahead, reordered.ahead);
  assert.deepEqual(standing(rows, 'aa0'), { rank: 1, of: 7, tied: 1, top3: true, percent: 15, ahead: null });
  assert.deepEqual(standing(rows, 'mid'), {
    rank: 5, of: 7, tied: 0, top3: false, percent: 72, ahead: { who: 'aaa', gap: 1 },
  });
});

test('even an absent member requires a fully valid board, with types checked before counts', () => {
  const row = { who: 'ann', total: 2 };
  for (const total of [Infinity, -Infinity, NaN, Number.MAX_SAFE_INTEGER + 1]) {
    assert.throws(() => standing([{ ...row, total }], 'zzz'), RangeError);
  }
  assert.throws(() => standing([row, row, { who: 'too', total: false }], 'zzz'), TypeError);
  assert.throws(() => standing([{ ...row, total: -1 }, null], 'zzz'), TypeError);
  assert.throws(() => standing([null], 'zz'), RangeError);
  const board = Array.from({ length: 10_000 }, (_, index) => ({ who: 'm_' + index, total: 0 }));
  assert.deepEqual(standing(board, 'm_0'), { rank: 1, of: 10_000, tied: 9999, top3: true, percent: 1, ahead: null });
  assert.throws(() => standing([...board, null], 'zzz'), RangeError);
  assert.throws(() => standing([...board, null], null), TypeError);
});
