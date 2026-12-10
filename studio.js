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
 * The stock form is embedded by default. The opt-in "live" form (?form=live, or
 * sc-studio.form = live in the site config) is drawn here on DA's structured content
 * SDK: it autosaves, has Preview and Publish, and sends the draft to the channel as
 * you type (see "Live drafts" below).
 * Either way, Studio watches the record and refreshes the channel (and reindexes the
 * path) when a preview or publish lands.
 */
// eslint-disable-next-line import/no-unresolved
import DA_SDK from 'https://da.live/nx/utils/sdk.js';
// eslint-disable-next-line import/no-unresolved
import { createEngine as sdkEngine, convertHtmlToJson, convertJsonToHtml } from 'https://da.live/nx/deps/da-sc-sdk/dist/index.js';
import { renderForm } from './form.js';
import {
  dataSchemaOf, metadataFieldsOf, metadataValues, splitMetadata,
} from './metadata-schema.js';
import { ewOrigin, startLiveForm, studioPageUrl } from './live.js';
import { imageCards, repositoryConfig } from './assets.js';
import startPageMode from './page.js';
import { servedUrl } from './panels.js';
import { sectionsField, startCompose } from './compose.js';
import startResize from './resize.js';
import startNested from './nested.js';
import startSwitcher, { recordTitle } from './switcher.js';
import startOutline from './outline.js';
import startInfo from './info.js';
import startVersions from './versions.js';
import startReferences from './references.js';
import { fromPolymorphic } from './polymorphic.js';

const FORM_APP = 'https://da.live/app/aemsites/sc-editor/form#';
const DA_ADMIN = 'https://admin.da.live';
const DA_SC = 'https://da-sc.adobeaem.workers.dev';
const SC_API = 'https://sc-api.adobeaem.workers.dev';
const DEVICES = {
  phone: { w: 390, h: 844 },
  tablet: { w: 820, h: 1180 },
  desktop: { w: 1280, h: 800 },
  kiosk: { w: 1080, h: 1920 },
  car: { w: 1280, h: 480 },
};
// Studio served by `aem up` (?ref=local): http://localhost channels are allowed too.
const LOCAL = window.location.hostname === 'localhost';

const $ = (id) => document.getElementById(id);

// Send, as in Experience Workspace's page editor: choosing Preview or Preview & Publish closes the
// popover; the editor's status line then reports the progress
document.addEventListener('click', (e) => {
  const option = e.target.closest('.send-option');
  if (option) option.closest('[popover]')?.hidePopover();
});
let ctx;
let channels = [];
let tier = 'preview';

/**
 * The record: Studio's own hash when it names one (the record switcher reloads Studio on a new
 * hash; DA's shell ignores hash changes), else DA's context, else whatever the hash has.
 */
function resolveDoc(context) {
  const fromHash = window.location.hash.replace(/^#/, '');
  const own = fromHash.split('/').filter(Boolean).length >= 3 ? fromHash : '';
  const full = own || (context?.path && context.path.split('/').length > 3
    ? context.path : fromHash || context?.path || '');
  const [, org, site, ...rest] = full.replace(/\.html$/, '').split('/');
  return {
    org: org || context?.org, site: site || context?.repo, path: `/${rest.join('/')}`,
  };
}

function fill(template, doc, t) {
  const slug = doc.path.split('/').pop();
  return servedUrl(template
    .replaceAll('{tier}', t)
    .replaceAll('{tld}', t === 'live' ? 'live' : 'page')
    .replaceAll('{path}', doc.path)
    .replaceAll('{slug}', slug)
    .replaceAll('{org}', doc.org)
    .replaceAll('{site}', doc.site));
}

async function daJson(url, token, opts = {}) {
  const resp = await fetch(url, { ...opts, headers: { Authorization: `Bearer ${token}`, ...opts.headers } });
  if (!resp.ok) throw Object.assign(new Error(`${resp.status} ${url}`), { status: resp.status });
  return resp;
}

/** Schema name from the record's da-form block (x-schema-name row). */
async function detectSchema(doc, token) {
  try {
    const resp = await daJson(`${DA_ADMIN}/source/${doc.org}/${doc.site}${doc.path}.html`, token);
    const html = await resp.text();
    const dom = new DOMParser().parseFromString(html, 'text/html');
    const row = [...dom.querySelectorAll('.da-form > div')]
      .find((r) => r.firstElementChild?.textContent.trim() === 'x-schema-name');
    return row?.lastElementChild?.textContent.trim() || '';
  } catch {
    return '';
  }
}

/** The site's DA config (sheets "channels"/"previews" and "data"), or {} when it has none. */
async function loadSiteConfig(doc, token) {
  try {
    const resp = await daJson(`${DA_ADMIN}/config/${doc.org}/${doc.site}`, token);
    return (await resp.json()) ?? {};
  } catch {
    return {};
  }
}

/** https, or http://localhost while Studio itself runs locally. */
function allowedUrl(url) {
  return /^https:\/\//.test(url || '') || (LOCAL && /^http:\/\/localhost[:/]/.test(url || ''));
}

/** Channel rows: the "channels" sheet (as Frescopa Studio names it), else "previews". */
function channelsFor(config, schema) {
  const rows = (config?.channels ?? config?.previews)?.data ?? [];
  const all = rows
    .map((r) => ({ ...r, device: (r.device || 'phone').trim().toLowerCase() }))
    .filter((r) => r.label && allowedUrl(r.url) && DEVICES[r.device])
    // while developing, local apps first: they have your code changes
    .sort((a, b) => Number(/^http:/.test(b.url)) - Number(/^http:/.test(a.url)));
  const mine = all.filter((r) => !r.schema || !schema || r.schema === schema);
  return mine.length ? mine : all;
}

function setStatus(text, kind = '') {
  const el = $('status');
  el.textContent = text;
  el.className = `status ${kind}`;
}

function fitDevice() {
  const ch = channels[$('channel').selectedIndex];
  if (!ch) return;
  const { device } = ch; // each channel row names its device
  const wrap = $('device-wrap').getBoundingClientRect();
  const el = $('device');
  // composing a page: a desktop channel fills the canvas, edge to edge, as page builders do;
  // narrower than a desktop, it's drawn at desktop width and scaled down to fit
  if (compose && device === 'desktop') {
    const scale = Math.min(wrap.width / DEVICES.desktop.w, 1);
    el.style.width = `${Math.max(wrap.width, DEVICES.desktop.w)}px`;
    el.style.height = `${wrap.height / scale}px`;
    el.style.transform = `scale(${scale})`;
    el.dataset.device = 'canvas';
    return;
  }
  const { w, h } = DEVICES[device];
  const scale = Math.min((wrap.width - 32) / w, (wrap.height - 32) / h, 1);
  el.style.width = `${w}px`;
  el.style.height = `${h}px`;
  el.style.transform = `scale(${scale})`;
  el.dataset.device = device;
}

function render() {
  const ch = channels[$('channel').selectedIndex];
  if (!ch) return;
  const src = fill(ch.url, ctx.doc, tier);
  $('open').href = src;
  // Cache-bust so a refresh after Send never shows a stale page.
  const url = new URL(src);
  url.searchParams.set('studio', Date.now().toString(36));
  $('preview-frame').src = url.href;
  fitDevice();
  pageLink();
}

/** Open in visual editor: the app page this record was opened from, else the channel on screen. */
function pageLink() {
  if (!switcher || !ctx) return;
  const from = new URLSearchParams(window.location.search).get('from') ?? '';
  const ch = channels[$('channel').selectedIndex];
  const app = /^https?:\/\//.test(from) ? from : (ch ? fill(ch.url, ctx.doc, 'preview') : '');
  switcher.setPageLink(app ? studioPageUrl(app, ctx.doc.path) : '');
}

/* ---- Live drafts: the channel shows unsaved changes as you type ----
 * Same messages as Frescopa Studio, so an app built for either Studio works in both:
 *   app -> Studio  { type: 'structured-content-ready' }
 *   Studio -> app  { type: 'structured-content', org, site, path, data }
 * Sent only with the live form and on the Preview tier, and only to the channel's own
 * origin. An app that doesn't listen still updates after Preview. */
let draft = null; // () => the live form's current data, once it has started
let liveHandle = null; // the live form, for list changes made on the page
let compose = null; // the compose layout, for a record that is a page built from sections
let draftTimer;
let switcher = null; // record mode's header (switcher.js), with the live form
let outline = null; // record mode's Fields rail (outline.js), not for a page built from sections
let info = null; // record mode's Info panel (info.js)
let versions = null; // its Versions view (versions.js): Preview & Publish saves a version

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
  $('channel').addEventListener('change', render);
  $('reload').addEventListener('click', render);
  document.querySelectorAll('[data-tier]').forEach((b) => b.addEventListener('click', () => {
    tier = b.dataset.tier;
    document.querySelectorAll('[data-tier]').forEach((x) => x.classList.toggle('on', x === b));
    render();
  }));
  window.addEventListener('message', (e) => {
    const frame = $('preview-frame');
    if (e.source !== frame.contentWindow) return;
    if (e.data?.type === 'structured-content-ready') {
      sendDraft();
      sharedDrafts.forEach((data, path) => sendShared(path, data));
      compose?.resend(); // a reloaded page outlines the selection again
    }
    // page sections rearranged or selected on the page: only from the channel's own origin,
    // for this record, on a top-level list
    const fromPage = liveHandle && frame.src && e.origin === new URL(frame.src).origin
      && e.data?.path === ctx.doc.path && /^\/data\/[A-Za-z][A-Za-z0-9-]*$/.test(e.data.pointer ?? '');
    if (fromPage && e.data.type === 'structured-content-action') {
      liveHandle.listAction(e.data);
      compose?.afterAction(e.data);
    }
    if (fromPage && e.data.type === 'structured-content-select' && e.data.pointer === compose?.pointer) {
      compose.select(e.data.index, { fromPage: true });
    }
  });
  new ResizeObserver(fitDevice).observe($('device-wrap'));
}

/* ---- Which structured content form to use ----
 * Pick with ?form=<key>, or per site with the key "sc-studio.form" in the site
 * config's "data" sheet:
 *   headless  stock sc-editor form, hosted here with no second DA header (default)
 *   live      drawn here on DA's SDK: autosave, Preview/Publish, live drafts
 *   shell     the same form as a full da.live page
 *   dalive    the da-live form at da.live/form (gets the asset picker when
 *             adobe/da-live#1520 ships)
 *   assets    da-live's scassets preview branch, to try the asset picker now
 * Only these fixed Adobe URLs can be embedded. */
const FORM_DIRECT = 'https://main--sc-editor--aemsites.aem.live/form.html#';
const FORM_ORIGIN = new URL(FORM_DIRECT).origin;
const FORM_SOURCES = {
  live: { live: true },
  headless: { hosted: true, url: FORM_DIRECT },
  shell: { hosted: false, url: FORM_APP },
  dalive: { hosted: false, url: 'https://da.live/form#' },
  assets: { hosted: false, url: 'https://scassets--da-live--adobe.aem.page/form#' },
};
const DEFAULT_FORM = 'headless';

/** The form the URL or the site config asks for, or null when neither does. */
function formSourceKey(config) {
  const fromUrl = new URLSearchParams(window.location.search).get('form');
  const fromConfig = (config?.data?.data ?? []).find((r) => r.key === 'sc-studio.form')?.value?.trim();
  return [fromUrl, fromConfig].find((k) => k && Object.hasOwn(FORM_SOURCES, k)) ?? null;
}

/**
 * A page built from sections is composed on the page, which only the live form can do: with no
 * form chosen, such a record opens in the live form, every other record in the default.
 */
async function composes(doc, token) {
  try {
    const name = await detectSchema(doc, token);
    if (!/^[a-z0-9][a-z0-9-]*$/.test(name)) return false;
    const resp = await daJson(`${DA_ADMIN}/source/${doc.org}/${doc.site}/.da/forms/schemas/${name}.html`, token);
    const code = new DOMParser().parseFromString(await resp.text(), 'text/html').querySelector('code');
    return Boolean(code && sectionsField(fromPolymorphic(dataSchemaOf(JSON.parse(code.textContent)))));
  } catch {
    return false; // can't tell: the default form
  }
}

/* ---- Host the headless form ourselves (no second DA shell / header) ----
 * DA apps receive { ready, token, context } plus a MessagePort from their host.
 * We play that host for the embedded form, relaying our own SDK payload with
 * the document path. Child messages (title, hash) are ignored. The child
 * ignores repeat inits, so we retry a few times to beat its listener setup.
 * Full-page forms (shell, dalive, assets) sign in on their own. */

function hostForm(frame, payload) {
  const init = () => {
    const { port1, port2 } = new MessageChannel();
    port1.start();
    frame.contentWindow?.postMessage({ ...payload, ready: true }, FORM_ORIGIN, [port2]);
  };
  frame.addEventListener('load', () => [0, 300, 1000, 2500].forEach((ms) => setTimeout(init, ms)));
  // Forward IMS token refreshes from DA to the form.
  window.addEventListener('message', (e) => {
    if (e.source === window.parent && e.data?.token) {
      frame.contentWindow?.postMessage({ token: e.data.token }, FORM_ORIGIN);
    }
  });
}

function embedForm(sdk, form, fullPath) {
  const frame = $('form-frame');
  frame.hidden = false;
  if (form.hosted) {
    const { actions, ...payload } = sdk;
    hostForm(frame, { ...payload, context: { ...sdk.context, path: fullPath } });
  }
  frame.src = `${form.url}${fullPath}`;
}

/** The record's model in SC Model Editor (tools/apps/model-editor, served with Studio). */
// Studio served by `aem up` opens the local SC Model Editor too (?ref=local)
const modelEditorUrl = (org, site, name) => `${ewOrigin()}/app/aemxsc/sc-studio/tools/apps/model-editor/model-editor${LOCAL ? '?ref=local' : ''}#/${org}/${site}/${encodeURIComponent(name)}`;

const daFetchFor = (sdk) => sdk.actions?.daFetch
  ?? ((url, opts = {}) => fetch(url, { ...opts, headers: { Authorization: `Bearer ${sdk.token}`, ...opts.headers } }));

/** Creates an empty record of a schema if there's none at the path yet. */
async function ensureRecord(daFetch, doc, schemaName) {
  const url = `${DA_ADMIN}/source/${doc.org}/${doc.site}${doc.path}.html`;
  const found = await daFetch(url, { cache: 'no-store' });
  if (found.ok) return;
  if (found.status !== 404) throw new Error(`Couldn't read ${doc.path} (${found.status}).`);
  const { html, error } = convertJsonToHtml({ json: { metadata: { schemaName }, data: {} } });
  if (error) throw new Error(error);
  const body = new FormData();
  body.append('data', new Blob([html], { type: 'text/html' }));
  const resp = await daFetch(url, { method: 'POST', body });
  if (!resp.ok) throw new Error(`Couldn't create ${doc.path} (${resp.status}).`);
}

/**
 * Governance metadata (schema "x-governance"): a record of the governance schema at
 * /.governance/<path>, edited in its own tab, saved to source and never published.
 */
/**
 * The Info panel's Metadata tab: the model's governance record (x-governance), saved to DA
 * source only, never previewed, published or delivered. Null when the model names none.
 */
function governanceForm(sdk, doc, schema, decorate) {
  const schemaName = schema?.['x-governance'];
  if (typeof schemaName !== 'string' || !/^[a-z0-9][a-z0-9-]*$/.test(schemaName)) return null;
  return async (container) => {
    container.append($('governance'));
    $('governance').hidden = false;
    const govDoc = { ...doc, path: `/.governance${doc.path}` };
    const daFetch = daFetchFor(sdk);
    const status = $('governance-status');
    status.textContent = 'Loading…';
    await ensureRecord(daFetch, govDoc, schemaName);
    await startLiveForm({
      doc: govDoc,
      daFetch,
      token: sdk.token,
      sourceOnly: true,
      els: {
        form: $('governance-form'), status, preview: document.createElement('button'), publish: document.createElement('button'),
      },
      onDraft: () => {},
      onPublished: () => {},
      decorate,
    });
  };
}

/**
 * The Info panel's Metadata tab: the record's shared metadata (schema name, title), then the
 * model's own metadata fields (x-metadata, see metadata-schema.js), then its governance form
 * (x-governance) if it names one. Delivered fields are saved in the record's own metadata,
 * through the record's form; internal ones beside it, at /.metadata/<path>, never published.
 */
function metadataTab(sdk, doc, live, decorate) {
  const own = metadataFieldsOf(live.schema);
  const governance = governanceForm(sdk, doc, live.schema, decorate);
  return async (container) => {
    const { schemaName = live.schemaName, title = '' } = live.metadata();
    // as the Basic tab draws its rows (info.js)
    const row = (label, value) => {
      const div = Object.assign(document.createElement('div'), { className: 'info-row' });
      div.append(
        Object.assign(document.createElement('dt'), { textContent: label }),
        Object.assign(document.createElement('dd'), { textContent: value || '—' }),
      );
      return div;
    };
    const shared = Object.assign(document.createElement('dl'), { className: 'info-list' });
    shared.append(row('Schema name', schemaName), row('Title', title));
    container.append(shared);
    if (own) await ownMetadataForm(sdk, doc, live, own, container, decorate);
    if (governance) await governance(container);
    if (!own && !governance) {
      container.append(Object.assign(document.createElement('p'), {
        className: 'info-note',
        textContent: `The ${live.schema.title || live.schemaName} model has no metadata fields yet. Add them in SC Model Editor: a component of the model, picked as its Metadata fields; each field is delivered with the record or kept internal.`,
      }));
    }
  };
}

const INTERNAL_SAVE_MS = 600;

/** The model's own metadata fields as a form; each change is saved where its field is kept. */
async function ownMetadataForm(sdk, doc, live, own, container, decorate) {
  const daFetch = daFetchFor(sdk);
  const internalUrl = `${DA_ADMIN}/source/${doc.org}/${doc.site}/.metadata${doc.path}.html`;
  let internalData = {};
  if (own.fields.some((f) => f.internal)) {
    const resp = await daFetch(internalUrl, { cache: 'no-store' });
    if (resp.ok) internalData = convertHtmlToJson({ html: await resp.text() }).json?.data ?? {};
    else if (resp.status !== 404) throw new Error(`Couldn't read the internal metadata (${resp.status}).`);
  }
  const heading = Object.assign(document.createElement('h3'), { className: 'info-subhead', textContent: own.schema.title });
  const form = Object.assign(document.createElement('form'), { className: 'live-form', noValidate: true });
  const status = Object.assign(document.createElement('p'), { className: 'status', role: 'status' });
  container.append(heading, form, status);

  let timer = null;
  const saveInternal = (data) => {
    clearTimeout(timer);
    timer = setTimeout(async () => {
      const { html, error } = convertJsonToHtml({ json: { metadata: { schemaName: live.schemaName }, data } });
      if (error) { status.textContent = error; return; }
      const body = new FormData();
      body.append('data', new Blob([html], { type: 'text/html' }));
      const resp = await daFetch(internalUrl, { method: 'POST', body }).catch(() => null);
      status.textContent = resp?.ok ? 'Internal metadata saved: never published' : `Couldn't save the internal metadata (${resp?.status ?? 'offline'}). Edit a field to try again.`;
    }, INTERNAL_SAVE_MS);
  };

  const engine = sdkEngine({
    schema: own.schema,
    document: { metadata: { schemaName: live.schemaName }, data: metadataValues(own.fields, live.metadata(), internalData) },
    onChange: () => {
      const { delivered, internal } = splitMetadata(own.fields, engine.getState().document.data);
      const now = live.metadata();
      const lost = Object.entries(delivered)
        .filter(([key, value]) => now[key] !== value && !live.setMetadata(key, value))
        .map(([key]) => key);
      if (lost.length) status.textContent = `This version of the form can't save ${lost.join(', ')} in the record's metadata yet.`;
      else if (Object.keys(delivered).length) status.textContent = 'Saved with the record';
      if (JSON.stringify(internal) !== JSON.stringify(internalData)) {
        internalData = internal;
        saveInternal(internal);
      }
    },
  });
  renderForm(form, engine, { decorate });
}

/* ---- Undo and redo in record mode: page mode's header buttons and keys, on the live form ---- */
let showHistory = () => {};
function undoRedo(active) {
  showHistory = () => {
    $('undo').disabled = !active()?.canUndo();
    $('redo').disabled = !active()?.canRedo();
  };
  ['undo', 'redo'].forEach((id) => {
    $(id).classList.remove('pm'); // shown in record mode too
    $(id).addEventListener('click', () => active()?.[id]());
  });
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

async function liveForm(sdk, doc, config) {
  $('live').hidden = false;
  const daFetch = daFetchFor(sdk);
  // image cards for image and asset fields, as page mode has them
  const repoConfig = repositoryConfig(config, await loadSiteConfig({ org: doc.org, site: '' }, sdk.token));
  const decorate = (form, setField) => imageCards(form, {
    setField, repoConfig, token: sdk.token, status: (text) => { $('live-status').textContent = text; }, doc, daFetch,
  });
  // a reference's Open: the referenced record in this rail, over the page's form
  const nested = startNested({
    els: {
      pane: $('nested'),
      crumbs: $('crumbs'),
      form: $('nested-form'),
      status: $('nested-status'),
      preview: $('nested-preview'),
      publish: $('nested-publish'),
      newTab: $('nested-newtab'),
    },
    doc,
    daFetch,
    token: sdk.token,
    decorate,
    pageLabel: () => (compose ? $('rail-title').textContent : 'Page'),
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
  try {
    const live = await startLiveForm({
      doc,
      daFetch,
      openRecord: (path) => nested.open(path),
      // the compose layout shows only the selected item's fields, after every draw
      decorate: (form, setField) => {
        decorate(form, setField);
        if (form === $('live-form')) compose?.filter();
        if (form === $('live-form')) outline?.refresh();
      },
      token: sdk.token,
      els: {
        form: $('live-form'), status: $('live-status'), preview: $('live-preview'), publish: $('live-publish'), json: $('live-json'), jsonToggle: $('live-json-toggle'),
      },
      onDraft: () => {
        queueDraft();
        compose?.refresh();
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
        info?.refresh(); // the live form saved a version first, for Live
      },
      onHistory: () => showHistory(),
    });
    draft = live.draft;
    liveHandle = live;
    // back to the folder, the record's title and the folder's other records
    switcher = startSwitcher({ el: $('record-switch'), doc, daFetch });
    switcher.setTitle(recordTitle({ metadata: { title: live.title }, data: live.draft() }, doc.path.split('/').pop()));
    pageLink();
    undoRedo(() => nested.current() ?? live);
    if (sectionsField(live.schema)) {
      document.querySelector('.studio').classList.add('compose');
      $('layers').hidden = false;
      $('divider-layers').hidden = false;
      $('divider-rail').hidden = false;
      startResize(document.querySelector('.studio'), { layers: $('divider-layers'), rail: $('divider-rail') });
      $('rail-head').hidden = false;
      compose = startCompose({
        layers: $('layers'),
        form: $('live-form'),
        title: $('rail-title'),
        remove: $('rail-delete'),
        record: $('rail-record'),
        live,
        onSelect: () => nested.closeAll(), // another selection: back to the page's form
        // a block dragged from the palette: the page shows where it can drop
        dragPage: (variant) => {
          const frame = $('preview-frame');
          if (!frame.src) return;
          frame.contentWindow?.postMessage({
            type: 'structured-content-drag', path: doc.path, pointer: sectionsField(live.schema).pointer, variant,
          }, new URL(frame.src).origin);
        },
        focusPage: ({ pointer, index }) => {
          const frame = $('preview-frame');
          if (!frame.src) return;
          frame.contentWindow?.postMessage({
            type: 'structured-content-focus', path: doc.path, pointer, index,
          }, new URL(frame.src).origin);
        },
      });
      compose.select(null);
    }
    Object.assign($('edit-schema'), { href: modelEditorUrl(doc.org, doc.site, live.schemaName), hidden: false });
    // as the Content Fragment editor: the fields on the left (a page built from sections has
    // Layers there), the Info panel over the preview's right edge
    if (!compose) {
      document.querySelector('.studio').classList.add('record-view');
      outline = startOutline({ el: $('fields-outline'), form: $('live-form'), schema: live.schema, errors: () => live.errorPointers?.() ?? [] });
    }
    const fieldTitle = (key) => live.schema.properties?.[key]?.title || key;
    versions = startVersions({
      doc, daFetch, draft: () => live.draft(), saved: () => live.saved(), labelFor: fieldTitle,
      createVersion: (label) => live.createVersion(label),
    });
    const references = startReferences({ doc, scApi: SC_API, draft: () => live.draft() });
    info = startInfo({
      toggle: $('info-toggle'),
      panel: $('info-panel'),
      doc,
      daFetch,
      token: sdk.token,
      model: { name: live.schemaName, title: live.schema.title || live.schemaName, url: modelEditorUrl(doc.org, doc.site, live.schemaName) },
      title: () => recordTitle({ metadata: { title: live.title }, data: live.draft() }, doc.path.split('/').pop()),
      governance: metadataTab(sdk, doc, live, decorate),
      views: {
        versions: { title: 'Versions', render: (el) => versions.render(el) },
        references: { title: 'References', render: (el) => references.render(el) },
      },
    });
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
  const doc = resolveDoc(sdk.context);
  ctx = { doc, token };
  wire();
  // Page mode: an app URL (?app=, or typed into Studio), not one record
  const pageMode = new URLSearchParams(window.location.search).has('app') || !doc.org || !doc.site || doc.path === '/';
  if (pageMode && !early) startPageMode({ connected, loadSiteConfig });
  // the mode is set: show Studio (hidden until now, so the other mode's controls never flash)
  document.body.classList.remove('loading');
  if (pageMode || early) return;
  const config = await loadSiteConfig(doc, token);
  const form = FORM_SOURCES[formSourceKey(config) ?? (await composes(doc, token) ? 'live' : DEFAULT_FORM)];
  const schema = form.live
    ? await liveForm(sdk, doc, config)
    : (embedForm(sdk, form, `/${doc.org}/${doc.site}${doc.path}`), await detectSchema(doc, token));
  channels = channelsFor(config, schema);
  $('channel').replaceChildren(...channels.map((c) => new Option(c.label)));
  if (!channels.length) {
    setStatus('No channels configured: add a "channels" sheet to this site\'s Experience Workspace config (see the sc-studio README).', 'err');
    return;
  }
  setStatus(schema ? `Schema: ${schema} · watching for changes` : 'Schema not detected: showing all channels');
  render();
  watch();
  setInterval(watch, WATCH_MS);
}());
