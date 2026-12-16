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
 * A record in the site's locations (core/model/locations.js): the `locations` sheet Multi-site
 * Management keeps in the site config, and which locations have their own copy of the record.
 */
import { loadSiteConfig } from './site-config.js';
import { readListing, sourceExists } from './site-files.js';
import { lastModifiedOf } from '../core/model/record-helpers.js';
import { isSourceBus } from './version-api.js';
import { counterparts, localizedPaths, parseLocations } from '../core/model/locations.js';

/** The site's locations, or [] when it has none (or its config can't be read). */
export const siteLocations = (doc, token, request = fetch) => loadSiteConfig(doc, token, request)
  .then((cfg) => parseLocations(cfg?.locations?.data))
  .catch(() => []);

/** When EW last saved a record (ms), from its folder's list; null if that can't be read. */
async function editedAt(daFetch, site, path) {
  const listing = await readListing(daFetch, site, path.slice(0, path.lastIndexOf('/')));
  return listing.ok ? lastModifiedOf(listing.body, path) ?? null : null;
}

/**
 * The record in each location: [{ label, language, path, current, state, from?, stale? }],
 * where state is `own` (the location has its own copy), `inherited` (it serves its source's:
 * `missingPages: linked`) or `missing`, and `from` is the source record to translate it from
 * (`{ path, language }`) when the location translates and its source has a copy: if it has none
 * yet, or (`stale: true`) if its copy is older than the source's last save.
 * Null when the site has no locations or the record is in none of them.
 */
export async function readLocales({
  doc, daFetch, token, request = fetch,
}) {
  const here = counterparts(doc.path, await siteLocations(doc, token, request));
  if (!here.length) return null;
  const bus = await isSourceBus(daFetch, doc.org, doc.site).catch(() => false);
  const ext = bus ? '.json' : '.html';
  const rows = await Promise.all(here.map(async ({ location, path }) => {
    const own = path === doc.path || await sourceExists(daFetch, doc, `${path}${ext}`, { sourceBus: bus });
    let state = 'missing';
    if (own) state = 'own';
    else if (location.linked) state = 'inherited';
    const { label, language } = location;
    return {
      location, label, language, path, current: path === doc.path, state,
    };
  }));
  return Promise.all(rows.map(async ({ location, ...row }) => {
    const source = rows.find((r) => r.location.path === location.source);
    // Helix 6 records are JSON, not yet translated here; the open record is never replaced
    if (!location.actions.includes('translate') || source?.state !== 'own' || row.current || bus) {
      return row;
    }
    const from = { path: source.path, language: source.language };
    if (row.state !== 'own') return { ...row, from };
    const [copy, original] = await Promise.all([row.path, source.path]
      .map((p) => editedAt(daFetch, doc, p)));
    return copy && original > copy ? { ...row, from, stale: true } : row;
  }));
}

/**
 * A reader for resolveReferences that finds each linked record in the open record's location first,
 * then up its sources, then at the path as stored: `(path) => record | null`, with `path` set on a
 * record found elsewhere than the stored path.
 * @param {(path: string) => Promise<object|null>} recordOf the delivered records (references.js)
 * @param {Promise<object[]>|object[]} locations the site's locations
 * @param {string} recordPath the open record's path
 */
export function localizedRecords(recordOf, locations, recordPath) {
  return async (path) => {
    const candidates = localizedPaths(path, recordPath, await locations);
    // the first that is there, in order: each read only if the one before it wasn't
    return candidates.reduce((found, candidate) => found.then(async (hit) => {
      if (hit) return hit;
      const record = await recordOf(candidate);
      if (!record) return null;
      return candidate === path ? record : { ...record, path: candidate };
    }), Promise.resolve(null));
  };
}
