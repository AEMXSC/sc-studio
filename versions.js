/*
 * Record mode's Versions view (the Info rail's second icon), as the Content Fragment editor's:
 * the record's history from DA, newest first. Saved versions can be compared with the record
 * as it is now, field by field, and restored; edits without a saved copy are listed as history.
 * Restoring first saves the current record as a version, so a restore can itself be undone.
 * DA keeps a copy only when a version is created: "Save version" does that, and so does Publish.
 */
import { convertHtmlToJson } from 'https://da.live/nx/deps/da-sc-sdk/dist/index.js';
import { when } from './info.js';
import { changedFields, versionRows } from './record-helpers.js';

const DA_ADMIN = 'https://admin.da.live';
const AEM_ADMIN = 'https://admin.hlx.page';

const make = (tag, props = {}, ...children) => {
  const el = Object.assign(document.createElement(tag), props);
  el.append(...children.filter((c) => c !== null && c !== undefined && c !== false));
  return el;
};

/**
 * @param {object} o
 * @param {{ org: string, site: string, path: string }} o.doc
 * @param {(url: string, opts?: object) => Promise<Response>} o.daFetch
 * @param {() => object} o.draft the record's data as it is now
 * @param {() => Promise<void>} o.saved resolves when the live form's pending save is done
 * @param {(title: string) => string} o.labelFor a field's title, for the comparison
 * @param {(label: string) => Promise<boolean>} [o.createVersion] the live form's, which also
 *   keeps its change watcher from reloading for the version's new last-saved time
 * @returns {{ render: (container: HTMLElement) => Promise<void>, create: (label: string) => Promise<boolean> }}
 */
export default function startVersions({
  doc, daFetch, draft, saved, labelFor, createVersion,
}) {
  const { org, site, path } = doc;
  const source = `${DA_ADMIN}/source/${org}/${site}${path}.html`;

  async function create(label) {
    if (createVersion) return createVersion(label);
    await saved();
    const r = await daFetch(`${DA_ADMIN}/versionsource/${org}/${site}${path}.html`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(label ? { label } : {}),
    }).catch(() => null);
    return Boolean(r?.ok);
  }

  async function versionData(url) {
    const r = await daFetch(`${DA_ADMIN}${url}`);
    if (!r.ok) throw new Error(`Couldn't read that version (${r.status}).`);
    const html = await r.text();
    const { json, error } = convertHtmlToJson({ html });
    if (error) throw new Error(error);
    return { html, json };
  }

  async function render(container) {
    const note = (text) => make('p', { className: 'info-note', textContent: text });
    container.replaceChildren(note('Loading…'));
    // Sites moved to Helix 6 keep versions in AEM's API instead: DA's own History has them
    const ping = await daFetch(`${AEM_ADMIN}/ping/${org}/${site}`).catch(() => null);
    if (ping?.headers?.get('x-api-upgrade-available') != null) {
      container.replaceChildren(note('This site uses AEM\'s newer versions API. Open the record in Experience Workspace\'s editor for its History.'));
      return;
    }
    const resp = await daFetch(`${DA_ADMIN}/versionlist/${org}/${site}${path}.html`).catch(() => null);
    const rows = versionRows(resp?.ok ? await resp.json() : []);

    const form = make('form', { className: 'version-new' });
    const input = make('input', { type: 'text', name: 'label', placeholder: 'Label (optional)', ariaLabel: 'Version label' });
    const button = make('button', { type: 'submit', className: 'ghost', textContent: 'Save version' });
    form.append(input, button);
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      button.disabled = true;
      const ok = await create(input.value.trim());
      button.disabled = false;
      if (ok) render(container);
      else form.after(note('Couldn\'t save a version. Try again.'));
    });

    const list = make('ol', { className: 'version-list' });
    rows.forEach((row) => list.append(item(row, container)));
    // DA's history also lists edits it kept no copy of: those can't be compared or restored
    const savedCount = rows.filter((r) => r.url).length;
    container.replaceChildren(...[
      form,
      note('A saved version keeps a copy you can compare and restore. Publish saves one too.'),
      rows.length && !savedCount ? note('No saved versions yet. The edits below have no copy to compare or restore.') : null,
      rows.length ? list : note('No history yet.'),
    ].filter(Boolean));
  }

  function item(row, container) {
    const li = make('li', { className: `version${row.url ? ' saved' : ''}` });
    li.append(...[
      make('div', { className: 'version-when', textContent: when(row.at) }),
      row.label ? make('div', { className: 'version-label', textContent: row.label }) : null,
      make('div', { className: 'version-by', textContent: row.url ? `Saved version${row.by ? ` · ${row.by}` : ''}` : `Edited${row.by ? ` by ${row.by}` : ''} · no saved copy` }),
    ].filter(Boolean));
    if (!row.url) return li;
    const actions = make('div', { className: 'version-actions' });
    const compare = make('button', { type: 'button', className: 'ghost', textContent: 'Compare' });
    const restore = make('button', { type: 'button', className: 'ghost', textContent: 'Restore' });
    const out = make('div', { className: 'version-diff' });
    compare.addEventListener('click', async () => {
      if (out.childElementCount) { out.replaceChildren(); return; }
      try {
        const { json } = await versionData(row.url);
        const diff = changedFields(json.data, draft());
        out.replaceChildren(diff.length
          ? make('table', {}, make('tr', {}, make('th', { textContent: 'Field' }), make('th', { textContent: 'This version' }), make('th', { textContent: 'Now' })),
            ...diff.map((d) => make('tr', {}, make('td', { textContent: labelFor(d.key) }), make('td', { textContent: d.then }), make('td', { textContent: d.now }))))
          : make('p', { className: 'info-note', textContent: 'Same as now.' }));
      } catch (error) {
        out.replaceChildren(make('p', { className: 'info-note', textContent: error.message }));
      }
    });
    restore.addEventListener('click', async () => {
      // eslint-disable-next-line no-alert
      if (!window.confirm(`Restore the version from ${when(row.at)}? The record as it is now is saved as a version first.`)) return;
      restore.disabled = true;
      try {
        const { html } = await versionData(row.url);
        if (!await create('Before restore')) throw new Error('Couldn\'t save the current record first, so nothing was restored.');
        const body = new FormData();
        body.append('data', new Blob([html], { type: 'text/html' }));
        const r = await daFetch(source, { method: 'POST', body });
        if (!r.ok) throw new Error(`Couldn't restore (${r.status}).`);
        window.location.reload(); // the form, the channel and the history from the restored record
      } catch (error) {
        restore.disabled = false;
        out.replaceChildren(make('p', { className: 'info-note', textContent: error.message }));
      }
    });
    actions.append(compare, restore);
    li.append(actions, out);
    return li;
  }

  return { render, create };
}
