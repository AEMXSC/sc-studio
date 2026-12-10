/*
 * da-form: the block Experience Workspace writes at the top of every structured content record
 * (x-schema-name, title, …). It's bookkeeping for the editor, not page content. This block:
 *   - removes it from the page;
 *   - gives the page the record's title (the served <title> is the first label, such as "x-schema-name");
 *   - stops the record's objects and list items (blocks linked as self://#…) from loading as blocks
 *     of their own: the record's block, named after its schema, draws them with readRecord().
 *
 * From AEMXSC/sc-studio templates/blocks/da-form. Copy the folder as it is.
 */
import { formValue, linkedBlocks } from './sc-record.js';

function setTitle(title) {
  if (!title) return;
  document.title = title;
  document.querySelectorAll('meta[property="og:title"], meta[name="twitter:title"]')
    .forEach((meta) => meta.setAttribute('content', title));
}

export default function decorate(block) {
  setTitle(formValue(block, 'title'));
  linkedBlocks(block.closest('main') ?? document).forEach((nested) => {
    nested.dataset.blockStatus = 'loaded'; // aem.js skips loaded blocks
    nested.hidden = true; // until the record's block reads and removes it
  });
  (block.closest('.da-form-wrapper') ?? block).remove();
}
