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
 * A site's locations, as Multi-site Management (aem-apps msm-next) defines them in the site
 * config's `locations` sheet: one row per location folder, naming its source. Studio reads the
 * same sheet, so there is one setup for pages and records:
 *
 *   | path   | language | label             | source | actions   | missingPages |
 *   | /en-us | en-US    | United States     |        |           |              |
 *   | /fr-ca | fr-CA    | Canada (French)   | /en-us | translate | linked       |
 *
 * A record has the same path in every location (`/en-us/offers/spring` and `/fr-ca/offers/spring`),
 * as Multi-site Management requires. A location set to `missingPages: linked` serves its source's
 * record until it has its own copy. Sources in another site (`site:/path`) aren't followed here.
 */

const MAX_CHAIN = 6; // a location and up to five sources, as Multi-site Management allows

const folder = (value) => {
  const p = `/${String(value ?? '').trim().replace(/^\/+|\/+$/g, '')}`;
  return p === '/' ? '/' : p;
};

/** The `locations` sheet's rows as locations; rows without a language are left out. */
export function parseLocations(rows) {
  return (Array.isArray(rows) ? rows : [])
    .filter((r) => typeof r?.language === 'string' && r.language.trim())
    .map((r) => {
      const source = String(r.source ?? '').trim();
      return {
        path: folder(r.path),
        language: r.language.trim(),
        label: String(r.label ?? '').trim() || r.language.trim(),
        source: source && !source.includes(':') ? folder(source) : '',
        external: source.includes(':') ? source : '',
        actions: String(r.actions ?? '').split(',').map((a) => a.trim()).filter(Boolean),
        linked: String(r.missingPages ?? '').trim() === 'linked',
      };
    });
}

/** The location a path is in: the longest folder that contains it, or null. */
export function locationOf(path, locations) {
  return [...locations]
    .filter((l) => l.path === '/' || path === l.path || path.startsWith(`${l.path}/`))
    .sort((a, b) => b.path.length - a.path.length)[0] ?? null;
}

const within = (path, loc) => (loc.path === '/' ? path : path.slice(loc.path.length));
const join = (loc, rel) => (loc.path === '/' ? rel : `${loc.path}${rel}`);

/** The same record in every location of the site: [{ location, path }], the given one included. */
export function counterparts(path, locations) {
  const home = locationOf(path, locations);
  if (!home) return [];
  const rel = within(path, home);
  return locations.map((location) => ({ location, path: join(location, rel) }));
}

/** A location, then its source, its source's source…: where its records fall back to. */
export function sourceChain(location, locations) {
  const chain = [];
  let at = location;
  while (at && !chain.includes(at) && chain.length < MAX_CHAIN) {
    chain.push(at);
    const from = at.source;
    at = from ? locations.find((l) => l.path === from) : null;
  }
  return chain;
}

/**
 * Where to look for a referenced record from a record in a location: the reference's record in the
 * record's own location, then in each source up the chain, then the path as stored. A reference to
 * `/en-us/alerts/storm` from `/fr-ca/offers/spring` tries `/fr-ca/alerts/storm` first.
 */
export function localizedPaths(refPath, recordPath, locations) {
  const home = locationOf(recordPath, locations);
  const refHome = locationOf(refPath, locations);
  if (!home || !refHome) return [refPath];
  const rel = within(refPath, refHome);
  return [...new Set([...sourceChain(home, locations).map((l) => join(l, rel)), refPath])];
}
