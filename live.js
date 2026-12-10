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
 * The live form (form source "live"): SC Studio draws the record's form itself, on
 * DA's structured content SDK, so it has the draft on every keystroke and can send it
 * to the channel as you type. Adapted from Frescopa Studio (scdemos/demo
 * tools/frescopa-studio, Apache-2.0) by Kunwar Saluja.
 *
 * - The SDK engine owns state, validation and the storage format; form.js draws inputs.
 * - Changes autosave to DA source, one request at a time, so a slow save never
 *   overwrites newer typing.
 * - If someone else changed the record in DA while Studio was in the background,
 *   Studio reloads it rather than overwrite their change.
 * - Preview and Publish go through the AEM admin API, after a successful save, and
 *   only for a valid record.
 */
import { createEngine, convertHtmlToJson, convertJsonToHtml } from './tools/deps/da-sc-sdk/dist/index.js';
import { renderForm, showErrors } from './form.js';
import { addPickers } from './picker.js';
import { fragmentFields } from './core/model/fragments.js';
import { annotateForm } from './annotations.js';
import { annotatedFields } from './core/model/annotations.js';
import { jsonTokens } from './tools/apps/model-editor/ui/shared/json-tokens.js';
import { busy as showBusy, toast } from './notify.js';
import versionApi, { isSourceBus } from './adapters/version-api.js';
import { aemAdminUrl } from './core/model/record-helpers.js';
import { dataSchemaOf } from './core/model/metadata-schema.js';
import { sectionsField } from './core/model/sections.js';
import { studioRecordUrl } from './adapters/shell.js';

const DA_ADMIN = 'https://admin.da.live';

const when = (date) => new Date(date).toLocaleString([], {
  month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit',
});
const time = (date) => (date ? new Date(date).getTime() : 0);

// Models read in the last few seconds, so clicking from record to record on a page doesn't
// fetch the same model each time. Short, so a model just changed in SC Model Editor shows soon.
const SCHEMA_MS = 30000;
const schemas = new Map(); // org/site/name -> { at, load: Promise }
function cachedSchema(key, load) {
  const hit = schemas.get(key);
  if (hit && Date.now() - hit.at < SCHEMA_MS) return hit.load;
  const entry = { at: Date.now(), load: load() };
  entry.load.catch(() => schemas.delete(key)); // a failed read is retried next time
  schemas.set(key, entry);
  return entry.load;
}

export async function startLiveForm({
  doc, daFetch, token, els, onDraft, onPublished, decorate, onHistory = () => {},
  // a reference's Open button: the record in Studio, in a new tab, so this one stays open.
  // (Studio runs in EW's frame on another origin: it can't change the EW page's own URL.)
  openRecord = (path) => { window.open(studioRecordUrl(doc.org, doc.site, path), '_blank', 'noopener'); },
  // governance records: saved to source only, never previewed or published
  sourceOnly = false,
}) {
  const { org, site, path } = doc;
  // the JSON view (optional): every record opens on its form
  const showView = (view) => {
    if (!els.json) return;
    els.json.hidden = view !== 'json';
    els.form.hidden = view === 'json';
    els.jsonToggle?.querySelectorAll('[data-view]').forEach((b) => {
      b.classList.toggle('is-selected', b.dataset.view === view);
      b.setAttribute('aria-pressed', String(b.dataset.view === view));
    });
  };
  showView('form');
  const setStatus = (text) => { els.status.textContent = text; };
  const read = (route) => daFetch(`${DA_ADMIN}${route}`, { cache: 'no-store' });
  // AEM's admin API (api.aem.live for Source Bus sites) needs the content source token as well
  const admin = async (route, method = 'POST') => daFetch(aemAdminUrl(route, { org, site, path }, await isSourceBus(daFetch, org, site)), {
    method, headers: { 'x-content-source-authorization': `Bearer ${token}` },
  });

  async function loadDocument() {
    const resp = await read(`/source/${org}/${site}${path}.html`);
    if (resp.status === 404) throw new Error(`${path} isn't in Experience Workspace yet. Create it in the form editor first.`);
    if (!resp.ok) throw new Error(`Couldn't load the record (${resp.status}).`);
    const { json, error } = convertHtmlToJson({ html: await resp.text() });
    if (error) throw new Error(error);
    return json;
  }

  async function loadSchema(name) {
    // Helix 6: the standard keeps the model as `{name}.json` on the source bus (Engineering's
    // Schema Editor and SC Model Editor save it there); an older model is a `.html` document
    if (await isSourceBus(daFetch, org, site)) {
      const json = await daFetch(`https://api.aem.live/${org}/sites/${site}/source/.da/forms/schemas/${name}.json`, { cache: 'no-store' }).catch(() => null);
      if (json?.ok) return dataSchemaOf(await json.json());
    }
    const resp = await read(`/source/${org}/${site}/.da/forms/schemas/${name}.html`);
    if (!resp.ok) throw new Error(`Couldn't read the "${name}" schema (${resp.status}).`);
    const code = new DOMParser().parseFromString(await resp.text(), 'text/html').querySelector('code');
    if (!code) throw new Error(`The "${name}" schema is empty.`);
    // a model in the Structured Content standard (a document schema) is read as its data schema
    return dataSchemaOf(JSON.parse(code.textContent));
  }

  /** When DA last saved the record, from DA's list of its folder. */
  async function lastEdited() {
    const folder = path.slice(0, path.lastIndexOf('/'));
    const resp = await read(`/list/${org}/${site}${folder}`);
    if (!resp.ok) return 0;
    const name = path.slice(folder.length + 1);
    return (await resp.json()).find((i) => i.name === name && i.ext === 'html')?.lastModified ?? 0;
  }

  /**
   * Saves a version of the record (best effort; DA or the Source Bus), then takes its new last-saved time as
   * Studio's own, so the change watcher doesn't reload the record for it.
   */
  async function createVersion(label) {
    const ok = await versionApi({
      org, site, path, daFetch,
    }).create(label);
    known = await lastEdited().catch(() => known);
    return ok;
  }

  async function showPublishState() {
    if (sourceOnly) return setStatus('Saved to EW source only: governance is never published');
    const [resp, edited] = await Promise.all([admin('status', 'GET'), lastEdited()]);
    if (!resp.ok) return setStatus(`Couldn't check the publish status (${resp.status}).`);
    const { preview, live } = await resp.json();
    const [previewed, published] = [preview, live].map((s) => time(s?.lastModified));
    if (!previewed || edited > previewed) return setStatus('Saved, not previewed yet');
    if (!published || previewed > published) return setStatus(`Previewed ${when(preview.lastModified)}, not published`);
    return setStatus(`Published ${when(live.lastModified)}`);
  }

  const [loadedRevision, json] = await Promise.all([lastEdited(), loadDocument()]);
  const { schemaName } = json.metadata ?? {};
  if (!/^[a-z0-9][a-z0-9-]*$/.test(schemaName ?? '')) throw new Error('This record names no schema. Open it in the form editor and pick one.');
  const schema = structuredClone(await cachedSchema(`${org}/${site}/${schemaName}`, () => loadSchema(schemaName)));

  let engine;
  let lastDocument;
  let busy = false; // a Preview, Publish or freshness check is running
  // a warning (a model that isn't a document schema yet, say) doesn't block, as in EW's own form
  const errorCount = () => Object.keys(engine.getState().validation.errors).length
    + Number((engine.getState().schemaIssues ?? []).some((issue) => issue.severity !== 'warning'));
  const checkErrors = () => {
    const errors = errorCount();
    els.preview.disabled = sourceOnly || busy || errors > 0;
    els.publish.disabled = sourceOnly || busy || errors > 0;
    // a governance record is never previewed or published: it only needs filling in
    if (errors) setStatus(`${sourceOnly ? 'Fill in' : 'Fix'} ${errors} ${errors === 1 ? 'field' : 'fields'}${sourceOnly ? '' : ' before you preview or publish'}.`);
    return errors;
  };

  async function saveDocument() {
    const { document: record, model } = engine.getState();
    const body = new FormData();
    body.append('data', new Blob([convertJsonToHtml({ json: record, model }).html], { type: 'text/html' }));
    return daFetch(`${DA_ADMIN}/source/${org}/${site}${path}.html`, { method: 'POST', body });
  }

  let known = loadedRevision;
  let saving = null;
  let again = false;
  let lastOk = true;
  const runSave = async () => {
    setStatus('Saving…');
    let ok = false;
    try {
      do {
        again = false;
        ok = (await saveDocument()).ok;
        // eslint-disable-next-line no-await-in-loop
        if (ok && !again) known = await lastEdited().catch(() => known);
      } while (again && ok);
    } catch {
      ok = false; // offline or blocked: the next change tries again
    } finally {
      saving = null;
    }
    lastOk = ok;
    if (!ok) setStatus("Couldn't save. Your changes are kept here; edit any field to try again.");
    else if (!checkErrors()) setStatus(sourceOnly ? 'Saved to EW source only: governance is never published' : 'Saved, not previewed yet');
    return ok;
  };
  const save = {
    changed() { if (saving) again = true; else saving = runSave(); },
    done: () => saving ?? Promise.resolve(lastOk),
  };

  // Undo and redo: snapshots of the record's data. A burst of typing is one step.
  const UNDO_GAP_MS = 800;
  const history = {
    past: [], future: [], at: 0, restoring: false,
  };
  const remember = (before) => {
    if (history.restoring) return;
    const now = Date.now();
    if (now - history.at > UNDO_GAP_MS) history.past.push(before.data);
    history.at = now;
    history.future = [];
    onHistory();
  };

  engine = createEngine({
    schema,
    document: json,
    onChange: () => {
      const { document: next } = engine.getState();
      if (next === lastDocument) return;
      remember(lastDocument);
      lastDocument = next;
      showErrors(els.form, engine);
      checkErrors();
      save.changed();
      showJson();
      onDraft(next.data);
    },
  });
  lastDocument = engine.getState().document;

  // close() removes these, so page mode can switch records without stacking listeners
  const listeners = new AbortController();
  const { signal } = listeners;

  // JSON: the record as DA stores it ({ metadata, data }), read-only, coloured as SC Model
  // Editor colours its Schema view (same tokenizer)
  function showJson() {
    if (!els.json || els.json.hidden) return;
    els.json.replaceChildren(...jsonTokens(JSON.stringify(engine.getState().document, null, 2))
      .map(({ text, type }) => {
        if (!type) return document.createTextNode(text);
        return Object.assign(document.createElement('span'), { className: `tok-${type}`, textContent: text });
      }));
  }
  if (els.json && els.jsonToggle) {
    els.jsonToggle.hidden = false;
    els.jsonToggle.addEventListener('click', (e) => {
      const view = e.target.closest('[data-view]')?.dataset.view;
      if (!view) return;
      showView(view);
      showJson();
    }, { signal });
  }

  // Changed elsewhere (e.g. DA's form editor) while Studio was in the background: reload.
  // On the tab becoming visible, not on window focus: focus also returns from the channel
  // frame on every click there, and the check's inert form would swallow the next click.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden || busy) return;
    busy = true;
    els.form.inert = true;
    (async () => {
      if (!await save.done()) return;
      if (await lastEdited() > known) window.location.reload();
    })().catch(() => {}).finally(() => {
      busy = false;
      els.form.inert = false;
      checkErrors();
    });
  }, { signal });

  const publish = async (steps) => {
    if (busy) return;
    busy = true;
    els.form.inert = true;
    checkErrors();
    const live = steps.some(([route]) => route === 'live');
    const done = showBusy(live ? els.publish : els.preview, live ? 'Publishing…' : 'Previewing…');
    let failure = '';
    const fail = (text) => { failure = text; setStatus(text); };
    try {
      if (!await save.done()) {
        fail("Couldn't save. Your changes are kept here; edit any field to try again.");
        return;
      }
      if (checkErrors()) {
        failure = `Fix ${errorCount()} ${errorCount() === 1 ? 'field' : 'fields'} before you ${live ? 'publish' : 'preview'}.`;
        return;
      }
      // as in the Content Fragment editor, publishing keeps a version to compare and restore.
      // First: a DA version moves the record's last-saved time, which must stay before the
      // preview and live times, or the record would read as changed since it was published.
      if (live) {
        setStatus('Saving a version…');
        await createVersion('Published');
      }
      // eslint-disable-next-line no-restricted-syntax
      for (const [route, label] of steps) {
        setStatus(`${label}…`);
        // eslint-disable-next-line no-await-in-loop
        const resp = await admin(route);
        if (!resp.ok) {
          fail(`${label} failed (${resp.status}).`);
          return;
        }
      }
      onPublished(steps.map(([route]) => route));
      await showPublishState();
    } catch {
      fail(`${steps.at(-1)[1]} failed (network error).`);
    } finally {
      busy = false;
      els.form.inert = false;
      checkErrors();
      done(!failure, live ? '✓ Published' : '✓ Previewed');
      if (failure) toast(failure, 'error');
      else toast(live ? 'Published to Live' : 'Sent to Preview', 'success');
    }
  };
  els.form.addEventListener('submit', (e) => e.preventDefault(), { signal }); // fields save as you type
  els.preview.addEventListener('click', () => publish([['preview', 'Previewing']]), { signal });
  els.publish.addEventListener('click', () => publish([['preview', 'Previewing'], ['live', 'Publishing']]), { signal });

  const pickers = addPickers(engine, fragmentFields(schema), doc, token);
  const annotations = annotateForm(engine, annotatedFields(schema), {
    doc, schemaName, openRecord, daFetch,
  });
  const draw = () => renderForm(els.form, engine, {
    decorate: (form) => {
      pickers(form);
      annotations(form); // before decorate: it marks asset fields for the image cards
      decorate?.(form, (pointer, value) => engine.setField(pointer, value));
    },
  });

  /** Puts the record back to an earlier snapshot, field by field, then redraws the form. */
  const restore = (data) => {
    const now = engine.getState().document.data;
    history.restoring = true;
    try {
      new Set([...Object.keys(now), ...Object.keys(data)]).forEach((key) => {
        if (JSON.stringify(now[key]) !== JSON.stringify(data[key])) engine.setField(`/data/${key}`, data[key] ?? '');
      });
    } finally {
      history.restoring = false;
      history.at = 0;
    }
    draw();
    onHistory();
  };
  const step = (from, to) => {
    if (!from.length) return;
    to.push(engine.getState().document.data);
    restore(from.pop());
  };

  draw();
  if (!checkErrors()) await showPublishState();
  return {
    undo: () => step(history.past, history.future),
    redo: () => step(history.future, history.past),
    canUndo: () => history.past.length > 0,
    canRedo: () => history.future.length > 0,
    schemaName,
    schema,
    title: json.metadata?.title ?? '',
    draft: () => engine.getState().document.data,
    /** The record's metadata ({ schemaName, title, … the model's delivered metadata fields }). */
    metadata: () => engine.getState().document.metadata ?? {},
    /**
     * Sets one of the model's delivered metadata fields in the record's own metadata. It goes
     * through the engine, so it's saved with the record like any edit. schemaName stays as it is.
     */
    setMetadata(key, value) {
      if (key === 'schemaName' || !/^[A-Za-z][A-Za-z0-9-]*$/.test(key)) return false;
      engine.setField(`/metadata/${key}`, value);
      // an SDK that edits only `data` leaves it unchanged: say so rather than lose the value
      return engine.getState().document.metadata?.[key] === value;
    },
    /**
     * A list changed from the page (drag and drop in the channel): move, add or remove an entry
     * of a top-level list. Goes through the engine, so it's validated, saved and undoable.
     */
    listAction({
      action, pointer, from, to, variant,
    }) {
      const items = () => engine.getState().document.data[pointer.split('/').pop()] ?? [];
      const at = (n) => Number.isInteger(n) && n >= 0;
      if (action === 'move' && at(from) && at(to) && from < items().length && to < items().length) engine.moveItem(pointer, from, to);
      else if (action === 'remove' && at(from) && from < items().length) engine.removeItem(`${pointer}/${from}`);
      else if (action === 'add' && at(to) && to <= items().length) {
        engine.addItem(pointer);
        const last = items().length - 1;
        // a page's section: the block picked in the palette (or on the page), by its place there
        const page = sectionsField(schema);
        const block = page?.pointer === pointer && at(variant) ? page.blocks[variant] : null;
        if (block) engine.setField(`${pointer}/${last}/${page.blockKey}`, block.value);
        if (to < last) engine.moveItem(pointer, last, to);
      } else return;
      draw();
    },
    /** A value typed outside the form (page mode's inline editing); the SDK validates it. */
    setField: (pointer, value) => engine.setField(pointer, value),
    /** For page mode's Publish: wait for the last save, count errors, redraw the state line. */
    saved: () => save.done(),
    /** Saves a DA version once the last save is done (Versions' Save version and Restore). */
    createVersion: async (label) => (await save.done()) && createVersion(label),
    errors: () => errorCount(),
    /** The fields with a validation error, as pointers (/data/sections/2/heading). */
    errorPointers: () => Object.keys(engine.getState().validation.errors),
    /** After page mode's Publish, which saved a version: take its last-saved time, redraw the state. */
    refresh: async () => {
      known = await lastEdited().catch(() => known);
      await showPublishState().catch(() => {});
    },
    /** Stop listening, then wait for the last save, before another record opens. */
    close: () => {
      listeners.abort();
      return save.done();
    },
  };
}
