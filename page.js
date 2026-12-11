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
 * Page mode: open any app by its URL, click what you want to change, edit it in place
 * or in the form, and the app shows it as you type, like Universal Editor for
 * structured content. The app adds bridge.js (see its header for the markup); Studio
 * learns the app's DA site from the bridge and opens each clicked record in the live
 * form. Only apps listed in that site's "channels" sheet (or on localhost) can edit.
 */
import { convertHtmlToJson } from './tools/deps/da-sc-sdk/dist/index.js';
import { startLiveForm } from './live.js';
import { ewOrigin, studioRecordUrl, schemaEditorUrl } from './adapters/shell.js';
import { imageCards } from './assets.js';
import { repositoryConfig } from './adapters/assets.js';
import wirePublish from './publish.js';
import { recordTitle } from './core/model/record-helpers.js';
import { isSourceBus } from './adapters/version-api.js';
import startPanels from './panels.js';
import startVersions from './versions.js';
import imsEmail from './adapters/ims.js';
import { LOCAL_HOST, appUrl } from './core/model/address.js';
import './ui/canvas-header/canvas-header.js';

const $ = (id) => document.getElementById(id);
const V = 1;
const LAST_APP = 'sc-studio.app';
const SITE = /^([a-z0-9-]+)\/([a-z0-9-]+)$/i;
const FIELD = /^[A-Za-z_][\w-]*$/;
const DRAFT_MS = 250;

/** Origins of a site's channel URLs, with the URL tokens filled in. */
function channelOrigins(config, org, site) {
  const rows = (config?.channels ?? config?.previews)?.data ?? [];
  return rows.flatMap((r) => ['page', 'live'].map((tld) => String(r.url ?? '')
    .replaceAll('{org}', org).replaceAll('{site}', site).replaceAll('{tld}', tld)
    .replace(/\{[a-z]+\}/g, 'x')))
    .map((url) => { try { return new URL(url).origin; } catch { return null; } })
    .filter(Boolean);
}

function remember(value) {
  try {
    if (value === undefined) return window.localStorage.getItem(LAST_APP) ?? '';
    window.localStorage.setItem(LAST_APP, value);
  } catch {
    // storage blocked: the address bar just starts empty
  }
  return '';
}

/**
 * @param {Promise<{ sdk: object, daFetch: Function }>} o.connected DA's sign-in. Page mode starts
 *   before it arrives (DA's shell hands it over a second or more after Studio loads), so the app
 *   loads meanwhile; only the channels check, records and Publish wait for it.
 */
/** The site's files in Experience Workspace, on the host that frames Studio. */
export const siteFilesUrl = (org, site, origin = ewOrigin()) => `${origin}/#/${org}/${site}`;

export default function startPageMode({ connected, loadSiteConfig }) {
  const header = $('header');
  header.backHref = `${ewOrigin()}/`;
  const frame = $('preview-frame');
  const state = {
    origin: '', org: '', site: '', allowed: false, check: null, edit: true, live: null, path: '', opening: Promise.resolve(), records: [],
  };
  let draftTimer;
  let opens = 0;
  // ?record=: the record to open in the rail once the app passes the channels check
  const asked = new URLSearchParams(window.location.search).get('record') ?? '';
  let pendingRecord = asked.startsWith('/') ? asked : '';

  const setStatus = (text, kind = '') => Object.assign(header, { status: text, statusKind: kind });
  const post = (type, payload = {}) => state.origin
    && frame.contentWindow?.postMessage({ ...payload, v: V, type }, state.origin);
  const els = {
    form: $('live-form'), status: $('live-status'), send: $('live-send'),
  };

  function open(input) {
    const url = appUrl(input);
    if (!url) {
      setStatus('Enter the app\'s address, e.g. my-app.vercel.app or localhost:3001', 'err');
      return;
    }
    Object.assign(state, {
      origin: url.origin, org: '', site: '', allowed: false, check: null,
    });
    header.openHref = url.href;
    const opened = ++opens; // a later open wins
    if (document.readyState === 'complete') frame.src = url.href;
    else window.addEventListener('load', () => { if (opened === opens) frame.src = url.href; }, { once: true });
    showLocation(url.href);
    remember(state.href);
    setStatus('Opening the app…');
  }

  /** The app told us which DA site it reads: only listed apps (or localhost) may edit. */
  async function onPage({
    site, records, labels, url, outline, head,
  }) {
    showLocation(url);
    // the records on the page, named as the app shows them (for Publish)
    state.records = (Array.isArray(records) ? records : [])
      .filter((path) => typeof path === 'string' && path.startsWith('/'))
      .map((path) => ({ path, label: (typeof labels?.[path] === 'string' && labels[path]) || path.split('/').pop() }));
    const [, org, name] = SITE.exec(site ?? '') ?? [];
    if (!org) {
      setStatus('This app doesn\'t say which Experience Workspace site it reads. Add <meta name="sc:site" content="org/site"> (see the README).', 'err');
      return;
    }
    if (org !== state.org || name !== state.site || !state.check) {
      Object.assign(state, { org, site: name, allowed: false });
      Object.assign(header, { backHref: siteFilesUrl(org, name), backLabel: name });
      // one check per site, shared by the page reports that arrive while it runs
      state.check = connected.then(({ sdk }) => Promise.all([
        loadSiteConfig({ org, site: name }, sdk.token),
        loadSiteConfig({ org, site: '' }, sdk.token), // the org config, where EW also looks for AEM Assets
      ])).then(([config, orgConfig]) => {
        state.repo = repositoryConfig(config, orgConfig);
        state.config = config;
        return LOCAL_HOST.test(new URL(state.origin).hostname) || channelOrigins(config, org, name).includes(state.origin);
      });
    }
    state.allowed = await state.check;
    if (!state.allowed) {
      setStatus(`This app isn't listed in ${org}/${name}'s channels, so it can't be edited here. Add it to the site's "channels" sheet.`, 'err');
      return;
    }
    post('sc:mode', { edit: state.edit, accepts: true }); // the app may start inline edits on click
    panels?.page({ outline, head });
    // back from record mode (Open in visual editor): that record opens in the rail
    if (pendingRecord) {
      const path = pendingRecord;
      pendingRecord = '';
      openRecord(path);
    }
    const count = records?.length ?? 0;
    const recordsHere = `${count} ${count === 1 ? 'record' : 'records'} on this page`;
    header.addressTitle = `${org}/${name} · ${recordsHere}`;
    setStatus(`${org}/${name} · ${count} ${count === 1 ? 'record' : 'records'} on this page · ${state.edit ? 'click anything to edit it' : 'previewing'}`, 'ok');
  }

  /** Like Universal Editor's location: the address follows the app as you navigate in it. */
  function showLocation(href) {
    let url;
    try {
      url = new URL(href);
    } catch {
      return;
    }
    if (url.origin !== state.origin) return;
    header.openHref = url.href;
    url.searchParams.delete('tier'); // Studio adds it; the author never typed it
    state.href = url.href;
    header.href = url.href; // the bar shows it at rest, not while the author types
  }

  function sendDraft() {
    clearTimeout(draftTimer);
    draftTimer = setTimeout(() => state.live && post('sc:draft', { path: state.path, data: state.live.draft() }), DRAFT_MS);
  }

  function showHistory() {
    header.canUndo = Boolean(state.live?.canUndo());
    header.canRedo = Boolean(state.live?.canRedo());
  }

  /** Point at the field in the form; focus it when the app can't edit it in place. */
  function showField(field, inline) {
    document.querySelectorAll('.field.is-target').forEach((f) => f.classList.remove('is-target'));
    const input = field && els.form.querySelector(`[data-pointer="${CSS.escape(`/data/${field}`)}"]`);
    if (!input) return;
    input.closest('.field')?.classList.add('is-target');
    input.scrollIntoView({ block: 'nearest' });
    if (!inline) input.focus();
  }

  async function openRecord(path) {
    if (state.path === path && state.live) return;
    const { sdk, daFetch } = await connected;
    await state.live?.close();
    Object.assign(state, { live: null, path, versions: null });
    // the previous record's form is no longer connected: never leave it on screen
    els.form.replaceChildren();
    showHistory(); // history is per record
    $('edit-schema').hidden = true;
    $('open-record').hidden = true;
    // the rail's tabs decide what shows (panels.js): the form stays hidden behind Versions
    $('live').hidden = panels ? !panels.showing('properties') : false;
    $('live').classList.remove('empty');
    Object.assign($('record-label'), { textContent: path.split('/').pop(), title: path });
    $('record-bar').hidden = false;
    try {
      state.live = await startLiveForm({
        doc: { org: state.org, site: state.site, path },
        daFetch,
        token: sdk.token,
        repoConfig: state.repo,
        els,
        onDraft: sendDraft,
        onPublished: () => {},
        onHistory: showHistory,
        decorate: (form, setField) => imageCards(form, {
          setField,
          repoConfig: state.repo,
          token: sdk.token,
          status: (text) => { els.status.textContent = text; },
          doc: { org: state.org, site: state.site, path },
          daFetch,
        }),
      });
      showHistory();
      // its history, for the Versions panel: the same view as record mode's
      const { live } = state;
      state.versions = startVersions({
        doc: { org: state.org, site: state.site, path },
        daFetch,
        draft: () => live.draft(),
        saved: () => live.saved(),
        labelFor: (key) => live.schema?.properties?.[key]?.title || key,
        createVersion: (label) => live.createVersion(label),
        // the form and the app show the restored record; the rail stays on Versions
        onRestored: async () => {
          state.path = ''; // open it again, from the restored source
          await openRecord(path);
          if (state.live) post('sc:draft', { path, data: state.live.draft() });
        },
      });
      panels?.recordOpened();
      $('record-label').textContent = recordTitle({ metadata: { title: state.live.title }, data: state.live.draft() }, path.split('/').pop());
      // the record's model in Experience Workspace's schema editor
      Object.assign($('edit-schema'), { href: schemaEditorUrl(state.org, state.site, state.live.schemaName), hidden: false });
      // the whole record in Studio's record mode (every field, its channels), on the same code
      Object.assign($('open-record'), { href: studioRecordUrl(state.org, state.site, path, { from: state.href }), hidden: false });
    } catch (error) {
      els.status.textContent = error.message;
      state.path = '';
    }
  }

  /** The rail's second line, as in Universal Editor: the selected field with its type. */
  function showSelection(label, kind) {
    const icons = { text: 'T', richtext: '¶', media: '▣' };
    $('field-icon').textContent = icons[kind] ?? '▤';
    $('field-name').textContent = typeof label === 'string' && label ? label : 'Whole record';
    $('record-field').hidden = false;
  }

  function onSelect({
    path, field, label, inline, kind,
  }) {
    if (!state.allowed || typeof path !== 'string' || !path.startsWith('/')) return;
    const name = typeof field === 'string' && FIELD.test(field) ? field : null;
    showSelection(label, name ? kind : 'record');
    panels?.selected(path, name);
    // one record at a time: a second click waits for the first record to open
    state.opening = state.opening.then(async () => {
      await openRecord(path);
      if (state.path !== path || !state.live) return;
      showField(name, inline === true);
      post('sc:record', { path, data: state.live.draft() });
    });
  }

  function onEdit({ path, field, value }) {
    if (!state.allowed || !state.live || path !== state.path) return;
    if (typeof field !== 'string' || !FIELD.test(field) || typeof value !== 'string') return;
    const pointer = `/data/${field}`;
    try {
      state.live.setField(pointer, value);
    } catch {
      els.status.textContent = `"${field}" isn't a field of this record's schema, so the change wasn't kept.`;
      return;
    }
    const input = els.form.querySelector(`[data-pointer="${CSS.escape(pointer)}"]`);
    if (input && document.activeElement !== input) input.value = value;
  }

  window.addEventListener('message', (e) => {
    if (e.source !== frame.contentWindow || e.origin !== state.origin || e.data?.v !== V) return;
    const { type, ...msg } = e.data;
    if (type === 'sc:ready') post('sc:connect', { edit: state.edit, accepts: state.allowed });
    else if (type === 'sc:page') onPage(msg).catch((error) => setStatus(`Couldn't check the app: ${error.message}`, 'err'));
    else if (type === 'sc:select') onSelect(msg);
    else if (type === 'sc:edit') onEdit(msg);
  });

  /** A site file: a record (structured content, opens in Properties) or a page (opens in the app). */
  async function inspect(path) {
    const { daFetch } = await connected;
    const bus = await isSourceBus(daFetch, state.org, state.site);
    const src = bus
      ? `https://api.aem.live/${state.org}/sites/${state.site}/source${path}.html`
      : `https://admin.da.live/source/${state.org}/${state.site}${path}.html`;
    const resp = await daFetch(src, { cache: 'no-store' });
    if (!resp.ok) throw new Error(`Couldn't read ${path} (${resp.status}).`);
    const html = await resp.text();
    if (!/class="da-form"/.test(html)) return { record: false };
    const { json } = convertHtmlToJson({ html });
    return { record: true, schema: json?.metadata?.schemaName ?? '' };
  }

  let panels = null;

  /** The header and rail menus, laid out like Universal Editor's. */
  function wireChrome() {
    document.body.classList.add('page-mode');
    // who is signed in, for Versions' "Only me": the IMS profile, with the token Studio already holds
    connected.then(({ sdk }) => imsEmail(sdk.token))
      .then((email) => { state.email = email; if (panels?.showing('versions')) panels.show('versions'); })
      .catch(() => {});
    panels = startPanels({
      post,
      where: () => ({
        org: state.org, site: state.site, origin: state.origin, url: state.href,
      }),
      connected: connected.then(({ daFetch }) => ({ daFetch, sourceBus: (org, site) => isSourceBus(daFetch, org, site) })),
      navigate: (href) => {
        const url = appUrl(href);
        if (url) frame.src = url.href;
      },
      inspect,
      channels: () => (state.config?.channels ?? state.config?.previews)?.data ?? [],
      openRecord: (path) => { state.opening = state.opening.then(() => openRecord(path)); },
      editPage: (org, site, path, bus) => `${ewOrigin()}/${bus ? 'canvas' : 'edit'}#/${org}/${site}${path}`,
      versions: () => (state.versions && state.live ? {
        label: $('record-label').textContent || state.path.split('/').pop(),
        render: (el) => state.versions.render(el, { email: state.email }),
      } : null),
    });
    header.mode = 'page';
    // Publish works on every record on the page, as in Universal Editor (publish.js)
    connected.then(({ sdk, daFetch }) => wirePublish({
      el: $('publish-btn'),
      page: () => ({ org: state.org, site: state.site, records: state.allowed ? state.records : [] }),
      daFetch,
      token: sdk.token,
      beforePublish: async () => {
        if (!state.live) return [];
        await state.live.saved();
        return state.live.errors() ? [state.path] : [];
      },
      afterPublish: () => state.live?.refresh(),
    }));
    $('record-menu').append($('edit-schema'));
    $('edit-schema').className = '';
    document.querySelectorAll('.menu').forEach((menu) => menu.addEventListener('click', (e) => {
      if (e.target.closest('button, a')) menu.hidePopover();
    }));

    header.addEventListener('undo', () => state.live?.undo());
    header.addEventListener('redo', () => state.live?.redo());
    // Ctrl/⌘+Z outside text fields (inside one, the browser's own undo applies)
    document.addEventListener('keydown', (e) => {
      if (!(e.ctrlKey || e.metaKey) || e.target.closest?.('input, textarea, select, [contenteditable]')) return;
      const key = e.key.toLowerCase();
      if (key === 'z' && !e.shiftKey) state.live?.undo();
      else if ((key === 'z' && e.shiftKey) || key === 'y') state.live?.redo();
      else return;
      e.preventDefault();
    });
    header.addEventListener('reload-app', () => { if (state.origin) frame.src = header.openHref; });
    header.addEventListener('navigate', (e) => open(e.detail.input));
    header.addEventListener('device', (e) => { $('device').dataset.size = e.detail.size; });
    header.addEventListener('mode', (e) => {
      state.edit = e.detail.edit;
      document.body.classList.toggle('previewing', !state.edit); // like UE: the rail hides, the app fills
      post('sc:mode', { edit: state.edit, accepts: state.allowed });
      if (state.allowed) setStatus(state.edit ? 'Click anything in the app to edit it' : 'Previewing: links and buttons work', 'ok');
    });
  }

  wireChrome();
  $('live').hidden = false;
  $('live').classList.add('empty'); // until something in the app is selected

  const start = new URLSearchParams(window.location.search).get('app') || remember();
  // reopen the last app (or ?app=): an address on screen with an empty canvas reads as broken
  if (start) open(start);
  else header.focusAddress();
}
