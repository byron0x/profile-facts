import assert from 'node:assert/strict';
import test from 'node:test';
import { ahead, earned, shown } from '../../src/badges.js';

const blank = Object.freeze({
  tasks: 0, findings: 0, reports: 0, streak: 0,
  roles: Object.freeze({ build: 0, attack: 0, verify: 0, fix: 0 }), grades: Object.freeze([]),
  pioneer: null, factoryRank: null, societyRank: null, hubRank: null,
});

test('the next achievement moves from ahead to earned at each count threshold', () => {
  for (const [field, id, name, limits] of [
    ['tasks', 'builder', 'Builder', [10, 50, 100]], ['findings', 'bug-hunter', 'Bug hunter', [5, 25, 100]],
    ['reports', 'guardian', 'Guardian', [1, 5, 20]], ['streak', 'on-a-roll', 'On a roll', [7, 30, 100]],
  ]) {
    for (const [index, need] of limits.entries()) {
      const prior = { ...blank, [field]: need - 1 };
      if (index === 0) {
        assert.deepEqual(ahead(prior).find(badge => badge.id === id), { id, name, tier: 1, need, have: need - 1 });
        assert.equal(earned(prior).some(badge => badge.id === id), false);
      } else {
        assert.deepEqual(earned(prior).find(badge => badge.id === id).next, { tier: index + 1, need, have: need - 1 });
      }
      const reached = { ...blank, [field]: need };
      const next = index === 2 ? null : { tier: index + 2, need: limits[index + 1], have: need };
      assert.deepEqual(earned(reached).find(badge => badge.id === id), { id, name, tier: index + 1, next });
      assert.equal(ahead(reached).some(badge => badge.id === id), false);
    }
  }
});

test('at a shared effective tier the passport uses its full priority list and returns fresh records', () => {
  const all = Object.freeze({
    tasks: 10, findings: 5, reports: 1, streak: 7,
    roles: Object.freeze({ build: 1, attack: 1, verify: 1, fix: 0 }), grades: Object.freeze([97]),
    pioneer: 100, factoryRank: 3, societyRank: 3, hubRank: 3,
  });
  const input = Object.freeze(earned(all).map(badge => Object.freeze(badge)).reverse());
  const ids = ['society-top-3', 'factory-top-3', 'hub-voice', 'top-marks', 'guardian', 'bug-hunter',
    'builder', 'on-a-roll', 'all-rounder', 'pioneer', 'first-bug', 'first-task'];
  const expected = ids.map((id, index) => ({ id, tier: index < 8 ? 1 : 0 }));
  assert.deepEqual(ahead(all), []);
  assert.equal(input.length, 12);
  const rendered = shown(input, 12);
  assert.deepEqual(rendered, expected);
  assert.deepEqual(shown(input), expected.slice(0, 2));
  for (const record of rendered) assert.notEqual(record, input.find(badge => badge.id === record.id));
});

test('the maximum grade-list size is valid and every type is checked before value limits', () => {
  const grades = Array(10_000).fill(0);
  grades[9999] = 99;
  const full = { ...blank, grades };
  assert.deepEqual(earned(full), [{ id: 'top-marks', name: 'Top marks', tier: 2, next: null }]);
  for (const fn of [earned, ahead]) {
    assert.throws(() => fn({ ...full, grades: [...grades, 100] }), RangeError);
    assert.throws(() => fn({ ...full, grades: [...grades, '100'] }), TypeError);
    assert.throws(() => fn({ ...full, grades: [...grades, 100], hubRank: false }), TypeError);
    assert.throws(() => fn({ ...blank, reports: Number.MAX_SAFE_INTEGER + 1 }), RangeError);
    assert.throws(() => fn({ ...blank, roles: { ...blank.roles, fix: Infinity } }), RangeError);
  }
});

test('a zero display limit still checks every badge and rejects invalid counts', () => {
  const first = { id: 'pioneer', tier: 0 };
  assert.throws(() => shown([first, first], 0), RangeError);
  assert.throws(() => shown([first, { id: 'guardian', tier: 1.5 }], 0), RangeError);
  assert.throws(() => shown([...Array(12).fill(first), { id: 'guardian' }], 0), TypeError);
  for (const count of [NaN, Infinity, -1]) assert.throws(() => shown([first], count), RangeError);
});
