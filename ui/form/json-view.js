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
 * The record as JSON, read-only, coloured as SC Model Editor colours its Schema view (the same
 * tokenizer): the form's JSON preview.
 *
 * <sc-json-view>: `text` (the JSON to show).
 */
import { LitElement, html } from 'da-lit';
import { loadStyle } from '../shared/styles.js';
import { jsonTokens } from '../../tools/apps/model-editor/ui/shared/json-tokens.js';

const style = await loadStyle(import.meta.url);

class ScJsonView extends LitElement {
  static properties = {
    text: { type: String },
  };

  connectedCallback() {
    super.connectedCallback();
    this.shadowRoot.adoptedStyleSheets = [style];
  }

  render() {
    const tokens = jsonTokens(this.text ?? '')
      .map(({ text, type }) => (type ? html`<span class="tok-${type}">${text}</span>` : text));
    return html`<pre aria-label="The record as JSON (read-only)">${tokens}</pre>`;
  }
}

if (!customElements.get('sc-json-view')) customElements.define('sc-json-view', ScJsonView);
