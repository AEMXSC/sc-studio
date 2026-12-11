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
 * Record mode's References view (the Info rail's third icon), as the Content Fragment editor's:
 * the records that use this one ("Used by": what a change here reaches, such as the drugs that
 * show an ISI) and the records it uses. Read from the site's index on both tiers, so a record
 * shows up once it has been previewed or published.
 */
import { studioRecordUrl } from '../../adapters/shell.js';
import { references } from '../../core/model/record-helpers.js';

const make = (tag, props = {}, ...children) => {
  const el = Object.assign(document.createElement(tag), props);
  el.append(...children.filter((c) => c !== null && c !== undefined && c !== false));
  return el;
};

/**
 * @param {object} o
 * @param {{ org: string, site: string, path: string }} o.doc
 * @param {string} o.scApi the Structured Content API's origin
 * @param {() => object} o.draft the record's data as it is now
 * @returns {{ render: (container: HTMLElement) => Promise<void> }}
 */
export default function startReferences({ doc, scApi, draft }) {
  const { org, site, path } = doc;
  const index = (tier) => fetch(`${scApi}/${tier}/${org}/${site}/query.json?limit=1000`, { cache: 'no-store' })
    .then((r) => (r.ok ? r.json() : { data: [] })).then((j) => j.data ?? []).catch(() => []);

  async function render(container) {
    container.replaceChildren(make('p', { className: 'info-note', textContent: 'Loading…' }));
    const [preview, live] = await Promise.all([index('preview'), index('live')]);
    const { usedBy, uses } = references([...preview, ...live], path, draft());
    const list = (rows, empty) => (rows.length
      ? make('ul', { className: 'ref-list' }, ...rows.map((r) => make(
        'li',
        {},
        make('a', {
          href: studioRecordUrl(org, site, r.path), target: '_top', title: r.path, textContent: r.name,
        }),
        make('span', { className: 'ref-model', textContent: r.model }),
      )))
      : make('p', { className: 'info-note', textContent: empty }));
    container.replaceChildren(
      make('h3', { className: 'ref-head', textContent: `Used by (${usedBy.length})` }),
      make('p', { className: 'info-note', textContent: 'A change here reaches these records when they show this one.' }),
      list(usedBy, 'No other record uses this one.'),
      make('h3', { className: 'ref-head', textContent: `Uses (${uses.length})` }),
      list(uses, 'This record uses no other record.'),
      make('p', { className: 'info-note', textContent: 'From the site\'s index: records appear once previewed or published.' }),
    );
  }

  return { render };
}
