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
 * <sc-form-fields>: Experience Workspace's <ew-form-fields>, with Studio's fields where the
 * model asks for them. EW's form draws every field itself; a reference (x-reference) it would
 * draw as a text box, so here it is EW's own picker over the site's records of the schemas it
 * allows, with Open beside it (the record, edited over this one). The rest is EW's.
 *
 * Extends EW's element by its field renderer (_renderPrimitive), da-live's internals: a
 * public extension point for this is on the list for Engineering (docs/eng-handoff.md).
 *
 * An image the model stores on the SDK's shared Image (`$ref` …/schemas/shared/image) is
 * EW's own asset field, with the sources Studio gives it (sources.js). A plain text field that
 * holds an image URL (named image, photo…, or an asset by the model's annotation), as older
 * models do, is Studio's image card instead (image-field.js), until those models move to the
 * shared Image.
 *
 * Adds `fields` (annotatedFields(schema)), `choices` (Map field → [{ value, label }]),
 * `onOpen` (path → open that record) and `images` (assets.js imageSource).
 */
import { html, nothing } from 'da-lit';
import { EwFormFields } from './ew.js';
import './image-field.js';
import { isImageField } from '../../core/model/assets.js';
import { loadStyle } from '../shared/styles.js';

const style = await loadStyle(import.meta.url);

class ScFormFields extends EwFormFields {
  static properties = {
    fields: { attribute: false },
    choices: { attribute: false },
    onOpen: { attribute: false },
    images: { attribute: false },
  };

  connectedCallback() {
    super.connectedCallback();
    this.shadowRoot.adoptedStyleSheets = [...this.shadowRoot.adoptedStyleSheets, style];
  }

  isImage(node) {
    const key = node.pointer.split('/').pop();
    return isImageField(key) || this.fields?.some((f) => f.kind === 'asset' && f.pattern.test(node.pointer));
  }

  /** A field's value in the record now, by pointer (/data/…). */
  valueAt(pointer) {
    return pointer.split('/').slice(1)
      .reduce((v, k) => (v == null ? v : v[k]), this.state?.document);
  }

  /** Saves a picked image, and its alt text beside it when that is still empty. */
  onImage(node, { href, alt }) {
    const p = node.pointer;
    const altPointer = [`${p}Alt`, p.endsWith('/src') ? `${p.slice(0, -4)}/alt` : null]
      .find((a) => a && this.valueAt(a) !== undefined && !this.valueAt(a));
    this._mutate((editor) => {
      editor.setField(p, href || undefined);
      if (alt && altPointer) editor.setField(altPointer, alt);
    });
  }

  renderImage(node, hideLabel) {
    return html`<sc-image-field
      data-pointer=${node.pointer}
      .value=${this._primitiveValue(node) || ''}
      .label=${hideLabel ? '' : node.label ?? ''}
      .required=${!hideLabel && !!node.required}
      .description=${hideLabel ? '' : node.description ?? ''}
      .error=${this._error(node.pointer)}
      ?disabled=${!!node.readonly}
      .images=${this.images}
      @change=${(e) => this.onImage(node, e.detail)}
    ></sc-image-field>`;
  }

  reference(node) {
    return this.fields?.find((f) => f.kind === 'reference' && f.pattern.test(node.pointer));
  }

  // EW's own renderer, overridden: its name is da-live's
  // eslint-disable-next-line no-underscore-dangle
  _renderPrimitive(node, options = {}) {
    const text = node?.kind === 'string' && !node.enumValues;
    const hideLabel = options.hideLabel ?? false;
    if (text && this.images && this.isImage(node)) return this.renderImage(node, hideLabel);
    const field = text ? this.reference(node) : null;
    // eslint-disable-next-line no-underscore-dangle
    if (!field) return super._renderPrimitive(node, options);
    const value = this._primitiveValue(node) || '';
    const choices = this.choices?.get(field);
    const prompt = field.schemas.length ? `Choose a ${field.schemas.join(' or ')}…` : 'Choose a record…';
    // EW's picker takes its options once, when they arrive (it moves them into its <select>):
    // so the list keeps one shape (prompt, the value if it isn't a choice, the choices), and a
    // new picker replaces this one when the choices load
    const unknown = value && !choices?.some((c) => c.value === value);
    const picker = (list) => html`
      <ew-form-picker
        data-pointer=${node.pointer}
        .label=${hideLabel ? '' : node.label ?? ''}
        .required=${!hideLabel && !!node.required}
        .error=${this._error(node.pointer)}
        .value=${value}
        ?disabled=${!!node.readonly}
        @change=${(event) => this._onSelectInput(node, event)}
      >
        <option value="" ?selected=${!value}>${prompt}</option>
        <option value=${unknown ? value : ''} ?hidden=${!unknown} ?selected=${unknown}>${value} (not published, or another schema)</option>
        ${list.map((c) => html`<option value=${c.value} ?selected=${c.value === value}>${c.label}</option>`)}
      </ew-form-picker>`;
    return html`
      <div class="sc-reference">
        <div class="sc-reference-row">
          ${choices ? picker(choices) : html`<div class="sc-loading">${picker([])}</div>`}
          <button type="button" class="sc-open" ?disabled=${!value} title="Open the referenced record"
            @click=${() => this.onOpen?.(value)}>Open</button>
        </div>
        ${!hideLabel && node.description ? html`<p class="sc-help">${node.description}</p>` : nothing}
      </div>`;
  }
}

if (!customElements.get('sc-form-fields')) customElements.define('sc-form-fields', ScFormFields);
