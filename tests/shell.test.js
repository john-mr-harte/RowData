import assert from 'node:assert/strict';
import { globSync, readFileSync } from 'node:fs';
import { test } from 'node:test';

const root = new URL('..', import.meta.url);

test('every app file is in the offline cache list', () => {
  const sw = readFileSync(new URL('sw.js', root), 'utf8');
  const files = globSync('{js,css}/**/*.{js,css}', { cwd: root }).map(file => file.replaceAll('\\', '/'));
  assert.ok(files.length > 0);
  assert.deepEqual(files.filter(file => !sw.includes(`'${file}'`)), []);
});
