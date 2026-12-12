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
/**
 * SC Studio (AEMXSC/sc-studio) — a DA app that puts the structured content
 * form next to a live preview of every channel that consumes it (kiosk,
 * website, phone). Same idea as AEM Content Fragment preview URLs, driven by
 * each site's own config, so one copy serves every site:
 *
 *   DA site config, sheet "channels" (or "previews"), one row per channel:
 *     schema  | label            | url                                          | device
 *     roast   | Kiosk · roast    | https://my-app.example/?tier={tier}&p={path} | kiosk
 *
 *   A site with neither sheet gets the form only.
 *
 *   URL tokens: {tier} preview|live · {tld} page|live · {path} /folder/x
 *               {slug} x · {org} · {site}
 *   Devices: phone · tablet · desktop · kiosk · car (empty = phone)
 *
 * The form (SC Editor) is drawn here on the structured content SDK: it autosaves, has
 * Preview and Publish, and sends the draft to the channel as you type (see "Live drafts"
 * below). Studio watches the record and refreshes the channel (and reindexes the path)
 * when a preview or publish lands.
 */
// eslint-disable-next-line import/no-unresolved
import DA_SDK from 'https://da.live/nx/utils/sdk.js';
import { startLiveForm } from './ui/form/live.js';
import { studioPageUrl, schemaEditorUrl } from './adapters/shell.js';
import { repositoryConfig } from './adapters/assets.js';
import { loadSiteConfig } from './adapters/site-config.js';
import startPageMode from './ui/page/page.js';
import { SC_API } from './core/routes.js';
import {
  DEVICES, channelsFor, fillChannel, resolveDoc,
} from './core/model/channels.js';
import startNested from './ui/form/nested.js';
import startSwitcher, { recordTitle } from './ui/switcher/switcher.js';
import startOutline from './ui/outline/controller.js';
import { recordNames } from './adapters/site-data.js';
import startInfo from './ui/info/controller.js';
import metadataTab from './ui/info/metadata-tab.js';
import startTools from './ui/tool-panel/controller.js';
import startVersions from './ui/versions/controller.js';
import imsEmail from './adapters/ims.js';
import startReferences from './ui/references/references.js';
import './ui/canvas-header/canvas-header.js';

const DA_SC = 'https://da-sc.adobeaem.workers.dev';
// Studio served by `aem up` (?ref=local): http://localhost channels are allowed too.
const LOCAL = window.location.hostname === 'localhost';

const $ = (id) => document.getElementById(id);

let ctx;
let channels = [];
let tier = 'preview';
let draft = null; // () => the live form's current data, once it has started
let draftTimer;
let switcher = null; // record mode's header (ui/switcher/switcher.js), with the live form
let outline = null; // record mode's Outline (ui/outline/controller.js)
// record mode's tool panel (ui/tool-panel/controller.js): Info, Versions, References
let tools = null;
// its Versions view (ui/versions/controller.js): Preview & Publish saves a version
let versions = null;

function setStatus(text, kind = '') {
  Object.assign($('header'), { status: text, statusKind: kind });
}

function fitDevice() {
  const ch = channels[$('header').channel];
  if (!ch) return;
  const { device } = ch; // each channel row names its device
  const wrap = $('device-wrap').getBoundingClientRect();
  const el = $('device');
  const { w, h } = DEVICES[device];
  const scale = Math.min((wrap.width - 32) / w, (wrap.height - 32) / h, 1);
  el.style.width = `${w}px`;
  el.style.height = `${h}px`;
  el.style.transform = `scale(${scale})`;
  el.dataset.device = device;
}

/** Open in visual editor: the app page this record was opened from, else the channel on screen. */
function pageLink() {
  if (!switcher || !ctx) return;
  const from = new URLSearchParams(window.location.search).get('from') ?? '';
  const ch = channels[$('header').channel];
  let app = '';
  if (/^https?:\/\//.test(from)) app = from;
  else if (ch) app = fillChannel(ch.url, ctx.doc, 'preview');
  switcher.setPageLink(app ? studioPageUrl(app, ctx.doc.path) : '');
}

function render() {
  const ch = channels[$('header').channel];
  if (!ch) return;
  const src = fillChannel(ch.url, ctx.doc, tier);
  $('header').openHref = src;
  // Cache-bust so a refresh after Send never shows a stale page.
  const url = new URL(src);
  url.searchParams.set('studio', Date.now().toString(36));
  $('preview-frame').src = url.href;
  fitDevice();
  pageLink();
}

/* ---- Live drafts: the channel shows unsaved changes as you type ----
 * Same messages as Frescopa Studio, so an app built for either Studio works in both:
 *   app -> Studio  { type: 'structured-content-ready' }
 *   Studio -> app  { type: 'structured-content', org, site, path, data }
 * Sent only with the live form and on the Preview tier, and only to the channel's own
 * origin. An app that doesn't listen still updates after Preview. */

function sendDraft() {
  const frame = $('preview-frame');
  if (!draft || tier !== 'preview' || !frame.src) return;
  const { org, site, path } = ctx.doc;
  frame.contentWindow?.postMessage({
    type: 'structured-content', org, site, path, data: draft(),
  }, new URL(frame.src).origin);
}

const sharedDrafts = new Map(); // referenced records edited in the rail: path -> data
function sendShared(path, data) {
  const frame = $('preview-frame');
  if (tier !== 'preview' || !frame.src) return;
  frame.contentWindow?.postMessage({
    type: 'structured-content', org: ctx.doc.org, site: ctx.doc.site, path, data,
  }, new URL(frame.src).origin);
}

function queueDraft() {
  clearTimeout(draftTimer);
  draftTimer = setTimeout(sendDraft, 250);
}

/* ---- Watch the record: when a preview or publish lands, refresh the channel ----
 * Reads the record from da-sc for the tier on screen. On a change it reindexes
 * that path in the Structured Content API (so brand-new records also appear in
 * channel queries) and reloads the preview. No manual reload needed. */
const WATCH_MS = 4000;
const seen = { preview: undefined, live: undefined };

async function reindex(t, path = ctx.doc.path) {
  const { doc, token } = ctx;
  const resp = await fetch(`${SC_API}/${t}/${doc.org}/${doc.site}/query.json`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ paths: [path] }),
  });
  if (!resp.ok) throw new Error(`index ${resp.status}`);
}

async function watch() {
  const { doc } = ctx;
  const t = tier;
  try {
    const resp = await fetch(`${DA_SC}/${t}/${doc.org}/${doc.site}${doc.path}`, { cache: 'no-store' });
    const body = resp.ok ? await resp.text() : `missing:${resp.status}`;
    const before = seen[t];
    seen[t] = body;
    if (before === undefined || before === body) return;
    setStatus(`${t === 'live' ? 'Live' : 'Draft'} change detected, updating channel…`);
    await reindex(t).catch((error) => {
      // eslint-disable-next-line no-console
      console.warn('channel preview: reindex failed, channel may lag', error);
    });
    render();
    setStatus(`Updated ${new Date().toLocaleTimeString()} · watching for changes`, 'ok');
  } catch (error) {
    // eslint-disable-next-line no-console
    console.warn('channel preview: watch failed', error);
  }
}

function wire() {
  const header = $('header');
  header.addEventListener('channel', render);
  header.addEventListener('reload', render);
  header.addEventListener('tier', (e) => {
    tier = e.detail.tier;
    render();
  });
  window.addEventListener('message', (e) => {
    const frame = $('preview-frame');
    if (e.source !== frame.contentWindow) return;
    if (e.data?.type === 'structured-content-ready') {
      sendDraft();
      sharedDrafts.forEach((data, path) => sendShared(path, data));
    }
  });
  new ResizeObserver(fitDevice).observe($('device-wrap'));
}

const daFetchFor = (sdk) => sdk.actions?.daFetch
  ?? ((url, opts = {}) => fetch(url, { ...opts, headers: { Authorization: `Bearer ${sdk.token}`, ...opts.headers } }));

/* ---- Undo and redo in record mode: page mode's header buttons and keys, on the live form ---- */
let showHistory = () => {};
function undoRedo(active) {
  const header = $('header');
  showHistory = () => {
    header.canUndo = Boolean(active()?.canUndo());
    header.canRedo = Boolean(active()?.canRedo());
  };
  ['undo', 'redo'].forEach((type) => header.addEventListener(type, () => active()?.[type]()));
  // Ctrl/⌘+Z outside text fields (inside one, the browser's own undo applies)
  document.addEventListener('keydown', (e) => {
    if (!(e.ctrlKey || e.metaKey) || e.target.closest?.('input, textarea, select, [contenteditable]')) return;
    const key = e.key.toLowerCase();
    if (key === 'z' && !e.shiftKey) active()?.undo();
    else if ((key === 'z' && e.shiftKey) || key === 'y') active()?.redo();
    else return;
    e.preventDefault();
  });
  showHistory();
}

/** The site's AEM Assets repository, for image fields (off if the org config can't be read). */
async function assetsRepository(token, doc, config) {
  const orgConfig = await loadSiteConfig({ org: doc.org, site: '' }, token).catch((error) => {
    // eslint-disable-next-line no-console
    console.warn('AEM Assets for image fields is off:', error.message);
    return {};
  });
  return repositoryConfig(config, orgConfig);
}

/** A reference's Open: the referenced record in this rail, over the page's form. */
function startRail({
  doc, daFetch, token, repoConfig,
}) {
  return startNested({
    els: {
      pane: $('nested'),
      form: $('nested-form'),
      status: $('nested-status'),
      send: $('nested-send'),
      newTab: $('nested-newtab'),
    },
    doc,
    daFetch,
    token,
    repoConfig,
    onDraft: (path, data) => {
      sharedDrafts.set(path, data);
      sendShared(path, data);
    },
    onPublished: (path, tiers) => {
      tiers.forEach((t) => reindex(t, path).catch((error) => {
        // eslint-disable-next-line no-console
        console.warn(`channel preview: ${t} reindex of ${path} failed, queries may lag`, error);
      }));
    },
    onToggle: (open) => $('live').classList.toggle('nested-open', open),
    onHistory: () => showHistory(),
  });
}

/** The record's live form, drafts going to the channel and every published tier reindexed. */
function startForm({
  doc, daFetch, token, repoConfig, nested,
}) {
  return startLiveForm({
    doc,
    daFetch,
    openRecord: (path) => nested.open(path),
    repoConfig,
    token,
    els: {
      form: $('live-form'), status: $('live-status'), send: $('live-send'), json: $('live-json'), jsonToggle: $('live-json-toggle'),
    },
    onDraft: () => {
      queueDraft();
      outline?.refresh();
    },
    // every tier just published is reindexed, not only the one on screen: published on Draft,
    // the Live view and live queries must have it too
    onPublished: (tiers) => {
      tiers.forEach((t) => reindex(t).catch((error) => {
        // eslint-disable-next-line no-console
        console.warn(`channel preview: ${t} reindex failed, queries may lag`, error);
      }));
      watch(); // picks up the new version now, not on the next tick
      tools?.refresh(); // the live form saved a version first, for Live
    },
    onHistory: () => showHistory(),
  });
}

const nameOf = (live, doc) => recordTitle(
  { metadata: { title: live.title }, data: live.draft() },
  doc.path.split('/').pop(),
);

/** The tool panel on the right: Info, with the record's Versions and References. */
function startToolPanel(sdk, daFetch, doc, live) {
  versions = startVersions({
    doc,
    daFetch,
    draft: () => live.draft(),
    saved: () => live.saved(),
    labelFor: (key) => live.schema.properties?.[key]?.title || key,
    createVersion: (label) => live.createVersion(label),
  });
  // who is signed in, for Versions' "Only me"
  let email = '';
  imsEmail(sdk.token).then((e) => { email = e; });
  const references = startReferences({ doc, draft: () => live.draft() });
  const info = startInfo({
    doc,
    daFetch,
    token: sdk.token,
    model: {
      name: live.schemaName,
      title: live.schema.title || live.schemaName,
      url: schemaEditorUrl(doc.org, doc.site, live.schemaName),
    },
    title: () => nameOf(live, doc),
    metadata: () => {
      const { schemaName = live.schemaName, title = '' } = live.metadata();
      return { schemaName, title };
    },
    governance: metadataTab({ daFetch, token: sdk.token }, doc, live),
    views: {
      versions: { title: 'Versions', render: (el) => versions.render(el, { email }) },
      references: { title: 'References', render: (el) => references.render(el) },
    },
  });
  tools = startTools({
    panel: $('tools'),
    header: $('header'),
    views: info,
  });
}

async function liveForm(sdk, doc, config) {
  $('live').hidden = false;
  const daFetch = daFetchFor(sdk);
  const repoConfig = await assetsRepository(sdk.token, doc, config);
  const nested = startRail({
    doc, daFetch, token: sdk.token, repoConfig,
  });
  try {
    const live = await startForm({
      doc, daFetch, token: sdk.token, repoConfig, nested,
    });
    draft = live.draft;
    // back to the folder, the record's title and the folder's other records
    switcher = startSwitcher({ el: $('record-switch'), doc, daFetch });
    switcher.setTitle(nameOf(live, doc));
    pageLink();
    undoRedo(() => nested.current() ?? live);
    $('live-toolbar').editHref = schemaEditorUrl(doc.org, doc.site, live.schemaName);
    // the Outline beside the form, the channel in the middle, the tool panel on the right
    document.querySelector('.studio').classList.add('record-view');
    outline = startOutline({
      el: $('fields-outline'),
      form: $('live-form'),
      engine: live.store.engine,
      errors: () => live.errorPointers?.() ?? [],
      names: recordNames(doc),
    });
    startToolPanel(sdk, daFetch, doc, live);
    return live.schemaName;
  } catch (error) {
    $('live-status').textContent = error.message;
    return '';
  }
}

/** Page mode from Studio's own address (?app=, or no record in the hash), before DA's context. */
const addressIsPageMode = () => new URLSearchParams(window.location.search).has('app')
  || window.location.hash.replace(/^#/, '').split('/').filter(Boolean).length < 3;

(async function init() {
  const connected = DA_SDK.then((sdk) => ({ sdk, daFetch: daFetchFor(sdk) }));
  const early = addressIsPageMode();
  if (early) {
    startPageMode({ connected, loadSiteConfig });
    document.body.classList.remove('loading');
  }
  const sdk = await DA_SDK;
  const { token } = sdk;
  const doc = resolveDoc(sdk.context, window.location.hash);
  ctx = { doc, token };
  wire();
  // Page mode: an app URL (?app=, or typed into Studio), not one record
  const pageMode = new URLSearchParams(window.location.search).has('app') || !doc.org || !doc.site || doc.path === '/';
  if (pageMode && !early) startPageMode({ connected, loadSiteConfig });
  // the mode is set: show Studio (hidden until now, so the other mode's controls never flash)
  document.body.classList.remove('loading');
  if (pageMode || early) return;
  let configError = '';
  const config = await loadSiteConfig(doc, token).catch((error) => {
    configError = error.message;
    return {};
  });
  const schema = await liveForm(sdk, doc, config);
  channels = channelsFor(config, schema, LOCAL);
  Object.assign($('header'), { channels: channels.map((c) => c.label), channel: 0 });
  if (!channels.length) {
    setStatus(configError || 'No channels configured: add a "channels" sheet to this site\'s Experience Workspace config (see the sc-studio README).', 'err');
    return;
  }
  setStatus(schema ? `Schema: ${schema} · watching for changes` : 'Schema not detected: showing all channels');
  render();
  watch();
  setInterval(watch, WATCH_MS);
}());
