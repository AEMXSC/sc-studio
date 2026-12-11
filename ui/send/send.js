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
 * A record's Send, drawn as Experience Workspace's (nx2 blocks/ew-actions): the accent Send
 * button, with a dot while previewed changes aren't published, opens a popover of two
 * destinations, Preview and Preview & Publish, each with when it last went there; the chosen
 * one shows its URL to open or copy, and Update or Publish sends it. A failure opens a dialog.
 *
 * The host gives it `source`: the record's AEM status, and the send itself, which saves the
 * record first and, to publish, keeps a version (core/session/store.js).
 */
import { LitElement, html, nothing } from 'da-lit';
import getNx2 from '../shared/nx.js';
import { buttons, form, loadStyle } from '../shared/styles.js';
import icon from '../shared/icons.js';
import { deployCard, hasUnpublished, relativeTime } from '../../core/session/deploy.js';

const nx2 = getNx2();
await Promise.all([
  import(`${nx2}/blocks/shared/popover/popover.js`),
  import(`${nx2}/blocks/shared/dialog/dialog.js`),
]);
const style = await loadStyle(import.meta.url);

const COPIED_MS = 1500;
const TITLES = { preview: 'Preview', live: 'Preview & Publish' };

/**
 * @typedef {object} SendSource
 * @property {() => Promise<object | null>} status AEM's status of the record ({ preview, live })
 * @property {(target: 'preview' | 'live') => Promise<{ ok: boolean, error?: string }>} send
 */

class ScSend extends LitElement {
  static properties = {
    source: { attribute: false },
    disabled: { type: Boolean, reflect: true },
    _status: { state: true },
    _loading: { state: true },
    _target: { state: true },
    _busy: { state: true },
    _copied: { state: true },
    _error: { state: true },
  };

  constructor() {
    super();
    this._target = 'preview';
  }

  connectedCallback() {
    super.connectedCallback();
    this.shadowRoot.adoptedStyleSheets = [buttons, form, style];
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    clearTimeout(this._copyTimer);
  }

  willUpdate(changed) {
    if (changed.has('source') && this.source) this.loadStatus();
  }

  get popover() {
    return this.shadowRoot.querySelector('nx-popover');
  }

  /** Reads AEM's status again: on open, after a send, and when the host asks. */
  async loadStatus() {
    this._loading = true;
    try {
      this._status = await this.source.status();
    } catch {
      this._status = undefined;
    } finally {
      this._loading = false;
    }
  }

  toggle() {
    if (this.popover.open) {
      this.popover.close();
      return;
    }
    this._target = 'preview';
    this._copied = null;
    this.popover.show({ anchor: this.shadowRoot.querySelector('.send-btn'), placement: 'below-end' });
    this.loadStatus();
  }

  async copyUrl(url, kind) {
    try {
      await navigator.clipboard.writeText(url);
      this._copied = kind;
      clearTimeout(this._copyTimer);
      this._copyTimer = setTimeout(() => { this._copied = null; }, COPIED_MS);
    } catch { /* clipboard unavailable, as EW's copy buttons */ }
  }

  async confirm() {
    if (this._busy) return;
    const target = this._target;
    this._busy = true;
    const { ok, error } = await this.source.send(target);
    this._busy = false;
    if (ok) this.popover.close();
    else this._error = { title: `${target === 'live' ? 'Publish' : 'Preview'} failed`, text: error };
    await this.loadStatus();
  }

  renderCard(kind) {
    const info = deployCard(this._status, kind);
    const selected = this._target === kind;
    const time = relativeTime(info.time);
    let sub;
    if (this._loading && !this._status) sub = 'Checking status…';
    else if (info.ok && time) sub = kind === 'preview' ? `Last updated ${time}` : `Last published ${time}`;
    else sub = kind === 'preview' ? 'Not previewed yet' : 'Not published yet';
    return html`
      <div class="deploy-card deploy-card-${kind}${selected ? ' is-selected' : ''}">
        <label class="deploy-card-main">
          <input type="radio" class="deploy-card-radio" name="deploy-target" value=${kind}
            .checked=${selected} @change=${() => { this._target = kind; this._copied = null; }} />
          <span class="deploy-card-text">
            <span class="deploy-card-title">${TITLES[kind]}</span>
            <span class="deploy-card-sub">${sub}</span>
          </span>
        </label>
        ${selected && info.ok && info.url ? html`
          <div class="deploy-url">
            <a class="deploy-url-text" href=${info.url} target="_blank" rel="noopener" title=${info.url}>${info.url}</a>
            <button type="button" class="deploy-copy" aria-label=${`Copy ${TITLES[kind]} URL`}
              @click=${() => this.copyUrl(info.url, kind)}>${icon(this._copied === kind ? 'checkmarkcircle' : 'copy')}</button>
          </div>` : nothing}
      </div>`;
  }

  renderDialog() {
    if (!this._error) return nothing;
    const close = () => { this._error = null; };
    return html`
      <nx-dialog title=${this._error.title} @close=${close}>
        <p>${this._error.text}</p>
        <button slot="actions" class="nx-form-btn-secondary" @click=${close}>Dismiss</button>
      </nx-dialog>`;
  }

  render() {
    const unpublished = hasUnpublished(this._status);
    const publish = this._target === 'live';
    const spinner = html`<span class="spinner" aria-hidden="true"></span>`;
    return html`
      <button type="button" class="nx-btn-accent send-btn"
        aria-label=${`Preview and publish${unpublished ? ' — unpublished changes' : ''}`}
        aria-haspopup="dialog" ?disabled=${this.disabled || this._busy} @click=${this.toggle}>
        ${this._busy ? spinner : icon('send')}
        <span>Send</span>
        ${unpublished ? html`<span class="send-badge" aria-hidden="true"></span>` : nothing}
      </button>
      <nx-popover class="deploy-popover" placement="below-end" @close=${() => { this._copied = null; }}>
        <div class="deploy">
          <div class="deploy-cards" role="radiogroup" aria-label="Deploy target">
            ${this.renderCard('preview')}
            ${this.renderCard('live')}
          </div>
          <button type="button" class="deploy-action nx-btn-accent${publish ? ' is-publish' : ''}"
            ?disabled=${this._busy || this.disabled} @click=${this.confirm}>
            ${this._busy ? spinner : html`<span>${publish ? 'Publish' : 'Update'}</span>`}
          </button>
        </div>
      </nx-popover>
      ${this.renderDialog()}`;
  }
}

customElements.define('sc-send', ScSend);
