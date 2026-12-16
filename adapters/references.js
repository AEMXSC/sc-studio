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
/*
 * The linked records a reference resolves to (core/model/references.js): each read as delivery
 * serves it, from the da-sc worker on a tier (public, no sign-in), once per path.
 */
import { DA_SC } from '../core/routes.js';
import { isRecordPath } from '../core/model/references.js';

/**
 * A reader of the site's delivered records for resolveReferences: `(path) => record | null`.
 * A record that isn't on the tier, or can't be read, is null (the resolve lists it as unresolved).
 * @param {{ org: string, site: string }} site
 * @param {'preview'|'live'} [tier]
 * @param {typeof fetch} [request] injected for tests
 */
// eslint-disable-next-line import/prefer-default-export
export function deliveredRecords({ org, site }, tier = 'live', request = fetch) {
  const cache = new Map();
  return (path) => {
    if (!isRecordPath(path)) return Promise.resolve(null);
    if (!cache.has(path)) {
      const url = `${DA_SC}/${tier}/${org}/${site}${path.split('/').map(encodeURIComponent).join('/')}`;
      cache.set(path, request(url, { cache: 'no-store' })
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null));
    }
    return cache.get(path);
  };
}
