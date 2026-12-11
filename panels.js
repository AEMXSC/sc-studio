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
 * Page mode's rail panels, as Experience Workspace's page editor has them: Browse (the site's
 * files), Outline (what on this page can be edited) and Page (the page's metadata), beside
 * Properties (the selected record's form) and Versions (that record's history, as record mode's
 * Versions view: save, compare, restore). They read what the bridge reports (sc:page: outline,
 * head) and the site's file listing; nothing here writes content.
 *
 * - Browse: a page opens in the app at the same path (index is /); a record opens in Properties,
 *   and on the page its channel names for this app, if there is one.
 * - Outline: the records on the page in document order, each with its fields. A click scrolls
 *   the app to it and selects it (sc:reveal), so it opens in Properties as a click in the app does.
 * - Page: the head the app rendered, and for each value the fields on the page that show it.
 *   Headless apps set these in code; when the site has a document at this path, a link opens it.
 */
import { listingItems } from './core/model/listing.js';
import { pageUrl, channelUrl } from './core/routes.js';
import './ui/browse/browse.js'; // defined before its source is set

const make = (tag, props = {}, ...children) => {
  const el = Object.assign(document.createElement(tag), props);
  el.append(...children.filter((c) => c != null && c !== false));
  return el;
};

const HEAD_ROWS = [
  ['title', 'Title'], ['description', 'Description'], ['canonical', 'Canonical'], ['robots', 'Robots'], ['image', 'Image'],
];

/**
 * @param {object} o
 * @param {(type: string, payload?: object) => void} o.post a message to the app (bridge)
 * @param {() => { org: string, site: string, origin: string, url: string }} o.where
 * @param {Promise<{ daFetch: Function, sourceBus: (org: string, site: string) => Promise<boolean> }>} o.connected
 * @param {(url: string) => void} o.navigate load an address in the app's frame
 * @param {(path: string) => Promise<{ record: boolean, schema?: string }>} o.inspect what a site file is
 * @param {() => object[]} o.channels the site's channels rows
 * @param {(path: string) => void} o.openRecord
 * @param {(org: string, site: string, path: string, sourceBus: boolean) => string} o.editPage the page editor's URL
 * @param {() => ({ label: string, render: (el: HTMLElement) => void } | null)} o.versions the open record's
 */
export default function startPanels({
  post, where, connected, navigate, inspect, channels, openRecord, editPage, versions,
}) {
  const $ = (id) => document.getElementById(id);
  const tabs = $('rail-tabs');
  const panels = {
    browse: $('panel-browse'), outline: $('panel-outline'), page: $('panel-page'), versions: $('panel-versions'), properties: $('live'),
  };
  let current = 'properties';
  let outline = [];
  let selectedPath = '';
  let selectedField = '';
  let head = null;
  tabs.hidden = false;

  function show(name) {
    current = name;
    Object.entries(panels).forEach(([key, el]) => { el.hidden = key !== name; });
    tabs.querySelectorAll('[data-tab]').forEach((b) => {
      const on = b.dataset.tab === name;
      b.classList.toggle('is-selected', on);
      b.setAttribute('aria-selected', String(on));
    });
    if (name === 'browse') browseRoot();
    if (name === 'versions') renderVersions();
  }

  // ---- Versions ----
  function renderVersions() {
    const open = versions();
    $('versions-title').textContent = open ? open.label : '';
    $('versions-refresh').hidden = !open;
    if (!open) {
      $('versions-body').replaceChildren(make('p', { className: 'panel-placeholder', textContent: 'Select content in the app, or a record in Outline, to see its version history.' }));
      return;
    }
    open.render($('versions-body')); // the view reports its own errors
  }
  $('versions-refresh').addEventListener('click', renderVersions);
  tabs.addEventListener('click', (e) => {
    const b = e.target.closest('[data-tab]');
    if (b) show(b.dataset.tab);
  });

  // ---- Outline ----
  // as Experience Workspace's Outline (da-live canvas/ew-page-outline): each record is a grey
  // section header, its fields rows under it with a line of their text; the selection is blue.
  const collapsed = new Set();
  function renderOutline() {
    const list = $('outline-list');
    if (!outline.length) {
      list.replaceChildren(make('p', { className: 'panel-placeholder', textContent: 'Nothing on this page is marked as editable content.' }));
      return;
    }
    list.replaceChildren(...outline.map((r) => {
      const open = !collapsed.has(r.path);
      const toggle = make('button', {
        type: 'button', className: 'ol-chevron', ariaLabel: `${open ? 'Collapse' : 'Expand'} ${r.label || r.path}`, ariaExpanded: String(open),
      });
      toggle.addEventListener('click', () => {
        if (collapsed.has(r.path)) collapsed.delete(r.path); else collapsed.add(r.path);
        renderOutline();
      });
      const name = make('button', {
        type: 'button', className: 'ol-name', title: r.path, textContent: r.label || r.path.split('/').pop(),
      });
      name.addEventListener('click', () => post('sc:reveal', { path: r.path }));
      const head = make('div', { className: 'ol-head' }, toggle, name);
      head.style.setProperty('--depth', r.depth ?? 0);
      head.classList.toggle('selected', r.path === selectedPath && !selectedField);
      const fields = open ? r.fields.map((f) => {
        const snippet = f.kind === 'media' ? (f.media || f.text || '').split('/').pop().split('?')[0] : (f.text || '').replace(/\s+/g, ' ').trim();
        const b = make(
          'button',
          { type: 'button', className: `ol-field${snippet ? ' has-snippet' : ''}`, title: snippet || f.label },
          make('span', { className: 'ol-stack' }, make('span', { className: 'ol-label', textContent: f.label }), snippet ? make('span', { className: 'ol-snippet', textContent: snippet }) : null),
        );
        b.style.setProperty('--depth', r.depth ?? 0);
        b.classList.toggle('selected', r.path === selectedPath && f.field === selectedField);
        b.addEventListener('click', () => post('sc:reveal', { path: r.path, field: f.field }));
        return b;
      }) : [];
      return make('div', { className: 'ol-section' }, head, ...fields);
    }));
  }

  // ---- Page ----
  async function renderPage() {
    const box = $('page-meta');
    if (!head) {
      box.replaceChildren(make('p', { className: 'panel-placeholder', textContent: 'Waiting for the app…' }));
      return;
    }
    const rows = HEAD_ROWS.filter(([key]) => head[key]).map(([key, label]) => {
      const from = (head.sources?.[key] ?? []).map((s) => {
        const owner = outline.find((r) => r.path === s.path);
        const link = make('button', { type: 'button', className: 'link', textContent: `${owner?.label || s.path.split('/').pop()} › ${s.label}` });
        link.addEventListener('click', () => post('sc:reveal', { path: s.path, field: s.field }));
        return link;
      });
      return make(
        'div',
        { className: 'meta-row' },
        make('p', { className: 'meta-label', textContent: label }),
        // read-only: a headless page's head is built by the app, from the fields named under it
        make('input', {
          className: 'meta-value', type: 'text', readOnly: true, value: head[key], title: head[key], ariaLabel: label,
        }),
        from.length
          ? make('p', { className: 'meta-from' }, 'From ', ...from.flatMap((l, i) => (i ? [', ', l] : [l])))
          : make('p', { className: 'meta-from soft', textContent: 'Set by the app' }),
      );
    });
    const doc = make('p', { className: 'panel-note' });
    box.replaceChildren(...rows, doc);
    // a document at this path in the site (a page of an Edge Delivery site, or one kept for this route)
    const { org, site, url } = where();
    if (!org || !url) return;
    let path;
    try { path = new URL(url).pathname.replace(/\/$/, '/index') || '/index'; } catch { return; }
    const { daFetch, sourceBus } = await connected;
    const bus = await sourceBus(org, site);
    const src = bus ? `https://api.aem.live/${org}/sites/${site}/source${path}.html` : `https://admin.da.live/source/${org}/${site}${path}.html`;
    const found = await daFetch(src, { method: 'HEAD' }).then((r) => r.ok).catch(() => false);
    if (where().url !== url) return; // the app moved on meanwhile
    if (found) doc.replaceChildren(make('a', { href: editPage(org, site, path, bus), target: '_top', textContent: `Open ${path} in the page editor` }));
  }

  // ---- Browse ----
  async function list(folder) {
    const { org, site } = where();
    const { daFetch, sourceBus } = await connected;
    const bus = await sourceBus(org, site);
    const url = bus ? `https://api.aem.live/${org}/sites/${site}/source${folder}/` : `https://admin.da.live/list/${org}/${site}${folder}`;
    const resp = await daFetch(url);
    if (!resp.ok) throw new Error(`Couldn't list ${folder || '/'} (${resp.status}).`);
    return listingItems(await resp.json(), folder, bus);
  }

  /** The site path of the page in the app now (index for a folder's own page), to mark it in the tree. */
  function currentPath() {
    try {
      const { pathname } = new URL(where().url);
      return pathname.endsWith('/') ? `${pathname}index` : pathname;
    } catch { return ''; }
  }

  const browse = $('browse');

  async function openFile(path) {
    const { origin, org, site } = where();
    browse.status = 'Opening…';
    try {
      const kind = await inspect(path);
      if (kind.record) {
        const url = channelUrl(channels(), {
          schema: kind.schema, path, org, site,
        }, origin);
        if (url) navigate(url);
        openRecord(path);
        show('properties');
        browse.status = url ? '' : 'No channel shows this record in this app, so the page stays as it is.';
        return;
      }
      navigate(pageUrl(origin, path));
      browse.status = '';
    } catch (error) {
      browse.status = error.message;
    }
  }

  browse.source = {
    list,
    open: openFile,
    /** A page's URL on aem.page, as EW's Copy URL (a folder's index is the folder). */
    url: (path) => {
      const { org, site } = where();
      return org ? `https://main--${site}--${org}.aem.page${path.replace(/\/index$/, '/')}` : undefined;
    },
  };

  /** Points Browse at the app's site and the page in it; it loads only what it hasn't yet. */
  function browseRoot() {
    const { org, site } = where();
    browse.root = org ? `${org}/${site}` : '';
    browse.current = currentPath();
  }

  $('browse-refresh').addEventListener('click', () => browse.refresh());

  return {
    show,
    /** Whether a panel is the one on screen. */
    showing: (name) => current === name,
    /** What the bridge reported about the page now in the app. */
    page(msg) {
      outline = Array.isArray(msg.outline) ? msg.outline : [];
      head = msg.head && typeof msg.head === 'object' ? msg.head : null;
      renderOutline();
      renderPage();
      if (current === 'browse') browseRoot();
    },
    /** Something was selected in the app (or in Outline), a record or one of its fields: show its form, or its versions if they're open. */
    selected(path, field = '') {
      selectedPath = path;
      selectedField = field || '';
      renderOutline();
      show(current === 'versions' ? 'versions' : 'properties');
    },
    /** The record in Properties changed (its form is ready): Versions follows it. */
    recordOpened() {
      if (current === 'versions') renderVersions();
    },
  };
}
