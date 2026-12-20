import assert from 'node:assert/strict';
import { test } from 'node:test';
import { escapeHtml, formatDate, formatPercent, formatTime, parseTime, prog, seasonDay } from '../js/format.js';

test('times round-trip between text and seconds', () => {
  assert.equal(parseTime('6:05.2'), 365.2);
  assert.equal(parseTime(' 1:02:03 '), 3723);
  assert.equal(parseTime(''), null);
  assert.equal(parseTime('abc'), null);
  assert.equal(formatTime(365.2), '6:05.2');
  assert.equal(formatTime(null), '—');
});

test('prog scales the time to 2k', () => {
  assert.equal(prog(321, 321, 2000), 1);
  assert.equal(prog(321, 642, 2000), 0.5);
  assert.equal(prog(300, 600, 4000), 1);
  assert.equal(prog(undefined, 321), null);
  assert.equal(formatPercent(0.9066), '90.7%');
  assert.equal(formatPercent(null), '—');
});

test('season days count from 1 September', () => {
  assert.equal(seasonDay('2026-09-01'), 0);
  assert.equal(seasonDay('2026-11-14'), 74);
  assert.equal(seasonDay('2026-07-12'), 314);
  assert.equal(seasonDay('2026-08-31'), -1);
});

test('text helpers', () => {
  assert.equal(formatDate('2026-11-14'), '14/11/2026');
  assert.equal(escapeHtml(`<a b="c">'&`), '&lt;a b=&quot;c&quot;&gt;&#39;&amp;');
});
