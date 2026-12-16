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
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  counterparts, localizedPaths, locationOf, parseLocations, sourceChain,
} from '../../../core/model/locations.js';

const SHEET = [
  { path: '/en-us', language: 'en-US', label: 'United States' },
  {
    path: '/en-ca/', language: 'en-CA', source: '/en-us', actions: 'rollout', missingPages: 'linked',
  },
  {
    path: 'fr-ca', language: 'fr-CA', label: 'Canada (French)', source: '/en-ca', actions: 'translate',
  },
  { path: '/ja', language: 'ja', source: 'other-site:/en' },
  { path: '/broken', label: 'no language' },
];
const locs = parseLocations(SHEET);

test('parseLocations: rows as Multi-site Management reads them', () => {
  assert.deepEqual(locs.map((l) => l.path), ['/en-us', '/en-ca', '/fr-ca', '/ja']);
  assert.equal(locs[1].source, '/en-us');
  assert.equal(locs[1].linked, true);
  assert.deepEqual(locs[2].actions, ['translate']);
  assert.equal(locs[1].label, 'en-CA', 'no label: the language');
  assert.equal(locs[3].source, '');
  assert.equal(locs[3].external, 'other-site:/en', 'another site: kept, not followed');
  assert.deepEqual(parseLocations(undefined), []);
});

test('locationOf: the longest folder that holds the path; a root location holds the rest', () => {
  assert.equal(locationOf('/fr-ca/offers/spring', locs).path, '/fr-ca');
  assert.equal(locationOf('/en-usa/offers', locs), null, 'a folder prefix is not a match');
  const withRoot = parseLocations([{ path: '/', language: 'en' }, { path: '/fr', language: 'fr', source: '/' }]);
  assert.equal(locationOf('/offers/spring', withRoot).path, '/');
  assert.equal(locationOf('/fr/offers/spring', withRoot).path, '/fr');
});

test('counterparts: the same record path in every location', () => {
  assert.deepEqual(counterparts('/en-ca/offers/spring', locs).map((c) => c.path), [
    '/en-us/offers/spring', '/en-ca/offers/spring', '/fr-ca/offers/spring', '/ja/offers/spring',
  ]);
  assert.deepEqual(counterparts('/elsewhere/x', locs), []);
});

test('sourceChain: up the sources, cycle-safe', () => {
  assert.deepEqual(sourceChain(locs[2], locs).map((l) => l.path), ['/fr-ca', '/en-ca', '/en-us']);
  const loop = parseLocations([{ path: '/a', language: 'a', source: '/b' }, { path: '/b', language: 'b', source: '/a' }]);
  assert.deepEqual(sourceChain(loop[0], loop).map((l) => l.path), ['/a', '/b']);
});

test('localizedPaths: the reference in the record\'s location first, then its sources, then as stored', () => {
  assert.deepEqual(localizedPaths('/en-us/alerts/storm', '/fr-ca/offers/spring', locs), [
    '/fr-ca/alerts/storm', '/en-ca/alerts/storm', '/en-us/alerts/storm',
  ]);
  assert.deepEqual(localizedPaths('/alerts/storm', '/fr-ca/offers/spring', locs), ['/alerts/storm'], 'outside every location');
  assert.deepEqual(localizedPaths('/en-us/a', '/en-us/b', locs), ['/en-us/a']);
  assert.deepEqual(localizedPaths('/en-us/a', '/fr-ca/b', []), ['/en-us/a'], 'no locations');
});
