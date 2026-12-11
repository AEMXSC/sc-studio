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
 * Page mode's tool panel (ui/tool-panel/controller.js), as Experience Workspace's page editor has
 * it: Files (the site's files), Outline (what on this page can be edited) and Page (the page's
 * metadata), beside Properties (the selected record's form) and Versions (that record's history, as
 * record mode's Versions view: save, compare, restore). They read what the bridge reports (sc:page:
 * outline, head) and the site's file listing; nothing here writes content.
 *
 * - Files: a page opens in the app at the same path (index is /); a record opens in Properties,
 *   and on the page its channel names for this app, if there is one.
 * - Outline: the records on the page in document order, each with its fields. A click scrolls
 *   the app to it and selects it (sc:reveal), so it opens in Properties as a click in the app does.
 * - Page: the head the app rendered, and for each value the fields on the page that show it.
 *   Headless apps set these in code; when the site has a document at this path, a link opens it.
 */
import { listingItems } from '../../core/model/listing.js';
import { pageUrl, channelUrl } from '../../core/routes.js';
import '../browse/browse.js'; // defined before its source is set
import '../page-outline/page-outline.js';
import '../page-metadata/page-metadata.js';
import './rail-panel.js';
import startTools from '../tool-panel/controller.js';

const make = (tag, props = {}, ...children) => {
  const el = Object.assign(document.createElement(tag), props);
  el.append(...children.filter((c) => c != null && c !== false));
  return el;
};

/**
 * @param {object} o
 * @param {(type: string, payload?: object) => void} o.post a message to the app (bridge)
 * @param {() => { org: string, site: string, origin: string, url: string }} o.where
 * @param {Promise<{ daFetch: Function, sourceBus: Function }>} o.connected the signed-in fetch,
 *   and `sourceBus(org, site)`: whether a site is on Helix 6
 * @param {(url: string) => void} o.navigate load an address in the app's frame
 * @param {(path: string) => Promise<{ record: boolean, schema?: string }>} o.inspect what a site
 *   file is
 * @param {() => object[]} o.channels the site's channels rows
 * @param {(path: string) => void} o.openRecord
 * @param {(org: string, site: string, path: string, sourceBus: boolean) => string} o.editPage
 *   the page editor's URL
 * @param {() => ({ label: string, render: (el: HTMLElement) => void } | null)} o.versions the
 *   open record's history (record mode's Versions view), or null when none is open
 */
export default function startPanels({
  post, where, connected, navigate, inspect, channels, openRecord, editPage, versions,
}) {
  const $ = (id) => document.getElementById(id);
  let outline = [];
  let head = null;
  // the tool panel (ui/tool-panel/controller.js): started below, once its views can draw
  let tools = null;
  const show = (name) => tools.show(name);
  const current = () => tools?.active();

  // ---- Versions ----
  function renderVersions() {
    const open = versions();
    Object.assign($('panel-versions'), { label: open ? open.label : '', refreshable: !!open });
    if (!open) {
      $('versions-body').replaceChildren(make('p', { className: 'panel-placeholder', textContent: 'Select content in the app, or a record in Outline, to see its version history.' }));
      return;
    }
    open.render($('versions-body')); // the view reports its own errors
  }
  $('panel-versions').addEventListener('refresh', renderVersions);

  // ---- Outline (ui/page-outline, <sc-page-outline>) ----
  const pageOutline = $('page-outline');
  pageOutline.addEventListener('reveal', ({ detail }) => post('sc:reveal', detail));

  // ---- Page (ui/page-metadata, <sc-page-metadata>) ----
  const pageMeta = $('page-meta');
  pageMeta.addEventListener('reveal', ({ detail }) => post('sc:reveal', detail));

  /** The head the app rendered; and a link to the page editor if the site has a document here. */
  async function renderPage() {
    pageMeta.head = head;
    pageMeta.records = outline;
    pageMeta.editUrl = '';
    // a document at this path in the site (an Edge Delivery page, or one kept for this route)
    const { org, site, url } = where();
    if (!head || !org || !url) return;
    let path;
    try { path = new URL(url).pathname.replace(/\/$/, '/index') || '/index'; } catch { return; }
    const { daFetch, sourceBus } = await connected;
    const bus = await sourceBus(org, site);
    const src = bus ? `https://api.aem.live/${org}/sites/${site}/source${path}.html` : `https://admin.da.live/source/${org}/${site}${path}.html`;
    const found = await daFetch(src, { method: 'HEAD' }).then((r) => r.ok).catch(() => false);
    if (where().url !== url) return; // the app moved on meanwhile
    if (found) Object.assign(pageMeta, { editUrl: editPage(org, site, path, bus), editPath: path });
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

  /** The site path of the app's page now (index for a folder's own page), marked in the tree. */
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

  $('panel-browse').addEventListener('refresh', () => browse.refresh());

  tools = startTools({
    panel: $('tools'),
    header: $('header'),
    views: [
      { id: 'properties', label: 'Properties', el: $('live') },
      { id: 'outline', label: 'Outline', el: $('panel-outline') },
      {
        id: 'browse', label: 'Files', el: $('panel-browse'), onShow: browseRoot,
      },
      { id: 'page', label: 'Page', el: $('panel-page') },
      {
        id: 'versions', label: 'Versions', el: $('panel-versions'), onShow: renderVersions,
      },
    ],
  });

  return {
    show,
    /** Whether a panel is the one on screen. */
    showing: (name) => current() === name,
    /** What the bridge reported about the page now in the app. */
    page(msg) {
      outline = Array.isArray(msg.outline) ? msg.outline : [];
      head = msg.head && typeof msg.head === 'object' ? msg.head : null;
      pageOutline.records = outline;
      renderPage();
      if (current() === 'browse') browseRoot();
    },
    /**
     * Something was selected in the app (or in Outline), a record or one of its fields: show its
     * form, or its versions if they're open.
     */
    selected(path, field = '') {
      pageOutline.selectedPath = path;
      pageOutline.selectedField = field || '';
      show(current() === 'versions' ? 'versions' : 'properties');
    },
    /** The record in Properties changed (its form is ready): Versions follows it. */
    recordOpened() {
      if (current() === 'versions') renderVersions();
    },
  };
}
