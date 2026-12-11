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
 * the site's asset sources. Saving stays Studio's (core/session/store.js listens to the same
 * engine).
 *
 * `engine`: the record's SDK engine; `doc`: { org, site, path }. Fires `select` ({ pointer,
 * origin }) when a field is selected. `refresh()` after the engine changed; `select(pointer)`
 * to go to a field (the Outline's jump).
 */
import { LitElement, html, nothing } from 'da-lit';

const DA = 'https://da.live';

// da-live's modules find nx2 through its scripts/utils.js, which da.live's own pages point at
// nx2 on start: Studio does the same before they load
const { setNx } = await import(`${DA}/scripts/utils.js`);
setNx(`${DA}/nx`, { hostname: 'da.live', search: '' });
const [{ NAV_ORIGIN }] = await Promise.all([
  import(`${DA}/blocks/form/events.js`),
  import(`${DA}/blocks/form/views/editor.js`),
]);

/** The site's asset sources (upload, AEM Assets), as EW's form loads them; none if they fail. */
async function assetSources({ org, site, path }) {
  try {
    const { loadAssetSetup } = await import(`${DA}/blocks/form/assets/setup.js`);
    // as EW's document details: the site, and the folder an upload goes to
    const folder = path.slice(0, path.lastIndexOf('/'));
    const details = {
      owner: org, repo: site, parent: `/${org}/${site}${folder}`, name: path.split('/').pop(),
    };
    const { sources } = await loadAssetSetup({ details, isCurrent: () => true });
    return sources;
  } catch (error) {
    // eslint-disable-next-line no-console
    console.warn('form: asset sources unavailable, image fields take a URL', error);
    return undefined;
  }
}

class ScForm extends LitElement {
  static properties = {
    engine: { attribute: false },
    doc: { attribute: false },
    _state: { state: true },
    _nav: { state: true },
    _sources: { state: true },
  };

  // the form's fields are EW's, in its own shadow root: this element adds none of its own
  createRenderRoot() { return this; }

  willUpdate(changed) {
    if (changed.has('engine') && this.engine) {
      this._state = this.engine.getState();
      this._nav = { pointer: '/data', origin: null, seq: 0 };
    }
    if (changed.has('doc') && this.doc) assetSources(this.doc).then((s) => { this._sources = s; });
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
    if (!this.engine || !this._state) return nothing;
    return html`<ew-form-fields
      .editor=${this.engine}
      .state=${this._state}
      .nav=${this._nav}
      .onSelect=${(pointer, origin) => this.select(pointer, origin)}
      .assetSources=${this._sources}
    ></ew-form-fields>`;
  }
}

if (!customElements.get('sc-form')) customElements.define('sc-form', ScForm);
