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
 *
 * <sc-record-switch>: `back` ({ href, label, title }), `heading` and `headingTitle`, `pageHref`
 * (Open in visual editor; empty hides it), `items` ([{ path, href, name, current }], or null
 * until the menu first opens), `note` (the menu's message). Fires `menu-open` the first time the
 * menu opens, and calls `onPick(item, event)` on a click.
 */
import { LitElement, html, nothing } from 'da-lit';
import { loadStyle } from '../shared/styles.js';
import icon from '../shared/icons.js';
import { convertHtmlToJson } from '../../tools/deps/da-sc-sdk/dist/index.js';
import { ewOrigin, studioRecordUrl } from '../../adapters/shell.js';
import { readListing } from '../../adapters/site-files.js';
import { recordTitle, siblings } from '../../core/model/record-helpers.js';

const style = await loadStyle(import.meta.url);
const DA_ADMIN = 'https://admin.da.live';
const MAX_TITLES = 50; // titles are read per record when the menu first opens

export { recordTitle };

class ScRecordSwitch extends LitElement {
  static properties = {
    back: { attribute: false },
    heading: { type: String },
    headingTitle: { type: String },
    pageHref: { type: String },
    items: { attribute: false },
    note: { type: String },
    onPick: { attribute: false },
  };

  connectedCallback() {
    super.connectedCallback();
    this.shadowRoot.adoptedStyleSheets = [style];
  }

  onToggle(e) {
    if (e.newState === 'open') this.dispatchEvent(new CustomEvent('menu-open'));
  }

  renderMenu() {
    if (!this.items?.length) return html`<p class="switch-note">${this.note ?? ''}</p>`;
    return this.items.map((item) => html`<a href=${item.href} target="_top" title=${item.path}
      class=${item.current ? 'on' : ''} aria-current=${item.current ? 'page' : nothing}
      @click=${(e) => this.onPick?.(item, e)}>${item.name}</a>`);
  }

  render() {
    const back = this.back ?? {};
    return html`
      <a class="switch-back" href=${back.href ?? nothing} target="_top" title=${back.title ?? nothing}>${back.label}</a>
      <span class="switch-sep" aria-hidden="true">›</span>
      <h1 class="switch-title" title=${this.headingTitle ?? nothing}>${this.heading}</h1>
      <button type="button" class="switch-toggle" popovertarget="menu"
        title="Other records in this folder" aria-label="Other records in this folder">${icon('chevrondown')}</button>
      <div class="switch-menu" id="menu" popover="auto" @toggle=${this.onToggle}>${this.renderMenu()}</div>
      <a class="switch-page" href=${this.pageHref || nothing} target="_top" ?hidden=${!this.pageHref}
        title="This record on the app page, editable in context (the visual editor)">${icon('devicedesktop')}Open in visual editor</a>`;
  }
}

if (!customElements.get('sc-record-switch')) customElements.define('sc-record-switch', ScRecordSwitch);

/**
 * @param {object} o
 * @param {HTMLElement} o.el the header (<sc-record-switch>)
 * @param {{ org: string, site: string, path: string }} o.doc the record open now
 * @param {(url: string, opts?: object) => Promise<Response>} o.daFetch
 * @returns {{ setTitle: (title: string) => void, setPageLink: (href: string) => void }}
 */
export default function startSwitcher({ el, doc, daFetch }) {
  const { org, site, path } = doc;
  const folder = path.slice(0, path.lastIndexOf('/'));
  const slug = path.slice(folder.length + 1);
  Object.assign(el, {
    back: {
      href: `${ewOrigin()}/#/${org}/${site}${folder}`,
      label: folder.split('/').pop() || site,
      title: `Back to ${folder || '/'} in Experience Workspace`,
    },
    heading: slug,
    headingTitle: path,
    pageHref: '',
    items: null,
    note: '',
    // the link updates da.live's address; Studio reloads itself on the record (a modified click
    // opens a new tab as usual)
    onPick: (item, e) => {
      const modified = e.metaKey || e.ctrlKey || e.shiftKey || e.altKey;
      if (e.button !== 0 || modified || item.path === path) return;
      const next = `${window.location.pathname}${window.location.search}#/${org}/${site}${item.path}`;
      // a hash-only change doesn't reload this frame either: set it, then reload
      setTimeout(() => {
        window.history.replaceState(null, '', next);
        window.location.reload();
      }, 0);
    },
  });
  el.hidden = false;

  let loaded = false;
  async function fill() {
    if (loaded) return;
    loaded = true;
    el.note = 'Loading…';
    const listing = await readListing(daFetch, { org, site }, folder);
    if (!listing.ok) {
      loaded = false;
      el.note = `Couldn't list this folder (${listing.status ?? 'network'}).`;
      return;
    }
    const found = siblings(listing.body, folder);
    const items = found.map((item) => ({
      path: item.path,
      href: studioRecordUrl(org, site, item.path),
      name: item.name,
      current: item.path === path,
    }));
    el.note = 'No other records here.';
    el.items = items;
    // titles, read in parallel; a record that can't be read keeps its file name
    found.slice(0, MAX_TITLES).forEach(async (item, i) => {
      try {
        const r = await daFetch(`${DA_ADMIN}/source/${org}/${site}${item.path}.html`, { cache: 'no-store' });
        if (!r.ok) return;
        const { json } = convertHtmlToJson({ html: await r.text() });
        items[i] = { ...items[i], name: recordTitle(json, item.name) };
        el.items = [...items];
      } catch {
        // keeps the file name
      }
    });
  }
  el.addEventListener('menu-open', fill);

  return {
    setTitle: (text) => { if (text) el.heading = text; },
    setPageLink: (href) => { el.pageHref = href || ''; },
  };
}
