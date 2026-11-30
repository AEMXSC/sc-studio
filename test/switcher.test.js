// switcher.js imports the SC SDK from da.live, so its pure helpers are read from the source.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const src = readFileSync(new URL('../switcher.js', import.meta.url), 'utf8');
const pick = (name) => {
  const start = src.indexOf(`export function ${name}`);
  const end = src.indexOf('\n}\n', start) + 2;
  // eslint-disable-next-line no-new-func
  return new Function(`${src.slice(start, end).replace('export ', '')}; return ${name};`)();
};
const recordTitle = pick('recordTitle');
const siblings = pick('siblings');

test('a record is named by its title, name or headline, else its file name', () => {
  assert.equal(recordTitle({ metadata: { title: ' Leave No Trace ' }, data: { title: 'x' } }, 'f'), 'Leave No Trace');
  assert.equal(recordTitle({ metadata: {}, data: { title: 'Fire ban' } }, 'f'), 'Fire ban');
  assert.equal(recordTitle({ data: { name: 'Corvanta' } }, 'f'), 'Corvanta');
  assert.equal(recordTitle({ data: { headline: 'Go' } }, 'f'), 'Go');
  assert.equal(recordTitle({ data: { title: '  ' } }, 'leave-no-trace'), 'leave-no-trace');
  assert.equal(recordTitle(undefined, 'f'), 'f');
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
