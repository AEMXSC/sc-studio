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
 * SC Editor's form: SC Studio draws the record's form itself, on Experience Workspace's
 * structured content SDK, so it has the draft on every keystroke and can send it to the
 * channels as you type. Adapted from Frescopa Studio (scdemos/demo tools/frescopa-studio,
 * Apache-2.0) by Kunwar Saluja.
 *
 * The record's state lives in its store (core/session/store.js): saving, undo, Preview and
 * Publish. This view draws the form (form.js), the state line and Send (ui/send) from the
 * store's bus, and sends the author's clicks to the store.
 */
import { createEngine } from './tools/deps/da-sc-sdk/dist/index.js';
import { renderForm, showErrors } from './form.js';
import { addPickers, chooseFragment } from './picker.js';
import { fragmentFields } from './core/model/fragments.js';
import { annotateForm, taxonomySheet } from './annotations.js';
import { imageSource } from './assets.js';
import { annotatedFields } from './core/model/annotations.js';
import { jsonTokens } from './tools/apps/model-editor/ui/shared/json-tokens.js';
import { RecordStore } from './core/session/store.js';
import { createRecordRepository } from './adapters/record-repository.js';
import { studioRecordUrl } from './adapters/shell.js';
import './ui/send/send.js';

const PREVIEW = [['preview', 'Previewing']];
const PUBLISH = [['preview', 'Previewing'], ['live', 'Publishing']];

export async function startLiveForm({
  doc, daFetch, token, els, onDraft, onPublished, decorate, onHistory = () => {},
  // a reference's Open button: the record in Studio, in a new tab, so this one stays open.
  // (Studio runs in EW's frame on another origin: it can't change the EW page's own URL.)
  openRecord = (path) => { window.open(studioRecordUrl(doc.org, doc.site, path), '_blank', 'noopener'); },
  // governance records: saved to source only, never previewed or published
  sourceOnly = false,
  // the site's AEM Assets repository, for image fields in Experience Workspace's form
  repoConfig = null,
}) {
  const store = new RecordStore({
    repository: createRecordRepository({ ...doc, daFetch, token }),
    createEngine,
    sourceOnly,
  });
  const { bus } = store;
  // close() removes these, so page mode can switch records without stacking listeners
  const listeners = new AbortController();
  const { signal } = listeners;
  const offs = [];
  signal.addEventListener('abort', () => offs.forEach((off) => off()));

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
  offs.push(bus.statusState.subscribe(({ text }) => { els.status.textContent = text; }));

  try {
    await store.load();
  } catch (error) {
    listeners.abort(); // the caller shows the error
    throw error;
  }
  const { engine, schema, schemaName } = store;
  // ?form=ew: the form is Experience Workspace's own (ui/form, <ew-form-fields>), on this
  // record's engine, with Studio's fields for the model's annotations (ui/form). Being tried.
  const ewForm = new URLSearchParams(window.location.search).get('form') === 'ew';
  let scForm = null;
  if (ewForm) await import('./ui/form/form.js');

  // Send waits for a valid record, and for nothing else to run
  const showButtons = () => {
    els.send.disabled = sourceOnly || store.busy || store.errors > 0;
  };
  offs.push(bus.busyState.subscribe(({ busy }) => {
    els.form.inert = busy;
    showButtons();
  }));

  // JSON: the record as Experience Workspace stores it ({ metadata, data }), read-only,
  // coloured as SC Model Editor colours its Schema view (same tokenizer)
  function showJson() {
    if (!els.json || els.json.hidden) return;
    els.json.replaceChildren(...jsonTokens(JSON.stringify(store.document, null, 2))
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

  offs.push(bus.recordState.subscribe(showButtons));
  offs.push(bus.historyState.subscribe(() => onHistory()));
  offs.push(bus.draftEvent.subscribe((data) => {
    if (scForm) scForm.refresh(); // EW's form draws its own errors
    else showErrors(els.form, engine);
    showJson();
    onDraft(data);
  }));
  offs.push(bus.publishedEvent.subscribe((tiers) => onPublished(tiers)));

  // Changed elsewhere (e.g. EW's form editor) while Studio was in the background: reload.
  // On the tab becoming visible, not on window focus: focus also returns from the channel
  // frame on every click there, and the check's inert form would swallow the next click.
  document.addEventListener('visibilitychange', async () => {
    if (!document.hidden && await store.changedElsewhere()) window.location.reload();
  }, { signal });

  els.form.addEventListener('submit', (e) => e.preventDefault(), { signal }); // fields save as you type
  /** @type {import('./ui/send/send.js').SendSource} */
  els.send.source = {
    status: async () => {
      const status = await store.repository.status();
      return status.ok ? status : null;
    },
    send: async (target) => {
      const { ok, error } = await store.publish(target === 'live' ? PUBLISH : PREVIEW);
      return { ok, error: error ?? 'Something else is still running. Try again in a moment.' };
    },
  };

  const pickers = addPickers(engine, fragmentFields(schema), doc, token);
  const annotations = annotateForm(engine, annotatedFields(schema), {
    doc, schemaName, openRecord, daFetch,
  });
  const drawEw = () => {
    if (scForm) {
      scForm.refresh();
      return;
    }
    scForm = Object.assign(document.createElement('sc-form'), {
      engine,
      doc,
      fields: annotatedFields(schema),
      onOpen: openRecord,
      images: imageSource({
        repoConfig, token, doc, daFetch,
      }),
      schemaName,
      loadTaxonomy: (path) => taxonomySheet(doc, daFetch, path),
      fragments: fragmentFields(schema),
      chooseFragment: (label) => chooseFragment(`Choose a fragment: ${label}`, doc, token),
    });
    els.form.replaceChildren(scForm);
    decorate?.(els.form, (pointer, value) => store.setField(pointer, value));
  };
  const draw = ewForm ? drawEw : () => renderForm(els.form, engine, {
    decorate: (form) => {
      pickers(form);
      annotations(form); // before decorate: it marks asset fields for the image cards
      decorate?.(form, (pointer, value) => store.setField(pointer, value));
    },
  });
  // undo and redo change fields the form doesn't watch: draw it again
  const step = (move) => {
    if (move()) draw();
  };

  draw();
  await store.showPublishState();
  return {
    store,
    undo: () => step(() => store.undo()),
    redo: () => step(() => store.redo()),
    canUndo: () => store.canUndo,
    canRedo: () => store.canRedo,
    schemaName,
    schema,
    title: store.title,
    draft: () => store.draft,
    /** The record's metadata ({ schemaName, title, … the model's delivered metadata fields }). */
    metadata: () => store.metadata,
    /** Sets one of the model's delivered metadata fields; false if the SDK didn't keep it. */
    setMetadata: (key, value) => store.setMetadata(key, value),
    /** A value typed outside the form (page mode's inline editing); the SDK validates it. */
    setField: (pointer, value) => store.setField(pointer, value),
    /** For page mode's Publish: wait for the last save. */
    saved: () => store.saved(),
    /** Saves a version once the last save is done (Versions' Save version and Restore). */
    createVersion: (label) => store.createVersion(label),
    errors: () => store.errors,
    /** The fields with a validation error, as pointers (/data/sections/2/heading). */
    errorPointers: () => store.errorPointers,
    /** After page mode's Publish, which saved a version: take its saved time, redraw the state. */
    refresh: () => store.refresh(),
    /** Stop listening, then wait for the last save, before another record opens. */
    close: () => {
      listeners.abort();
      return store.close();
    },
  };
}
