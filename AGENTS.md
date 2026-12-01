# AGENTS.md: SC Studio

Instructions for coding agents (Claude Code, GitHub Copilot, Cursor, Codex and others) working with this repo. There are two kinds of task:

- **[Set up an app and its site for SC Studio](#task-set-up-an-app-and-its-site-for-sc-studio).** This is the usual one: the user says something like *"Use AEMXSC/sc-studio to make my app editable for site acme/offers"*.
- **[Change SC Studio itself](#changing-sc-studio-itself).**

Vocabulary: **Experience Workspace** (EW) is the authoring app at da.live. Call it that when talking to the user; the APIs keep their `da` names (`admin.da.live`, `DA_TOKEN`). A **record** is one structured content item (JSON). A **model** is its JSON Schema, stored at `/.da/forms/schemas/<name>.html`.

---

## Task: set up an app and its site for SC Studio

The goal: the user opens `https://da.live/app/aemxsc/sc-studio/studio?app=<their app>` (the **visual editor**), clicks content in their app and edits it in place, and records open in **SC Editor** from Experience Workspace's browse.

### Inputs (ask for any you can't find)

- **The app:** a local folder or repo. It can be any web front end: Next.js, React/Vite, Astro, plain HTML, or an Edge Delivery (EDS) project.
- **The site:** `<org>/<site>` in Experience Workspace. The app's code usually names it, where it fetches `https://sc-api.adobeaem.workers.dev/<tier>/<org>/<site>/query.json` or `https://da-sc.adobeaem.workers.dev/<tier>/<org>/<site>/<path>`.
- **The records folders**, for example `/offers` and `/heroes`. Take them from the record paths the app reads.
- **The app's URL(s)**, deployed and local, for the channels sheet.

### 1. Read the app first

Find where it loads records and which component renders which record and which fields. Note each record's **path** (site-relative, no extension, for example `/offers/spring-sale`) and the field names in the record JSON. Change nothing yet. Tell the user what you found and what you will change.

### 2. Add the site tag and the bridge (once, in the page head)

```html
<meta name="sc:site" content="<org>/<site>">
<script src="https://main--sc-studio--aemxsc.aem.live/bridge.js" defer></script>
```

| App | Where |
|---|---|
| Next.js (app router) | `app/layout.tsx`: `export const metadata = { other: { 'sc:site': '<org>/<site>' } }`, and `<script src="…/bridge.js" defer />` in `<head>`. See `src/app/layout.tsx` in [AEMXSC/wknd-next](https://github.com/AEMXSC/wknd-next). |
| React/Vite, plain HTML | `index.html` `<head>` |
| Astro | the base layout's `<head>` |
| EDS | `head.html`. If the project has a CSP with `nonce="aem"`, add the same nonce to the script tag. See `head.html` in AEMXSC/citizens. |

The bridge is a classic script, not a module, and does nothing unless SC Studio frames the page. Load it on every page, or only in a "structured content" mode if the app has one.

### 3. Mark up what the user can edit (Universal Editor's attributes)

On the element rendered from one record, add `data-content-path`. On each element showing one field of it, add `data-aue-prop`, `data-aue-type` and `data-aue-label`:

```html
<article data-content-path="/offers/spring-sale">
  <h3 data-aue-prop="headline" data-aue-type="text" data-aue-label="Headline">…</h3>
  <div data-aue-prop="body" data-aue-type="richtext" data-aue-label="Body">…</div>
  <img data-aue-prop="image" data-aue-type="media" data-aue-label="Image" src="…">
</article>
```

- `data-content-path` is the record's site-relative path, starting with `/`, with no extension.
- `data-aue-prop` is the field name in the record's `data`. If the app's names differ from the record's, map them once instead of renaming: `<script type="application/json" id="sc-bridge-config">{"props":{"appName":"recordField"}}</script>`.
- Types: `text` (one line, editable in place), `richtext` (long text, editable in place), `media` (an image URL, edited in Studio's panel). Leave other fields unmarked; authors edit them in the panel.
- The same record may appear in several places on a page. Mark each one: they all update together.
- An app already instrumented for Universal Editor needs only `data-content-path` added (or kept) and the `data-aue-prop` names checked against the record.

### 4. Read the preview tier when asked (recommended)

Studio opens the app with `?tier=preview`. When it's there, read records from `…/preview/<org>/<site>/…` instead of `…/live/…`, so authors see previewed changes. Studio sends unsaved drafts to the bridge itself, so the app needs nothing more for live typing. To re-render something computed from a field, listen for `window.addEventListener('sc:draft', (e) => …)`; `e.detail` is `{ path, data }`.

### 5. Write the site's config (with this repo's script)

`scripts/setup-site.mjs` adds the `editor.path` rows (org config), the `channels` rows and `sc-studio.form` = `live` (site config). It only adds, backs up both configs first, and checks that nothing else changed. Get the dry run, show it to the user, and run `--apply` only after they say yes.

```bash
git clone --depth 1 https://github.com/AEMXSC/sc-studio   # unless you're already in it
cd sc-studio
npx github:adobe-rnd/da-auth-helper token                  # once: signs in, saves ~/.aem/da-token.json
node scripts/setup-site.mjs --site <org>/<site> --folders offers,heroes \
  --channel "offer|App · offers|https://my-app.vercel.app/?tier={tier}|desktop" \
  --channel "offer|App · offers (local)|http://localhost:3000/?tier={tier}|desktop"
# show the output to the user; after they agree, run the same command with --apply
```

- **Channels:** `schema|label|url|device`. `schema` is the model name (empty means every model). URL tokens: `{tier}`, `{path}`, `{slug}`, `{org}`, `{site}`, `{tld}`. Devices: `phone`, `tablet`, `desktop`, `kiosk`, `car`. The visual editor lets an app edit only when its origin matches a channel `url`. `localhost` is always allowed.
- **Folders:** write them without a leading slash (`offers`). Git Bash on Windows rewrites `/offers` into a Windows path, and the script refuses those.
- **Org config writes need an org admin.** If the save returns 403, give the user the dry-run lines to pass to their admin.
- **Optional metadata** (the Info panel's Metadata tab, for governance): `node scripts/add-metadata.mjs --site <org>/<site>`, dry run first in the same way.

### 6. Check it

1. Run the app locally.
2. Ask the user to open `https://da.live/app/aemxsc/sc-studio/studio?app=http://localhost:<port>/` (signed in to Experience Workspace).
3. The address bar should report **`<org>/<site> · N records on this page`**. Clicking a marked element should open its record on the right, and typing should update the page.
4. Open a record from `https://da.live/#/<org>/<site>/<folder>`. It should open in SC Editor, with the app in the channel preview.

If a record doesn't select, compare its `data-content-path` with the record's path in Experience Workspace. They must match exactly.

### Rules

- Never print, log or commit tokens. The scripts read the token themselves.
- Never change or remove other rows in the org config: it holds every site's routing and the org's permissions. The script only adds; don't hand-edit it.
- Never `POST` to `sc-api…/query.json` (it rebuilds the whole index) without the user's say-so. Apps only `GET` it.
- Don't commit or push the app's changes unless the user asks.

---

## Changing SC Studio itself

- No build step. AEM Code Sync serves `main` as-is at `https://main--sc-studio--aemxsc.aem.live/`, and `https://da.live/app/aemxsc/sc-studio/studio` loads it.
- `npm test` runs the unit tests (`node --test`). Pure helpers live in `record-helpers.js` and `scripts/*.mjs` and are tested in `test/`.
- To try a branch: push it, then open `https://da.live/app/aemxsc/sc-studio/studio?ref=<branch>`. Merging to `main` updates every site.
- Main files: `studio.js` (routing, record mode), `page.js` (visual editor), `bridge.js` (runs in apps; keep it a dependency-free classic script), `live.js` and `form.js` (SC Editor's form), and `info.js`, `versions.js`, `references.js`, `switcher.js` and `outline.js` (SC Editor's panels).
- Conventional commits (`feat:`, `fix:`, `docs:` …). Branch off `main`; open a PR.
