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
 * Record mode's Info panel, as the Content Fragment editor's right panel: its views (Info,
 * Versions, References) are tabs in the panel's header, and it docks beside the channel
 * preview, which narrows to make room and stays live. The Info view is the `sc-info`
 * element (ui/info): Basic, the record's details as Experience Workspace shows a file's, and
 * Metadata, the record's own metadata and the model's metadata and governance forms.
 */
import versionApi from './adapters/version-api.js';
import {
  fileDetails, publishState, shortNames, versionSpan,
} from './core/model/versions.js';
import './ui/info/info.js';

const DA_ADMIN = 'https://admin.da.live';
const AEM_ADMIN = 'https://admin.hlx.page';

const make = (tag, props = {}, ...children) => {
  const el = Object.assign(document.createElement(tag), props);
  el.append(...children.filter((c) => c !== null && c !== undefined && c !== false));
  return el;
};

/** AEM's status for one environment, as the Info view shows it: when, by whom and where. */
const aemEnv = (env) => (env?.lastModified
  ? { at: env.lastModified, by: shortNames([env.lastModifiedBy]), url: env.url ?? '' }
  : null);

/**
 * @param {object} o
 * @param {HTMLElement} o.header the preview's <sc-canvas-header>: while the panel is closed
 *   it shows the button that opens it again (`show-info`)
 * @param {HTMLElement} o.panel the panel: its views are tabs in its header, as in Experience
 *   Workspace's page editor (Browse, Outline, Versions), and it closes from that header
 * @param {{ org: string, site: string, path: string }} o.doc
 * @param {(url: string, opts?: object) => Promise<Response>} o.daFetch
 * @param {string} o.token for AEM's status (the content source token)
 * @param {{ name: string, title: string, url: string }} o.model
 * @param {() => string} o.title the record's title
 * @param {() => { schemaName: string, title: string }} o.metadata the record's own metadata
 * @param {(container: HTMLElement) => Promise<void>} o.governance renders the model's
 *   metadata and governance forms into the Metadata tab
 * @param {Object<string, { title: string, render: (container: HTMLElement) => (void | Promise<void>) }>} o.views
 *   the panel's other views (versions, references), drawn each time they open
 * @returns {{ refresh: () => void }}
 */
export default function startInfo({
  header, panel, doc, daFetch, token, model, title, metadata, governance, views: extra = {},
}) {
  const { org, site, path } = doc;
  const info = document.createElement('sc-info');
  const forms = make('div', { slot: 'metadata' });
  info.append(forms);
  let formsStarted = false;
  info.addEventListener('tab', (e) => {
    if (e.detail.tab !== 'metadata' || formsStarted) return;
    formsStarted = true;
    governance(forms).catch((error) => forms.append(make('p', { className: 'info-note', textContent: error.message })));
  });

  const close = make('button', {
    type: 'button', className: 'icon info-close', ariaLabel: 'Close panel', title: 'Close panel', innerHTML: '<i class="i i-splitright" aria-hidden="true"></i>',
  });
  const views = {
    info: { title: 'Info', el: make('div', { className: 'info-view' }, info) },
    ...Object.fromEntries(Object.entries(extra).map(([name, v]) => [name, { ...v, el: make('div', { className: 'info-body info-view' }) }])),
  };
  const viewTabs = Object.entries(views).map(([name, v]) => {
    const b = make('button', {
      type: 'button', role: 'tab', className: 'panel-tab', textContent: v.title,
    });
    b.dataset.view = name;
    b.addEventListener('click', () => open(name)); // eslint-disable-line no-use-before-define
    return b;
  });
  const tabBar = make('div', { className: 'panel-tabs', role: 'tablist', ariaLabel: 'Record details' }, ...viewTabs);
  panel.replaceChildren(make('div', { className: 'info-head' }, tabBar, close), ...Object.values(views).map((v) => v.el));

  // one view at a time. The panel closes from its header; while it is closed, the preview's
  // toolbar shows the button that opens it again, on the view it last showed
  let current = null;
  let last = 'info';
  const draw = () => (current === 'info' ? refresh() : views[current]?.render(views[current].el)); // eslint-disable-line no-use-before-define
  function open(name) {
    current = name && views[name] ? name : null;
    if (current) last = current;
    panel.hidden = !current;
    header.infoOpen = Boolean(current);
    panel.parentElement.classList.toggle('info-open', Boolean(current)); // the preview narrows beside it
    viewTabs.forEach((b) => b.setAttribute('aria-selected', String(b.dataset.view === current)));
    if (!current) return;
    Object.entries(views).forEach(([n, v]) => { v.el.hidden = n !== current; });
    draw();
  }
  close.addEventListener('click', () => { open(null); header.focusInfoToggle(); });
  header.addEventListener('show-info', () => {
    open(last);
    viewTabs.find((b) => b.dataset.view === last)?.focus();
  });
  header.infoAvailable = true;

  async function refresh() {
    // what is known now; the rest reads "Checking" until AEM and the history answer
    const known = {
      title: title(), location: `/${org}/${site}${path}`, model, metadata: metadata(),
    };
    info.details = info.details ? { ...info.details, ...known } : known;
    const folder = path.slice(0, path.lastIndexOf('/'));
    const [status, versions, listing] = await Promise.all([
      daFetch(`${AEM_ADMIN}/status/${org}/${site}/main${path}`, { headers: { 'x-content-source-authorization': `Bearer ${token}` } })
        .then((r) => (r.ok ? r.json() : { unauthorized: r.status === 401 || r.status === 403 }))
        .catch(() => null),
      versionApi({
        org, site, path, daFetch,
      }).list().catch(() => null),
      daFetch(`${DA_ADMIN}/list/${org}/${site}${folder}`, { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).catch(() => null),
    ]);
    const name = path.slice(folder.length + 1);
    const edited = (Array.isArray(listing) ? listing : []).find((i) => i.name === name && i.ext === 'html')?.lastModified ?? null;
    const counts = fileDetails(versions);
    info.details = {
      ...known,
      status: publishState(status, edited ?? 0),
      version: counts?.version ?? '—',
      modifiedBy: counts?.modifiedBy ?? '—',
      first: versionSpan(versions)?.first ?? null,
      edited,
      preview: aemEnv(status?.preview),
      live: aemEnv(status?.live),
      unauthorized: Boolean(status?.unauthorized),
    };
  }

  return { refresh: () => { if (current) draw(); } };
}
