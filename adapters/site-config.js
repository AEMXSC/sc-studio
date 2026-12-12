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
 * A site's (or an org's) configuration in Experience Workspace: its "channels" and "previews"
 * sheets, which say where each record is previewed, and the AEM Assets repository.
 */

import { DA_ADMIN } from '../core/routes.js';

/**
 * The site's DA config: {} when it has none (404) or the author may not read it (403, as an
 * org's config for someone who isn't its admin). Any other failure (signed out, offline, a server
 * error) throws, so it isn't taken for a site without channels.
 * @param {{ org: string, site: string }} doc `site` empty for the org's own config
 * @param {string} token
 * @param {typeof fetch} [request] injected for tests
 */
// eslint-disable-next-line import/prefer-default-export
export async function loadSiteConfig({ org, site }, token, request = fetch) {
  const url = `${DA_ADMIN}/config/${org}/${site}`;
  let resp;
  try {
    resp = await request(url, { headers: { Authorization: `Bearer ${token}` } });
  } catch {
    resp = null; // offline
  }
  if (resp?.ok) return (await resp.json()) ?? {};
  if (resp?.status === 404 || resp?.status === 403) return {};
  const where = [org, site].filter(Boolean).join('/');
  throw new Error(`Couldn't read the config of ${where} (${resp?.status ?? 'offline'}). Sign in again, then reload.`);
}
