/*
 * Record mode's header: back to the record's folder in DA, the record's title, and a menu of
 * the other records in that folder. A dropdown rather than a tree, as Contentstack's Visual
 * Builder switches pages: DA's browse is the tree. Each item is a link that loads da.live itself
 * (target _top), so the address bar names the record and can be shared; DA's shell doesn't take
 * a hash change from an app.
 */
import { convertHtmlToJson } from 'https://da.live/nx/deps/da-sc-sdk/dist/index.js';
import { studioRecordUrl } from './live.js';

const DA_ADMIN = 'https://admin.da.live';
const MAX_TITLES = 50; // titles are read per record when the menu first opens

const make = (tag, props = {}) => Object.assign(document.createElement(tag), props);

/** A record's name to show: its title, name or headline field, else its file name. */
export function recordTitle(json, fallback) {
  const { metadata = {}, data = {} } = json ?? {};
  return [metadata.title, data.title, data.name, data.headline]
    .find((v) => typeof v === 'string' && v.trim())?.trim() || fallback;
}

/** The other records in a folder listing: HTML documents only, by name. */
export function siblings(listing, folder) {
  return (Array.isArray(listing) ? listing : [])
    .filter((item) => item?.ext === 'html' && typeof item.name === 'string')
    .map((item) => ({ name: item.name, path: `${folder}/${item.name}` }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * @param {object} o
 * @param {HTMLElement} o.el the header's container
 * @param {{ org: string, site: string, path: string }} o.doc the record open now
 * @param {(url: string, opts?: object) => Promise<Response>} o.daFetch
 * @returns {{ setTitle: (title: string) => void }}
 */
export default function startSwitcher({ el, doc, daFetch }) {
  const { org, site, path } = doc;
  const folder = path.slice(0, path.lastIndexOf('/'));
  const slug = path.slice(folder.length + 1);
  const back = make('a', {
    className: 'switch-back',
    href: `https://da.live/#/${org}/${site}${folder}`,
    target: '_top',
    title: `Back to ${folder || '/'} in DA`,
    textContent: folder.split('/').pop() || site,
  });
  const title = make('h1', { className: 'switch-title', textContent: slug, title: path });
  const toggle = make('button', {
    type: 'button',
    className: 'icon switch-toggle',
    title: 'Other records in this folder',
    ariaLabel: 'Other records in this folder',
    innerHTML: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m7 10 5 5 5-5"/></svg>',
  });
  const menu = make('div', { className: 'menu switch-menu', id: 'record-switch-menu', popover: 'auto' });
  toggle.setAttribute('popovertarget', menu.id);
  el.replaceChildren(back, make('span', { className: 'switch-sep', textContent: '›', ariaHidden: 'true' }), title, toggle, menu);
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
  };
}
