import { test } from 'node:test';
import assert from 'node:assert/strict';

// live.js imports the SDK from da.live; only the URL helper is under test, so it's read as text
const { readFile } = await import('node:fs/promises');
const src = await readFile(new URL('../live.js', import.meta.url), 'utf8');
const fn = src.slice(src.indexOf('export function studioRecordUrl'), src.indexOf('export async function startLiveForm'));
// eslint-disable-next-line no-new-func
const studioRecordUrl = new Function(`${fn.replace('export ', '')}; return studioRecordUrl;`)();

test('Open goes to the record in Studio, on the code Studio runs now, in the live form', () => {
  const at = (host) => studioRecordUrl('aemxsc', 'wknd-adventures', '/wknd-next/adventures/x', host);
  assert.equal(at('localhost'), 'https://da.live/app/aemxsc/sc-studio/studio?ref=local&form=live#/aemxsc/wknd-adventures/wknd-next/adventures/x');
  assert.equal(at('main--sc-studio--aemxsc.aem.live'), 'https://da.live/app/aemxsc/sc-studio/studio?form=live#/aemxsc/wknd-adventures/wknd-next/adventures/x');
  assert.equal(at('feat-x--sc-studio--aemxsc.aem.page'), 'https://da.live/app/aemxsc/sc-studio/studio?ref=feat-x&form=live#/aemxsc/wknd-adventures/wknd-next/adventures/x');
});
