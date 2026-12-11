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
// The browser Studio runs in: its host and the Experience Workspace that frames it, passed to
// core/routes.js, whose URL helpers take them as arguments.
import * as routes from '../core/routes.js';

const host = () => window.location.hostname;
// a form being tried (?form=ew) stays on when the author switches modes
const form = () => new URLSearchParams(window.location.search).get('form') ?? '';

/** The Experience Workspace origin framing Studio (author.aem.live or da.live). */
export const ewOrigin = () => routes.ewOrigin(
  [...(window.location.ancestorOrigins || [])],
  document.referrer || '',
);

/** A record in SC Studio, on the code Studio runs now (see core/routes.js). */
export const studioRecordUrl = (org, site, path, { from = '' } = {}) => routes.studioRecordUrl(
  org,
  site,
  path,
  host(),
  { from, ew: ewOrigin(), form: form() },
);

/** An app page in Studio's page mode, with `record` open in the rail. */
export const studioPageUrl = (app, record) => routes.studioPageUrl(
  app,
  record,
  host(),
  ewOrigin(),
  { form: form() },
);

/** A record's model in Experience Workspace's schema editor (see core/routes.js). */
export const schemaEditorUrl = (org, site, name) => routes.schemaEditorUrl(
  org,
  site,
  name,
  ewOrigin(),
);
