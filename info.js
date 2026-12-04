/*
 * Record mode's Info panel, as the Content Fragment editor's right panel: Basic (status, title,
 * location, model, first and last versions, previewed and published, by whom) and Metadata
 * (the model's governance record, if it names one: MLR status, job code, reviewers). It docks
 * beside the channel preview, which narrows to make room and stays live.
 */
import versionApi from './version-api.js';

const DA_ADMIN = 'https://admin.da.live';
const AEM_ADMIN = 'https://admin.hlx.page';

const make = (tag, props = {}, ...children) => {
  const el = Object.assign(document.createElement(tag), props);
  el.append(...children.filter((c) => c !== null && c !== undefined && c !== false));
  return el;
};

/** "Nov 30, 2026, 12:24 PM", or '' for no date. */
export function when(value) {
  const t = typeof value === 'number' ? value : Date.parse(value ?? '');
  if (!Number.isFinite(t) || t <= 0) return '';
  return new Date(t).toLocaleString('en-US', {
    month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit',
  });
}

/** Published, Previewed or Draft, from AEM's status and when DA last saved the record. */
export function publishState(status, edited) {
  const time = (s) => Date.parse(s?.lastModified ?? '') || 0;
  const [previewed, published] = [time(status?.preview), time(status?.live)];
  if (published && published >= previewed && (!edited || published >= edited)) return { label: 'Published', tone: 'ok' };
  if (previewed && (!edited || previewed >= edited)) return { label: 'Previewed', tone: 'warn' };
  return { label: 'Draft', tone: 'muted' };
}

/** The first and last versions from a version list in DA's shape (newest first or not). */
export function versionSpan(list) {
  const items = (Array.isArray(list) ? list : []).filter((v) => Number.isFinite(v?.timestamp))
    .sort((a, b) => a.timestamp - b.timestamp);
  const who = (v) => v?.users?.map((u) => u.email).filter(Boolean).join(', ') ?? '';
  return items.length
    ? { first: { at: items[0].timestamp, by: who(items[0]) }, last: { at: items.at(-1).timestamp, by: who(items.at(-1)) }, count: items.length }
    : null;
}

/**
 * @param {object} o
 * @param {HTMLElement} o.toggle the button that shows the panel while it is closed
 * @param {HTMLElement} o.panel the panel: its views are tabs in its header, as in Experience
 *   Workspace's page editor (Browse, Outline, Versions), and it closes from that header
 * @param {{ org: string, site: string, path: string }} o.doc
 * @param {(url: string, opts?: object) => Promise<Response>} o.daFetch
 * @param {string} o.token for AEM's status (the content source token)
 * @param {{ name: string, title: string, url: string }} o.model
 * @param {() => string} o.title the record's title
 * @param {((container: HTMLElement) => Promise<void>) | null} o.governance renders the
 *   governance form into the Metadata tab, or null when the model has none
 * @param {Object<string, { title: string, render: (container: HTMLElement) => Promise<void> }>} o.views
 *   the panel's other views (versions, references), drawn each time they open
 * @returns {{ refresh: () => void }}
 */
export default function startInfo({
  toggle, panel, doc, daFetch, token, model, title, governance, views: extra = {},
}) {
  const { org, site, path } = doc;
  const tabs = make('div', { className: 'info-tabs', role: 'tablist' });
  const basic = make('div', { className: 'info-body', role: 'tabpanel' });
  const meta = make('div', { className: 'info-body', role: 'tabpanel', hidden: true });
  const tab = (label, body) => {
    const b = make('button', { type: 'button', role: 'tab', textContent: label });
    b.addEventListener('click', () => select(b, body));
    return b;
  };
  const basicTab = tab('Basic', basic);
  const metaTab = tab('Metadata', meta);
  tabs.append(basicTab, metaTab);
  const close = make('button', {
    type: 'button', className: 'icon info-close', ariaLabel: 'Close panel', title: 'Close panel', innerHTML: '<i class="i i-splitright" aria-hidden="true"></i>',
  });
  const views = {
    info: { title: 'Info', el: make('div', { className: 'info-view' }, tabs, basic, meta) },
    ...Object.fromEntries(Object.entries(extra).map(([name, v]) => [name, { ...v, el: make('div', { className: 'info-body info-view' }) }])),
  };
  const viewTabs = Object.entries(views).map(([name, v]) => {
    const b = make('button', { type: 'button', role: 'tab', className: 'panel-tab', textContent: v.title });
    b.dataset.view = name;
    b.addEventListener('click', () => open(name)); // eslint-disable-line no-use-before-define
    return b;
  });
  const tabBar = make('div', { className: 'panel-tabs', role: 'tablist', ariaLabel: 'Record details' }, ...viewTabs);
  panel.replaceChildren(make('div', { className: 'info-head' }, tabBar, close), ...Object.values(views).map((v) => v.el));

  let metaStarted = false;
  function select(button, body) {
    [basicTab, metaTab].forEach((b) => b.setAttribute('aria-selected', String(b === button)));
    [basic, meta].forEach((b) => { b.hidden = b !== body; });
    if (body === meta && !metaStarted) {
      metaStarted = true;
      if (governance) {
        governance(meta).catch((error) => meta.append(make('p', { className: 'info-note', textContent: error.message })));
      } else {
        meta.append(make('p', { className: 'info-note', textContent: `The ${model.title} model has no metadata model yet. A developer adds one for the whole site with SC Studio's scripts/add-metadata.mjs (see the README: Metadata); each record then gets a form here, kept beside it and never delivered.` }));
      }
    }
  }
  select(basicTab, basic);

  // one view at a time. The panel closes from its header; while it is closed, the preview's
  // toolbar shows the button that opens it again, on the view it last showed
  let current = null;
  let last = 'info';
  const draw = () => (current === 'info' ? refresh() : views[current]?.render(views[current].el));
  function open(name) {
    current = name && views[name] ? name : null;
    if (current) last = current;
    panel.hidden = !current;
    toggle.hidden = Boolean(current);
    panel.parentElement.classList.toggle('info-open', Boolean(current)); // the preview narrows beside it
    viewTabs.forEach((b) => b.setAttribute('aria-selected', String(b.dataset.view === current)));
    if (!current) return;
    Object.entries(views).forEach(([n, v]) => { v.el.hidden = n !== current; });
    draw();
  }
  close.addEventListener('click', () => { open(null); toggle.focus(); });
  toggle.addEventListener('click', () => { open(last); viewTabs.find((b) => b.dataset.view === last)?.focus(); });
  toggle.hidden = false;

  const row = (label, ...value) => make('div', { className: 'info-row' }, make('dt', { textContent: label }), make('dd', {}, ...value));
  const byline = (at, by) => (at ? `${when(at)}${by ? ` by ${by}` : ''}` : '—');

  async function refresh() {
    const location = `/${org}/${site}${path}`;
    const copy = make('button', { type: 'button', className: 'icon info-copy', title: 'Copy the path', ariaLabel: 'Copy the path', textContent: '⧉' });
    copy.addEventListener('click', () => navigator.clipboard?.writeText(location));
    const modelLink = make('a', { href: model.url, target: '_blank', rel: 'noopener', title: 'Open in SC Model Editor', textContent: '↗' });
    basic.replaceChildren(make('p', { className: 'info-note', textContent: 'Loading…' }));
    const folder = path.slice(0, path.lastIndexOf('/'));
    const [status, versions, listing] = await Promise.all([
      daFetch(`${AEM_ADMIN}/status/${org}/${site}/main${path}`, { headers: { 'x-content-source-authorization': `Bearer ${token}` } })
        .then((r) => (r.ok ? r.json() : null)).catch(() => null),
      versionApi({ org, site, path, daFetch }).list().catch(() => null),
      daFetch(`${DA_ADMIN}/list/${org}/${site}${folder}`, { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).catch(() => null),
    ]);
    const name = path.slice(folder.length + 1);
    const edited = (Array.isArray(listing) ? listing : []).find((i) => i.name === name && i.ext === 'html')?.lastModified ?? 0;
    const state = publishState(status, edited);
    const span = versionSpan(versions);
    basic.replaceChildren(make('dl', { className: 'info-list' },
      row('Status', make('span', { className: `info-status ${state.tone}`, textContent: state.label })),
      row('Title', title() || '—'),
      row('Location', make('span', { className: 'info-path', textContent: location }), copy),
      row('Model', `${model.title} `, make('code', { textContent: model.name }), ' ', modelLink),
      row('First version', byline(span?.first.at, span?.first.by)),
      row('Last modified', byline(edited, '')),
      row('Versions', span ? String(span.count) : '—'),
      row('Previewed', byline(status?.preview?.lastModified, status?.preview?.lastModifiedBy)),
      row('Published', byline(status?.live?.lastModified, status?.live?.lastModifiedBy)),
    ));
  }

  return { refresh: () => { if (current) draw(); } };
}
