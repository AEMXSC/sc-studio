/*
 * Copyright 2026 Adobe Systems Incorporated
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *     http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */
// Page mode's rail panels (ui/page/panels.js): the pure parts, with no browser.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pageUrl, channelUrl, servedUrl } from '../core/routes.js';
import { listingItems } from '../core/model/listing.js';

test('Browse lists Source Bus folders and documents by name, without dot folders', () => {
  const items = listingItems([
    { name: '.da/', 'content-type': 'application/folder' },
    { name: 'index.html', 'content-type': 'text/html' },
    { name: 'shop/', 'content-type': 'application/folder' },
    { name: 'logo.png', 'content-type': 'image/png' },
  ], '', true);
  assert.deepEqual(items, [
    {
      name: 'index', path: '/index', folder: false, ext: 'html',
    },
    {
      name: 'shop', path: '/shop', folder: true, ext: '',
    },
  ]);
});

test('Browse lists DA folders and documents the same way', () => {
  const items = listingItems([
    { path: '/o/s/nav.html', name: 'nav', ext: 'html' },
    { path: '/o/s/records', name: 'records' },
    { path: '/o/s/media/a.jpg', name: 'a', ext: 'jpg' },
  ], '/x', false);
  assert.deepEqual(items.map((i) => [i.path, i.folder]), [['/x/nav', false], ['/x/records', true]]);
});

test('a page opens in the app at the same path, index as /', () => {
  assert.equal(pageUrl('https://app.example', '/index'), 'https://app.example/');
  assert.equal(pageUrl('https://app.example', '/shop/index'), 'https://app.example/shop/');
  assert.equal(pageUrl('https://app.example', '/about'), 'https://app.example/about');
});

test('a record opens on the page its channel names for this app', () => {
  const rows = [
    { schema: 'offer', url: 'https://other.example/o/{slug}' },
    { schema: 'article', url: 'https://app.example/articles/{slug}?tier={tier}' },
    { schema: '', url: 'https://app.example/all?p={path}' },
  ];
  const at = (schema) => channelUrl(rows, {
    schema, path: '/records/articles/hello', org: 'o', site: 's',
  }, 'https://app.example');
  assert.equal(at('article'), 'https://app.example/articles/hello?tier=preview');
  assert.equal(at('offer'), 'https://app.example/all?p=/records/articles/hello', 'a row with no schema serves any');
  assert.equal(channelUrl(rows.slice(0, 1), {
    schema: 'offer', path: '/a', org: 'o', site: 's',
  }, 'https://app.example'), '', 'no row for this app');
});

test('an index record previews at its folder, and the query keeps the full path', () => {
  assert.equal(servedUrl('https://main--s--o.aem.page/omnichannel/email/index'), 'https://main--s--o.aem.page/omnichannel/email/');
  assert.equal(servedUrl('https://app.example/x/index?p=/x/index#top'), 'https://app.example/x/?p=/x/index#top');
  assert.equal(servedUrl('https://app.example/all?p=/x/index'), 'https://app.example/all?p=/x/index');
  assert.equal(servedUrl('https://app.example/indexes'), 'https://app.example/indexes');
  const rows = [{ schema: 'channel-email', url: 'https://main--{site}--{org}.aem.page{path}' }];
  assert.equal(
    channelUrl(rows, {
      schema: 'channel-email', path: '/omnichannel/email/index', org: 'o', site: 's',
    }, 'https://main--s--o.aem.page'),
    'https://main--s--o.aem.page/omnichannel/email/',
  );
});
