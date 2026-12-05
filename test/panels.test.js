// Page mode's rail panels (panels.js): the pure parts, with no browser.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { listingItems, pageUrl, channelUrl } from '../panels.js';

test('Browse lists Source Bus folders and documents, folders first, without dot folders', () => {
  const items = listingItems([
    { name: '.da/', 'content-type': 'application/folder' },
    { name: 'index.html', 'content-type': 'text/html' },
    { name: 'shop/', 'content-type': 'application/folder' },
    { name: 'logo.png', 'content-type': 'image/png' },
  ], '', true);
  assert.deepEqual(items, [
    { name: 'shop', path: '/shop', folder: true, ext: '' },
    { name: 'index', path: '/index', folder: false, ext: 'html' },
  ]);
});

test('Browse lists DA folders and documents the same way', () => {
  const items = listingItems([
    { path: '/o/s/nav.html', name: 'nav', ext: 'html' },
    { path: '/o/s/records', name: 'records' },
    { path: '/o/s/media/a.jpg', name: 'a', ext: 'jpg' },
  ], '/x', false);
  assert.deepEqual(items.map((i) => [i.path, i.folder]), [['/x/records', true], ['/x/nav', false]]);
});

test('a page opens in the app at the same path, index as /', () => {
  assert.equal(pageUrl('https://app.example', '/index'), 'https://app.example/');
  assert.equal(pageUrl('https://app.example', '/shop/index'), 'https://app.example/shop/');
  assert.equal(pageUrl('https://app.example', '/about'), 'https://app.example/about');
});

test('a record opens on the page its channel names for this app', () => {
  const rows = [
    { schema: 'offer', url: 'https://other.example/o/{slug}' },
    { schema: 'dinner', url: 'https://app.example/recipes/{slug}?tier={tier}' },
    { schema: '', url: 'https://app.example/all?p={path}' },
  ];
  const at = (schema) => channelUrl(rows, {
    schema, path: '/records/dinners/paella', org: 'o', site: 's',
  }, 'https://app.example');
  assert.equal(at('dinner'), 'https://app.example/recipes/paella?tier=preview');
  assert.equal(at('offer'), 'https://app.example/all?p=/records/dinners/paella', 'a row with no schema serves any');
  assert.equal(channelUrl(rows.slice(0, 1), { schema: 'offer', path: '/a', org: 'o', site: 's' }, 'https://app.example'), '', 'no row for this app');
});
