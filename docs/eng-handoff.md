# SC Studio: Engineering handoff plan

Goal: hand SC Studio to Experience Workspace engineering at the level of
[schema-editor](https://github.com/adobe-rnd/aem-apps/tree/main/tools/apps/schema-editor)
(GA in the product): same lint, tests, license, layering, Spectrum 2 styling and docs.
The gate that checks it: `C:\dev\adobe\agent-kit-adobe\agents\ew-handoff-gate` (profile
`aem-apps`, dest `tools/apps/sc-studio`).

Decided 2026-12-10: refactor to schema-editor's store + bus architecture, and split
`studio.css` per view. Branch: `chore/eng-handoff-standards`, which becomes v1: the demos
stay on today's `main`. Scope: Studio's page mode (the visual editor, "UE in EW") and record
mode (SC Editor with the multi-channel preview), page builder included, all on the SDK
Experience Workspace ships (0.9), with no fork of it.

## Contracts that do not change

- **URLs.** `studio.html` stays at the repo root, so
  `https://da.live/app/aemxsc/sc-studio/studio` keeps working.
- **`bridge.js`** stays at the root with its message protocol (`v: 1`): customer apps load
  `https://main--sc-studio--aemxsc.aem.live/bridge.js`.
- **Saved data.** Records, `/.metadata/<path>` and the site config sheets (`channels`,
  `previews`) are read and written exactly as today.

## Contracts that changed in v1

- **One form.** SC Editor, drawn by Studio on the SDK. The embedded forms (`headless`,
  `shell`, `dalive`, `assets`) and the `sc-studio.form` key are gone; Studio URLs no
  longer carry `form=live`.
- **Page models.** A page built from sections is a List of one Group with a Choice naming each
  entry's block, and `x-blocks` saying which fields each block shows
  (`core/model/sections.js`). It replaces `oneOf` and `x-polymorphic`, which SDK 0.9 does
  not support and which needed David's engine fork. GA schema-editor keeps `x-blocks` as is.
  Not yet in v1: rules for one block only (a field required in quotes only); the SDK checks
  the Group's rules for every entry.

## Test the page builder

`test/fixtures/page-builder/` is a working example, kept on `aemxsc/sc-studio-test`:
`landing-page.schema.json` (the model, four blocks), `records/landing/spring-launch.json`
(a page with one section of each) and `channel.html`, the smallest front end Studio can
build a page in: it draws the draft and speaks the page-builder messages (listed at its top).

- Open it: `https://da.live/app/aemxsc/sc-studio/studio?ref=<branch>#/aemxsc/sc-studio-test/landing/spring-launch`
- Put it on another site: `node scripts/seed-test-site.mjs --site <org>/<site>` (dry run;
  `--apply` writes), then a `channels` row for `landing-page` with the channel's URL and
  `?path={path}` (`scripts/setup-site.mjs --channel`).
- The channel draws drafts, so use **Draft**. The test site isn't an Edge Delivery site,
  so Send and the publish status don't apply there.

## Target layout (mirrors schema-editor)

```
studio.html  studio.js  studio.css     entry: the shell and the app frame only
bridge.js                              public contract, unchanged
core/          pure: no DOM, no network, no Lit; node --test; lint enforces it
  model/       record, metadata schema, sections, fields, versions
  session/     bus.js, store.js, modes.js
  routes.js    Studio, EW and site URLs
adapters/      the only I/O: DA SDK and admin, SC API, version API, Source Bus,
               the form iframe and the app frame (postMessage), nx2 loading
ui/            Lit views, each with its own CSS on nx2 S2 tokens (--s2-*)
  shared/      styles.js, bus-controller.js, icons.js, toast.js
  header/  layers/  form/  rail/{properties,outline,browse,page,versions}/  frame/
docs/          README.md (mental model, rules), spec.md (contracts), recipes.md
test/          mirrors the tree: test/core, test/adapters, test/ui
```

## Phases

Each phase leaves the app working and `npm test` green, and ends with the gate run.

- [x] **0. Tooling.** aem-apps' ESLint (Airbnb), stylelint and license setup; license headers
  on SC Studio's own files.
- [x] **1. core/.** Pure modules and the pure parts of `compose`, `outline`, `panels`,
  `info`, `switcher`, `assets`, `picker`, `annotations` and `live` (URLs) are in `core/`
  (`model/*`, `routes.js`); `version-api`, `repositoryConfig` (nx2's rules) and the browser
  bindings of the URL helpers (`shell.js`) are in `adapters/`. Tests that read source files
  as text and `eval`ed helpers out of them now import from `core/` (`test/core/`). The
  core-purity lint rule is on. Gate (2026-12-10): tests and license pass; ESLint 115 (108 in
  the root views phase 3 replaces); stylelint 183.
- [x] **1b. SDK 0.9, one form, page builder without oneOf.** `@adobe/da-sc-sdk` 0.9.0 is
  bundled in `tools/deps/da-sc-sdk` with its engine and HTML codecs, as EW's own form bundles
  it; schema warnings (a model that isn't a document schema yet) don't block Preview, as in
  EW's form. Studio's tests: 52/52. Open: the SC Model Editor's tests (13) fail on 0.9's
  document schemas; porting it is the model editor piece, with its metadata.
- [ ] **2. Store and bus.** `core/session/bus.js` and `store.js`: one store per open record
  (record, schema, draft, selection, mode, history, save and publish state). I/O moves into
  `adapters/` and is injected. `studio.js` creates the store; today's views subscribe to it.
- [ ] **3. Views to Lit, one at a time.** Versions, Info and Publish, Browse, Outline, Page,
  Layers, header, form pane, app frame. Each view takes its rules out of `studio.css` into
  its own CSS on S2 tokens and nx2 `buttons.css` / `form.css`, and its tests move to
  `test/ui/`.
- [ ] **4. Docs and handoff.** `docs/README.md`, `spec.md`, `recipes.md`, diagrams; gate run;
  `review.md` for the PR.

## Smoke test after each phase (in Experience Workspace)

Open a record; edit a field; undo/redo; open a page built from sections (Layers); page mode
with an app (`?app=`): click to edit, Outline, Browse, Page, Versions; Preview & Publish.
