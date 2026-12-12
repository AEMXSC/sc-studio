# SC Studio: handoff review

Branch `chore/eng-handoff-standards` (AEMXSC/sc-studio), last gate run on the tree that became v1, staged as it would land in
adobe-rnd/aem-apps at `tools/apps/sc-studio` (tests at `test/tools/apps/sc-studio`). Reference
aem-apps `a2f59e1`, exemplar `tools/apps/schema-editor`.

Checks (`checks.json`), run with aem-apps' own commands inside its clone: eslint PASS,
stylelint PASS, node-test PASS (515 tests), license PASS. The run stages two changes the PR makes outside `tools/apps/sc-studio`
(`--overlay`, then `npm run build:da-sc-sdk`):

- `tools/deps/da-sc-sdk/src/index.js`: adds `createEngine`, `convertHtmlToJson` and
  `convertJsonToHtml` to the shared bundle (same SDK 0.9.0, which aem-apps already pins).
- `.eslintrc.js`: adds sc-studio's two blocks, copies of schema-editor's (its pure `core/`, and
  its Lit files), paths changed only.

## Standards

Read: aem-apps `AGENTS.md`, `CONTRIBUTING.md`, `tools/apps/schema-editor/AGENTS.md`,
`tools/apps/schema-editor/docs/README.md` and `docs/recipes.md` at `a2f59e1`. Compared with the
nearest file under `tools/apps/schema-editor`.

- FIXED: Lint as aem-apps lints an app. Studio's `.eslintrc.cjs:33` (core) and `:57` (Lit files)
  are aem-apps `.eslintrc.js:55` and `:81`, the same rules. With them, 56 errors under
  aem-apps' config came down to 0 by fixing code (ordering, line length, nx2 loading), not by
  disabling rules; stylelint's 78 came down to 0 the same way.
- FIXED: nx2 loads through `getNx2()`: Studio `ui/shared/nx.js:27` as schema-editor
  `ui/shared/nx.js:25`; no literal `da.live/nx2` URL is left in Studio's Lit or root files.
- NOTE: Store and bus follow schema-editor's: `createChannel` (Studio `core/session/bus.js:23`,
  schema-editor `core/session/bus.js:23`), one store per open document with private state
  (Studio `core/session/store.js:34`, `:49`; schema-editor `core/session/store.js:39`, `:48`).
- NOTE: Lit views load their CSS as schema-editor's do: `loadStyle(import.meta.url)` and
  `adoptedStyleSheets` (Studio `ui/tool-panel/tool-panel.js:31`, `:40`; schema-editor
  `ui/author/header.js:29`, `:66`).
- NOTE: Docs follow schema-editor's set: `docs/README.md` (mental model, rules, one edit and
  one save, working on it), `docs/spec.md`, `docs/recipes.md`, `docs/diagrams/architecture.svg`
  (schema-editor `docs/README.md:1`, `docs/recipes.md:1`, `docs/spec.md:1`).
- NOTE: Media queries use range notation as schema-editor does (Studio `studio.css:948`,
  schema-editor `schema-editor.css:67`), not the `min-width` breakpoints of aem-apps
  `AGENTS.md:59`; Studio is a desktop authoring tool, as schema-editor is.
- FIXED (CSS now partly open, see below): The entry was not one element. The 15 wiring modules
  moved into `ui/` and `adapters/` (root keeps only `studio.html`, `studio.js`, `studio.css`,
  `bridge.js`, which are contracts). `studio.css` went from about 1400 to 427 lines: the toast
  (nx2's own), References, the record header, the nested record pane, the form toolbar and its
  menus, the page-mode record header, the JSON preview, the Files and Versions panels and the
  empty rail are Lit elements with their own shadow CSS, each checked against the markup it
  replaced; the Editor | JSON switch is EW's `nx-segmented-btn`, and the two pickers open in EW's
  `nx-dialog`.
- OPEN: `studio.css` (427 lines) is now the page shell: tokens and resets, the grid and its
  page- and record-mode placement, the device frame, the `.live-form` grid the slotted forms
  use, the `.ghost` button, the `.status` line, and the governance block (inside Info's Metadata
  tab). schema-editor has no document-level CSS; Studio owns its whole page, so this is a
  decision for engineering (see [handoff.md](handoff.md)), not an unfinished piece.
- FIXED: Tests covered `core/` only. `test/adapters/` now covers `record-repository`, `version-api`
  and `site-data` with a fake fetch, and `core/model/schema-html`. Lit views have no unit tests
  (the layout checks are in-browser, by hand); schema-editor tests its `ui/`.
- FIXED: Two hosts for the Structured Content API; `core/routes.js` exports `SC_API`, used by
  `studio.js` and `adapters/site-data.js`.

## Simplicity

karpathy-guidelines, on the work of this session (form pane, app frame, lint, CSS, docs).

- FIXED: Studio's own image card (`ui/form/image-field.js`) is gone: plain URL image fields use
  EW's asset field, the same as the SDK's shared Image.
- FIXED: The old form (`form.js`), its decorators and the `?form=` flag are gone; one form.
- FIXED: Functions used before their definition were reordered or restructured
  (`nested.js` crumbs use one delegated listener), not silenced.
- NOTE: `<sc-form-fields>` overrides EW's private `_renderPrimitive` and `_renderArray`
  (`ui/form/form-fields.js`): a public field hook in `<ew-form-fields>` would remove the coupling
  (asked of Engineering in `docs/eng-handoff.md`).
- NOTE: `<sc-tool-panel>` redraws EW's tool panel header instead of using `da-tool-panel`, which
  moves each view into its shadow root, out of reach of Studio's code and styles. It leaves out
  pinning, reordering and the Panels picker, which Studio's five views don't need.
- NOTE: The CSS merge and reorder were checked by comparing every element's computed style
  before and after, in record mode, page mode, Preview and the nested editor (no change), and
  each moved `:hover` rule by hand.

## Production bugs

- FIXED: Page mode's Properties could stay empty after Versions was open (`page.js` hid `#live`
  and the tool panel never showed it again).
- FIXED: The gate's `run-checks.mjs` skipped resetting the reference clone when a build failed
  (`process.exit` inside `try`); it now throws so `finally` runs.

- FIXED: AEM Assets always opened at the root (`ui/form/sources.js` passed `''`; `main` opened it
  in the image's folder). EW's source request carries only the asset type, so the form now wraps
  each field's source and adds the field's image (`sourcesFor`); `damFolder` is back in
  `core/model/assets.js`, tested.
- FIXED (was on `main`): `isSourceBus` kept a failed or non-OK ping as "not a Source Bus" for the
  page's life. Only the ping's own answers (the header, or a 404) are kept now; tests added.
- FIXED (was on `main`): `changedElsewhere` returned false when its check failed, and
  `lastEdited` read an unreadable list as 0. `lastEdited` now says `null` for a list it couldn't
  read; the store says so in the status line and keeps the earlier saved time.
  `loadSiteConfig` moved to `adapters/site-config.js` and throws on 401, 5xx and offline (404 and
  403 stay `{}`); the channels line names the failure, and page mode asks again on the next
  report instead of keeping the failed answer.
- NOTE: Reviewed by reading, in the order of what writes data: `core/session/store.js`,
  `adapters/record-repository.js`, `adapters/version-api.js`, `ui/page/publish.js`,
  `bridge.js` (diff is lint reflow only), every `postMessage` sender and receiver (origin and
  source checked; `appUrl` allows only https, or http on localhost), and a search for
  `innerHTML`, `eval` and `window.open` (none unsafe). Not run signed in. `gstack-codex-probe`:
  `CODEX_MODE: not_installed`, so no outside voice.

## Blast radius

SKIPPED: pstack:blast-radius not available in Claude Code.

## Spec fidelity

- NOTE: Contracts in `docs/spec.md` and `docs/eng-handoff.md` ("Contracts that do not change")
  hold: `bridge.js` protocol `v: 1` unchanged (only line wraps), records and metadata written as
  before, `studio.html` at the root.

- FIXED: `x-translatable` and `x-unique` marks came only from `annotate()`, which image fields
  skipped. Image fields and tag fields are now wrapped too (the `x-unique` warning only for a
  string value). Not changed: object and list fields marked `x-translatable`, which EW draws
  itself and which were not checked.
- OPEN: `tools/apps/model-editor`'s serializer no longer writes `x-semantic-type: reference|tags`
  (`serialize.js:41,64`), so models saved with it are unreadable by `main` until this merges.
  Known to the handoff; part of the "format vs live main" decision.
- OPEN: `scripts/setup-site.mjs` no longer writes `sc-studio.form=live` and drops `data` from its
  allowed sheets, so "config written exactly as today" is not literal.
- NOTE (scope beyond the spec, documented in the handoff): Versions' "N changes" groups with
  changed text, the page-mode Send record list.
- NOTE: dead `oneOf` walking in `annotations.js:52` and `fragments.js:57`; `uniqueClash` matches a
  nested `x-unique` field to a top-level one of the same name (from `main`); `127.0.0.1` is allowed
  as well as `localhost` (from `main`).
- NOTE: `ui/form/sources.js` and `image-source.js` top-level `await import(da.live/…)`: if da.live
  is down, `studio.js` fails to load, with no degraded mode.
- FIXED (standards axis): network calls in `ui/` (listings, source reads, AEM admin, the index,
  media upload) are adapter functions (`site-files`, `aem-admin`, `media`, `site-data`,
  `channel-feed`, `beside-record`, `site-config`) with tests; the service hosts are named once in
  `core/routes.js`. `ui/` has no `fetch`. `studio.js` still wires views (the rule allows it) and is 283
  lines.
- FIXED (standards axis): no function in `core/`, `adapters/`, `ui/`, `studio.js` or `bridge.js` is
  over 50 lines (`startPageMode` was 318, `startPanels` 122, `startLiveForm` 120, `liveForm` 123).
  Done by moving bodies, not rewriting them; what page mode, channels and Send decide from their
  inputs is pure, in `core/`, with tests (page-session, channels, deploy.sendOutcome).
- FIXED (standards axis): the tests mirror the tree (`test/core`, `adapters`, `ui`, `scripts`,
  `templates`); `fragments`, `record-status`, `ims` and the new adapters have tests. Not unit-tested:
  `adapters/shell.js` and `adapters/assets.js` (a browser, and a module loaded from da.live).
- NOTE (not changed): `channelOrigins` (from `main`, now `core/model/page-session.js`) turns an
  unknown `{token}` into `x`, so a channel URL that puts `{path}` straight after the host
  (`https://main--{site}--{org}.aem.{tld}{path}`, the form AGENTS.md shows for record pages) never
  matches its own origin. It only matters for a channel used as an editable app; app channels
  are unaffected. Left as it was, by the product owner's decision.
- NOTE (not changed): two desktop-first media queries (`studio.css`, the canvas header) where
  aem-apps asks for mobile-first; Studio is a desktop authoring tool, as schema-editor is.

## Evidence

The app was run on the branch in Experience Workspace and checked by the product owner on the WKND test
case (`aemxsc/wknd-adventures`, app `https://wknd-next-sc.vercel.app/`):

- Record mode:
  `https://da.live/app/aemxsc/sc-studio/studio?ref=chore-eng-handoff-standards&from=https%3A%2F%2Fwknd-next-sc.vercel.app%2F#/aemxsc/wknd-adventures/wknd-next/adventures/patagonia-w-trek`:
  EW's form, the Outline beside it (a jump focuses the field), EW's asset field on the image
  URL fields, Info, Versions and References in the tool panel.
- Page mode:
  `https://da.live/app/aemxsc/sc-studio/studio?ref=chore-eng-handoff-standards&app=https%3A%2F%2Fwknd-next-sc.vercel.app%2F%3Ftier%3Dpreview`:
  the tool panel's views, Close and reopen, click to select a field.
- Tags, Translatable and Choose on a throwaway model (`aemxsc/sc-studio-test/annotations`), and
  read-only on `aemxsc/hls-structured` (`drugs/corvanta`).
- Studio runs inside EW's frame (`da.live/app/…`), not as an aem-apps page under `aem up`; the
  `?ref=local&nxver=2` run and the chat open/closed check apply to aem-apps pages and were not
  run. Screenshots were taken in the smoke tests above.
