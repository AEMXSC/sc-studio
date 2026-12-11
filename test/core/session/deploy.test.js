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
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { deployCard, hasUnpublished, relativeTime } from '../../../core/session/deploy.js';

const env = (iso, status = 200) => ({ status, lastModified: iso && new Date(iso).toUTCString(), url: 'https://x' });

test('unpublished changes: previewed, and never published or published before', () => {
  assert.equal(hasUnpublished({ preview: env('2026-12-10T10:00Z'), live: env('2026-12-10T09:00Z') }), true);
  assert.equal(hasUnpublished({ preview: env('2026-12-10T10:00Z'), live: env(null, 404) }), true);
  assert.equal(hasUnpublished({ preview: env('2026-12-10T10:00Z'), live: env('2026-12-10T10:00Z') }), false);
  assert.equal(hasUnpublished({ preview: env(null, 404), live: env(null, 404) }), false, 'never previewed');
  assert.equal(hasUnpublished(undefined), false);
});

test('a destination card: its time and URL once AEM has it', () => {
  const status = { preview: env('2026-12-10T10:00Z'), live: env(null, 404) };
  assert.deepEqual(deployCard(status, 'preview'), { ok: true, url: 'https://x', time: status.preview.lastModified });
  assert.deepEqual(deployCard(status, 'live'), { ok: false, url: 'https://x', time: null });
  assert.deepEqual(deployCard(undefined, 'live'), { ok: false, url: null, time: null });
});

test('times as Experience Workspace\'s Send says them: today, yesterday, or the day', () => {
  const now = new Date(2026, 11, 10, 15, 0);
  assert.match(relativeTime(new Date(2026, 11, 10, 9, 5), now), /^Today at 09:05$/);
  assert.match(relativeTime(new Date(2026, 11, 9, 23, 30), now), /^Yesterday at 23:30$/);
  assert.match(relativeTime(new Date(2026, 10, 3, 8, 0), now), /, 08:00$/);
  assert.equal(relativeTime(null, now), null);
  assert.equal(relativeTime('nope', now), null);
});
