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
 * <sc-form>: the record's form is Experience Workspace's own: da-live's <ew-form-fields>
 * (blocks/form/views/editor.js), loaded from da.live as Studio loads nx2, on Studio's SDK
 * engine. It wires the element as EW's <ew-form-editor> does: the engine, its state after
 * every change, the selection (`nav`, a counter so the same field can be selected again) and
 * the site's asset sources (EW's, on Studio's token: sources.js) and the origin media bus
 * images preview from. Saving stays Studio's (core/session/store.js listens to the same
 * engine). Studio's own fields (a reference's picker with Open) come in through
 * <sc-form-fields>, EW's element extended (form-fields.js).
 *
 * `engine`: the record's SDK engine; `doc`: { org, site, path }; `fields`: the model's
 * annotated fields (core/model/annotations.js); `onOpen`: (path) => open a referenced record;
 * `images`: the image sources (assets.js imageSource).
 * Fires `select` ({ pointer, origin }) when a field is selected. `refresh()` after the engine
 * changed; `select(pointer)` to go to a field (the Outline's jump).
 */
import { LitElement, html, nothing } from 'da-lit';
import { NAV_ORIGIN } from './ew.js';
import assetSources from './sources.js';
import { livePreviewOrigin } from '../../assets.js';
import './form-fields.js';
import { referenceChoices } from '../../annotations.js';

class ScForm extends LitElement {
  static properties = {
    engine: { attribute: false },
    doc: { attribute: false },
    fields: { attribute: false },
    onOpen: { attribute: false },
    images: { attribute: false },
    _state: { state: true },
    _choices: { state: true },
    _nav: { state: true },
    _sources: { state: true },
    _signedIn: { state: true },
  };

  // the form's fields are EW's, in its own shadow root: this element adds none of its own
  createRenderRoot() { return this; }

  willUpdate(changed) {
    if (changed.has('engine') && this.engine) {
      this._state = this.engine.getState();
      this._nav = { pointer: '/data', origin: null, seq: 0 };
    }
    if ((changed.has('doc') || changed.has('images')) && this.doc && this.images) {
      this._sources = assetSources(this.doc, this.images);
      this.signIn();
    }
    if ((changed.has('doc') || changed.has('fields')) && this.doc && this.fields) this.loadChoices();
  }

  /** Each reference field's records, once per form. */
  async loadChoices() {
    const refs = this.fields.filter((f) => f.kind === 'reference');
    const lists = await Promise.all(refs.map((f) => referenceChoices(this.doc, f)));
    this._choices = new Map(refs.map((f, i) => [f, lists[i]]));
  }

  /**
   * Sets the media cookies before the fields draw: EW's asset field doesn't retry a preview
   * that failed before them (da-live#1856). Draws anyway after a few seconds.
   */
  async signIn() {
    this._signedIn = false;
    const late = new Promise((r) => { setTimeout(r, 3000); });
    await Promise.race([this.images.login?.(), late]);
    this._signedIn = true;
  }

  /** The engine changed (a field, undo, a value typed in the app): draw its new state. */
  refresh() {
    if (this.engine) this._state = this.engine.getState();
  }

  /** Selects a field, as EW's Outline does. */
  select(pointer, origin = NAV_ORIGIN.OUTLINE) {
    if (!pointer) return;
    this._nav = { pointer, origin, seq: (this._nav?.seq ?? 0) + 1 };
    this.dispatchEvent(new CustomEvent('select', { bubbles: true, detail: { pointer, origin } }));
  }

  render() {
    if (!this.engine || !this._state || (this.images && !this._signedIn)) return nothing;
    return html`<sc-form-fields
      .editor=${this.engine}
      .state=${this._state}
      .nav=${this._nav}
      .onSelect=${(pointer, origin) => this.select(pointer, origin)}
      .assetSources=${this._sources}
      .previewOrigin=${this.doc ? livePreviewOrigin(this.doc) : undefined}
      .fields=${this.fields}
      .choices=${this._choices}
      .onOpen=${this.onOpen}
      .images=${this.images}
    ></sc-form-fields>`;
  }
}

if (!customElements.get('sc-form')) customElements.define('sc-form', ScForm);
