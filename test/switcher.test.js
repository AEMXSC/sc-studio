// switcher.js imports the SC SDK from da.live, so its pure helpers are read from the source.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { recordTitle } from '../record-helpers.js';

const src = readFileSync(new URL('../switcher.js', import.meta.url), 'utf8');
const pick = (name) => {
  const start = src.indexOf(`export function ${name}`);
  const end = src.indexOf('\n}\n', start) + 2;
  // eslint-disable-next-line no-new-func
  return new Function(`${src.slice(start, end).replace('export ', '')}; return ${name};`)();
};
const siblings = pick('siblings');

test('a record is named by its title, name or headline, else its file name', () => {
  assert.equal(recordTitle({ metadata: { title: ' Leave No Trace ' }, data: { title: 'x' } }, 'f'), 'Leave No Trace');
  assert.equal(recordTitle({ metadata: {}, data: { title: 'Fire ban' } }, 'f'), 'Fire ban');
  assert.equal(recordTitle({ data: { name: 'Corvanta' } }, 'f'), 'Corvanta');
  assert.equal(recordTitle({ data: { headline: 'Go' } }, 'f'), 'Go');
  assert.equal(recordTitle({ data: { title: '  ' } }, 'leave-no-trace'), 'leave-no-trace');
  assert.equal(recordTitle(undefined, 'f'), 'f');
  // DA titles a record it created by its file name: the fields name it better
  assert.equal(recordTitle({ metadata: { title: 'citizens-checking' }, data: { headline: 'Welcome to simplified checking' } }, 'citizens-checking'), 'Welcome to simplified checking');
  assert.equal(recordTitle({ metadata: { title: 'citizens-checking' }, data: {} }, 'citizens-checking'), 'citizens-checking');
  assert.equal(recordTitle({ data: { heading: 'Go' } }, 'f'), 'Go');
});

test('the folder\'s records: HTML documents only, by name, with their paths', () => {
  const listing = [
    { name: 'torres', ext: 'html' },
    { name: 'images', path: '/x/images' }, // a folder
    { name: 'leave-no-trace', ext: 'html' },
    { name: 'map', ext: 'png' },
    { ext: 'html' },
  ];
  assert.deepEqual(siblings(listing, '/wknd-next/alerts'), [
    { name: 'leave-no-trace', path: '/wknd-next/alerts/leave-no-trace' },
    { name: 'torres', path: '/wknd-next/alerts/torres' },
  ]);
  assert.deepEqual(siblings(null, '/x'), []);
});
