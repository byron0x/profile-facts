import assert from 'node:assert/strict';
import test from 'node:test';
import { activity, byDay } from '../../src/feed.js';

const now = '2024-03-01T00:00:00.000Z';
const bounty = (id, title, at = now) => Object.freeze({ id, at, title, source: 'earn', kind: 'bounty', amount: 1 });

test('title cleanup keeps code points at the cut, including a lone surrogate and a space', () => {
  const prefix = 'a'.repeat(57) + '\u{1F33F}';
  const events = Object.freeze([
    bounty('A', prefix + '\uD800xy'),
    bounty('B', 'b'.repeat(58) + '\u2028\u200B\uFEFFcd'),
    bounty('C', prefix + '\uD800x'),
  ]);
  const expected = [prefix + '\uD800\u2026', 'b'.repeat(58) + ' \u2026', prefix + '\uD800x'];
  const result = activity(events, Object.freeze({ now }));
  assert.deepEqual(result.items.map(item => item.line), expected.map(title => 'Earned 1 UBAI for ' + title));
  assert.notEqual(result.items, events);
  for (const [index, item] of result.items.entries()) assert.notEqual(item, events[index]);
});

test('a rejected first occurrence still owns its id, while kept future events sort by their real time', () => {
  const later = '2024-03-01T00:01:00.000Z';
  const entries = [
    bounty('far', 'outside tolerance', '2024-03-01T00:01:00.001Z'), bounty('far', 'valid duplicate'),
    bounty('empty', '   '), bounty('empty', 'valid duplicate'), bounty('q', 'first'), bounty('q', 'later', later),
    bounty('_', 'second tie', later), bounty('A', 'first tie', later), bounty('recent', 'recent', now),
  ];
  const result = activity(entries, { now, limit: 3 });
  assert.deepEqual(result.items.map(item => [item.id, item.at, item.ago]), [
    ['A', later, 'just now'], ['_', later, 'just now'], ['q', now, 'just now'],
  ]);
  assert.equal(result.items[2].line, 'Earned 1 UBAI for first');
  assert.equal(result.more, 1);
});

test('all event envelopes are validated before deduplication, filtering and pagination', () => {
  const valid = bounty('once', 'first');
  const invalidTime = { ...valid, at: '2023-02-29T00:00:00.000Z' };
  const missingTime = { id: 'once' };
  const options = { now, limit: 1 };
  assert.throws(() => activity([valid, invalidTime], options), RangeError);
  assert.throws(() => activity([valid, invalidTime, missingTime], options), TypeError);
  const many = Array(10_000).fill(valid);
  assert.equal(activity(many, options).items.length, 1);
  assert.throws(() => activity([...many, missingTime], options), RangeError);
  assert.throws(() => byDay([...many, missingTime], now), TypeError);
});

test('UTC leap-day sections keep input order and original items but allocate fresh containers', () => {
  const items = Object.freeze([
    '2024-02-23T23:59:59.999Z', '2024-02-29T23:59:59.999Z', '2024-02-24T00:00:00.000Z',
    '2024-03-02T00:00:00.000Z', '2024-02-28T23:59:59.999Z', now, '2024-02-29T00:00:00.000Z',
  ].map(at => Object.freeze({ at })));
  const sections = byDay(items, now);
  const again = byDay(items, now);
  const expected = [['Today', [3, 5]], ['Yesterday', [1, 6]], ['This week', [2, 4]], ['Earlier', [0]]];
  assert.notEqual(sections, again);
  assert.equal(sections.length, expected.length);
  for (const [index, [title, positions]] of expected.entries()) {
    assert.equal(sections[index].title, title);
    assert.notEqual(sections[index], again[index]);
    assert.notEqual(sections[index].items, again[index].items);
    assert.equal(sections[index].items.length, positions.length);
    positions.forEach((source, position) => assert.equal(sections[index].items[position], items[source]));
  }
});
