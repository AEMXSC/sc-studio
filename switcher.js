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
 * Record mode's header: back to the record's folder in DA, the record's title, and a menu of
 * the other records in that folder. A dropdown rather than a tree, as Contentstack's Visual
 * Builder switches pages: DA's browse is the tree. Each item is a link to the record on da.live
 * (target _top), so the address bar names it and can be shared. That link only changes da.live's
 * hash, which DA's shell ignores, so a plain click also reloads Studio on the new record.
 */
import { convertHtmlToJson } from './tools/deps/da-sc-sdk/dist/index.js';
import { ewOrigin, studioRecordUrl } from './adapters/shell.js';
import { recordTitle } from './core/model/record-helpers.js';
import { siblings } from './core/model/record-helpers.js';

const DA_ADMIN = 'https://admin.da.live';
const MAX_TITLES = 50; // titles are read per record when the menu first opens

const make = (tag, props = {}) => Object.assign(document.createElement(tag), props);

export { recordTitle };

/**
 * @param {object} o
 * @param {HTMLElement} o.el the header's container
 * @param {{ org: string, site: string, path: string }} o.doc the record open now
 * @param {(url: string, opts?: object) => Promise<Response>} o.daFetch
 * @returns {{ setTitle: (title: string) => void, setPageLink: (href: string) => void }}
 */
export default function startSwitcher({ el, doc, daFetch }) {
  const { org, site, path } = doc;
  const folder = path.slice(0, path.lastIndexOf('/'));
  const slug = path.slice(folder.length + 1);
  const back = make('a', {
    className: 'switch-back',
    href: `${ewOrigin()}/#/${org}/${site}${folder}`,
    target: '_top',
    title: `Back to ${folder || '/'} in Experience Workspace`,
    textContent: folder.split('/').pop() || site,
  });
  const title = make('h1', { className: 'switch-title', textContent: slug, title: path });
  const toggle = make('button', {
    type: 'button',
    className: 'icon switch-toggle',
    title: 'Other records in this folder',
    ariaLabel: 'Other records in this folder',
    innerHTML: '<i class="i i-chevrondown" aria-hidden="true"></i>',
  });
  const menu = make('div', { className: 'menu switch-menu', id: 'record-switch-menu', popover: 'auto' });
  toggle.setAttribute('popovertarget', menu.id);
  // back to the record in context: the app page with this record open in the rail
  const page = make('a', {
    className: 'switch-page',
    target: '_top',
    title: 'This record on the app page, editable in context (the visual editor)',
    hidden: true,
    innerHTML: '<i class="i i-devicedesktop" aria-hidden="true"></i>Open in visual editor',
  });
  el.replaceChildren(back, make('span', { className: 'switch-sep', textContent: '›', ariaHidden: 'true' }), title, toggle, menu, page);
  el.hidden = false;

  let loaded = false;
  async function fill() {
    if (loaded) return;
    loaded = true;
    menu.replaceChildren(make('p', { className: 'switch-note', textContent: 'Loading…' }));
    const resp = await daFetch(`${DA_ADMIN}/list/${org}/${site}${folder}`, { cache: 'no-store' }).catch(() => null);
    if (!resp?.ok) {
      loaded = false;
      menu.replaceChildren(make('p', { className: 'switch-note', textContent: `Couldn't list this folder (${resp?.status ?? 'network'}).` }));
      return;
    }
    const items = siblings(await resp.json(), folder);
    const links = items.map((item) => {
      const a = make('a', {
        href: studioRecordUrl(org, site, item.path),
        target: '_top',
        textContent: item.name,
        title: item.path,
      });
      if (item.path === path) {
        a.classList.add('on');
        a.setAttribute('aria-current', 'page');
      }
      // the link updates da.live's address; Studio reloads itself on the record (a modified click
      // opens a new tab as usual)
      a.addEventListener('click', (e) => {
        if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || item.path === path) return;
        const next = `${window.location.pathname}${window.location.search}#/${org}/${site}${item.path}`;
        // a hash-only change doesn't reload this frame either: set it, then reload
        setTimeout(() => {
          window.history.replaceState(null, '', next);
          window.location.reload();
        }, 0);
      });
      return a;
    });
    menu.replaceChildren(...(links.length ? links : [make('p', { className: 'switch-note', textContent: 'No other records here.' })]));
    // titles, read in parallel; a record that can't be read keeps its file name
    items.slice(0, MAX_TITLES).forEach(async (item, i) => {
      try {
        const r = await daFetch(`${DA_ADMIN}/source/${org}/${site}${item.path}.html`, { cache: 'no-store' });
        if (!r.ok) return;
        const { json } = convertHtmlToJson({ html: await r.text() });
        links[i].textContent = recordTitle(json, item.name);
      } catch {
        // keeps the file name
      }
    });
  }
  menu.addEventListener('toggle', (e) => { if (e.newState === 'open') fill(); });

  return {
    setTitle: (text) => { if (text) title.textContent = text; },
    setPageLink: (href) => {
      page.hidden = !href;
      if (href) page.href = href;
    },
  };
}
