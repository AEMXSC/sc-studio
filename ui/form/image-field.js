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
 * <sc-image-field>: an image field in Experience Workspace's form, as Studio's image card (and
 * Universal Editor's): the image's thumbnail and name, ✕ to remove it; "+ Add" offers Upload
 * from computer and AEM Assets, and a click on the image reopens AEM Assets where it lives.
 * Drawn in EW's field look (label, description, error), inside <sc-form-fields>.
 *
 * `value`: the image URL; `images`: { upload(file), aem(folder) | null }, each resolving with
 * { href, alt }, { error } or null (assets.js imageSource). Fires `change` with
 * `detail: { href, alt }` when the author picks or removes an image.
 */
import { LitElement, html, nothing } from 'da-lit';
import { loadStyle } from '../shared/styles.js';
import { damFolder, fileName } from '../../core/model/assets.js';

const style = await loadStyle(import.meta.url);

class ScImageField extends LitElement {
  static properties = {
    value: { type: String },
    label: { type: String },
    description: { type: String },
    error: { type: String },
    required: { type: Boolean },
    disabled: { type: Boolean, reflect: true },
    images: { attribute: false },
    _problem: { state: true },
    _busy: { state: true },
  };

  connectedCallback() {
    super.connectedCallback();
    this.shadowRoot.adoptedStyleSheets = [style];
  }

  get menu() { return this.shadowRoot.querySelector('.menu'); }

  async take(choose) {
    this.menu?.hidePopover();
    this._problem = '';
    this._busy = true;
    try {
      const pick = await choose();
      if (pick?.error) this._problem = pick.error;
      if (pick?.href) this.pick(pick);
    } catch (error) {
      this._problem = error.message;
    } finally {
      this._busy = false;
    }
  }

  pick({ href, alt = '' }) {
    this.value = href;
    this.dispatchEvent(new CustomEvent('change', { detail: { href, alt } }));
  }

  fromAem() {
    this.take(() => this.images.aem(damFolder(this.value ?? '')));
  }

  onFile(e) {
    const [file] = e.target.files;
    e.target.value = '';
    if (file) this.take(() => this.images.upload(file));
  }

  renderCard() {
    const url = (this.value ?? '').trim();
    if (!url) {
      return html`<button type="button" class="add" popovertarget="sources" ?disabled=${this.disabled || this._busy}>+ Add</button>`;
    }
    const name = fileName(url);
    // a click on the image, as in Universal Editor: AEM Assets where it lives, else the sources
    return html`
      <div class="card">
        <button type="button" class="open" title=${url} aria-label="Change the image ${name}" ?disabled=${this.disabled || this._busy}
          popovertarget=${this.images?.aem ? nothing : 'sources'}
          @click=${() => this.images?.aem && this.fromAem()}>
          <img class="thumb" alt="" src=${url}>
          <span class="name">${name}</span>
        </button>
        <button type="button" class="remove" title="Remove the image" aria-label="Remove ${name}" ?disabled=${this.disabled}
          @click=${() => this.pick({ href: '' })}>✕</button>
      </div>`;
  }

  render() {
    const problem = this.error || this._problem;
    return html`
      <div class="form-field${problem ? ' has-error' : ''}">
        ${this.label ? html`<label>${this.label}${this.required ? html`<span class="form-required">*</span>` : nothing}</label>` : nothing}
        ${this.renderCard()}
        <input type="file" accept="image/*" hidden @change=${this.onFile}>
        <div class="menu" id="sources" popover>
          <button type="button" @click=${() => { this.menu.hidePopover(); this.shadowRoot.querySelector('input[type=file]').click(); }}>Upload from computer</button>
          ${this.images?.aem ? html`<button type="button" @click=${this.fromAem}>AEM Assets</button>` : nothing}
        </div>
        ${problem ? html`<p class="form-field-error">${problem}</p>` : nothing}
        ${!problem && this.description ? html`<p class="form-field-description">${this.description}</p>` : nothing}
      </div>`;
  }
}

if (!customElements.get('sc-image-field')) customElements.define('sc-image-field', ScImageField);
