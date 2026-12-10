#!/usr/bin/env node
/*
 * Gives a site's models a metadata model, as the healthcare site's models have hls-governance:
 * SC Studio's Info panel then shows a Metadata form for every record (owner, review status,
 * dates, markets, reviewers, notes), saved beside the record under /.governance and never
 * previewed, published or delivered.
 *
 *   node scripts/add-metadata.mjs --site aemxsc/wknd-adventures            # dry run: what it would do
 *   node scripts/add-metadata.mjs --site aemxsc/wknd-adventures --apply    # do it
 *
 * Options:
 *   --name <model>       the metadata model's name (default: <site>-metadata)
 *   --title <text>       its title (default: "Metadata (<site>)")
 *   --template <file>    its fields (default: templates/metadata.schema.json)
 *   --models a,b         only these models (default: every model that names none yet)
 *
 * It backs up every model it reads to ./metadata-backup-<site>-<time>/ before writing, creates
 * the metadata model only if the site has none by that name, adds "x-governance": "<name>" to
 * each model, and previews and publishes each model it saves, as SC Model Editor does on save.
 * The token is DA_TOKEN, or ~/.aem/da-token.json (npx github:adobe-rnd/da-auth-helper token).
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { aemAdminUrl } from '../core/model/record-helpers.js';

const DA_ADMIN = 'https://admin.da.live';
const AEM_ADMIN = 'https://admin.hlx.page';
const SCHEMAS = '/.da/forms/schemas';
const NAME = /^[a-z0-9][a-z0-9-]*$/;

/** A model's JSON from its DA page (the JSON sits in <pre><code>, HTML-escaped). */
export function modelFromHtml(html) {
  const code = /<code>([\s\S]*?)<\/code>/.exec(html)?.[1];
  if (!code) return null;
  return JSON.parse(code.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&'));
}

/** A model as its DA page, as SC Model Editor and the seed scripts save it. */
export function modelToHtml(model) {
  const json = JSON.stringify(model, null, 2).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  return `<body><header></header><main><div><pre><code>${json}</code></pre></div></main><footer></footer></body>`;
}

/** The models to point at the metadata model: not itself, not one that names one already. */
export function modelsToChange(models, metadataName, onlyThese) {
  return Object.entries(models)
    .filter(([n]) => n !== metadataName && (!onlyThese || onlyThese.includes(n)))
    .filter(([, m]) => m && typeof m === 'object' && !m['x-governance'])
    .map(([n]) => n);
}

async function token() {
  if (process.env.DA_TOKEN) return process.env.DA_TOKEN;
  const cached = JSON.parse(await readFile(join(homedir(), '.aem/da-token.json'), 'utf8').catch(() => '{}'));
  const t = cached.access_token || cached.token;
  if (!t) throw new Error('No IMS token. Set DA_TOKEN or run: npx github:adobe-rnd/da-auth-helper token');
  return t;
}

async function main() {
  const arg = (flag) => (process.argv.includes(flag) ? process.argv[process.argv.indexOf(flag) + 1] : undefined);
  const [org, site] = (arg('--site') ?? '').split('/');
  if (!NAME.test(org ?? '') || !NAME.test(site ?? '')) {
    console.error('Usage: node scripts/add-metadata.mjs --site <org>/<site> [--apply] [--name <model>] [--title <text>] [--template <file>] [--models a,b]');
    process.exit(1);
  }
  const APPLY = process.argv.includes('--apply');
  const name = arg('--name') ?? `${site}-metadata`;
  if (!NAME.test(name)) throw new Error(`--name must be lowercase letters, digits and dashes: ${name}`);
  const title = arg('--title') ?? `Metadata (${site})`;
  const template = resolve(arg('--template') ?? join(dirname(fileURLToPath(import.meta.url)), '../templates/metadata.schema.json'));
  const only = arg('--models')?.split(',').map((s) => s.trim()).filter(Boolean);
  const auth = { Authorization: `Bearer ${await token()}` };
  const hlx = { ...auth, 'x-content-source-authorization': auth.Authorization };
  const get = async (path) => {
    const r = await fetch(`${DA_ADMIN}${path}`, { headers: auth });
    if (r.status === 401) throw new Error('401: the IMS token expired. Run: npx github:adobe-rnd/da-auth-helper token');
    return r;
  };

  // Source Bus (Helix 6) sites take preview and publish on api.aem.live, not admin.hlx.page
  const ping = await fetch(`${AEM_ADMIN}/ping/${org}/${site}`).catch(() => null);
  const sourceBus = ping?.headers.has('x-api-upgrade-available') ?? false;

  // every model on the site
  const listing = await (await get(`/list/${org}/${site}${SCHEMAS}`)).json();
  const names = listing.filter((i) => i.ext === 'html').map((i) => i.name);
  const pages = Object.fromEntries(await Promise.all(names.map(async (n) => [n, await (await get(`/source/${org}/${site}${SCHEMAS}/${n}.html`)).text()])));
  const models = Object.fromEntries(Object.entries(pages).map(([n, html]) => [n, modelFromHtml(html)]));
  const change = modelsToChange(models, name, only);
  const create = !models[name];
  console.log(`${org}/${site}${sourceBus ? ' (Source Bus)' : ''}: ${names.length} models. Metadata model "${name}": ${create ? 'to create' : 'exists'}.`);
  console.log(`To point at it: ${change.length ? change.join(', ') : 'none'}.`);
  const named = Object.entries(models).filter(([n, m]) => n !== name && m?.['x-governance']).map(([n, m]) => `${n} → ${m['x-governance']}`);
  if (named.length) console.log(`Already name one (unchanged): ${named.join(', ')}.`);
  if (!APPLY) {
    console.log('Dry run: nothing written. Add --apply to do it.');
    return;
  }

  const backup = resolve(`metadata-backup-${site}-${new Date().toISOString().replace(/[:.]/g, '-')}`);
  await mkdir(backup, { recursive: true });
  await Promise.all(Object.entries(pages).map(([n, html]) => writeFile(join(backup, `${n}.html`), html)));
  console.log(`Backed up ${names.length} models to ${backup}`);

  const save = async (n, model) => {
    const body = new FormData();
    body.append('data', new Blob([modelToHtml(model)], { type: 'text/html' }));
    const r = await fetch(`${DA_ADMIN}/source/${org}/${site}${SCHEMAS}/${n}.html`, { method: 'POST', headers: auth, body });
    if (!r.ok) throw new Error(`save ${n}: ${r.status}`);
    // apps read models from the site, so publish as SC Model Editor does on save
    for (const tier of ['preview', 'live']) {
      const p = await fetch(aemAdminUrl(tier, { org, site, path: `${SCHEMAS}/${n}` }, sourceBus), { method: 'POST', headers: hlx });
      if (!p.ok) console.warn(`  ${tier} ${n}: ${p.status} ${p.headers.get('x-error') ?? ''}`);
    }
    console.log(`  saved ${n}`);
  };
  if (create) await save(name, { ...JSON.parse(await readFile(template, 'utf8')), title });
  for (const n of change) await save(n, { ...models[n], 'x-governance': name });
  console.log('Done. Open any record in SC Studio: Info (ⓘ) → Metadata.');
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(error.message);
    process.exit(1);
  });
}
