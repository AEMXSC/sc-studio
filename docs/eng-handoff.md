# SC Studio: Engineering handoff plan

Goal: hand SC Studio to Experience Workspace engineering at the level of
[schema-editor](https://github.com/adobe-rnd/aem-apps/tree/main/tools/apps/schema-editor)
(GA in the product): same lint, tests, license, layering, Spectrum 2 styling and docs.
The gate that checks it: `C:\dev\adobe\agent-kit-adobe\agents\ew-handoff-gate` (profile
`aem-apps`, dest `tools/apps/sc-studio`).

Decided 2026-12-10: refactor to schema-editor's store + bus architecture, and split
`studio.css` per view. Branch: `chore/eng-handoff-standards`, which becomes v1: the demos
stay on today's `main`. Scope: the multichannel problem, one record previewed and edited
for every channel that shows it (web, email, React/Next.js apps, mobile). That is Studio's page
mode (the visual editor, "UE in EW") and record mode (SC Editor with the multi-channel
preview), on the SDK Experience Workspace ships (0.9), with no fork of it. Building pages from
blocks is out of scope.

## Contracts that do not change

- **URLs.** `studio.html` stays at the repo root, so
  `https://da.live/app/aemxsc/sc-studio/studio` keeps working.
- **`bridge.js`** stays at the root with its message protocol (`v: 1`): customer apps load
  `https://main--sc-studio--aemxsc.aem.live/bridge.js`.
- **Saved data.** Records, `/.metadata/<path>` and the site config sheets (`channels`,
  `previews`) are read and written exactly as today.
- **Models stay Experience Workspace's.** "Edit model" opens the GA schema editor. It flags
  a model's `x-metadata` ("not supported and has no effect") but saves it, and every other
  `x-` keyword, unchanged (checked 2026-12-10 on a copy of `wknd-adventure`). Studio reads
  `x-metadata` for the Info panel's Metadata tab.

## Contracts that changed in v1

- **One form.** SC Editor, drawn by Studio on the SDK. The embedded forms (`headless`,
  `shell`, `dalive`, `assets`) and the `sc-studio.form` key are gone; Studio URLs no
  longer carry `form=live`.
- **No page builder.** Layers, the Blocks palette and the page-builder messages
  (`structured-content-action`, `-select`, `-drag`, `-focus`) are removed; they stay on
  `main` for the demos. Live drafts (`structured-content-ready` / `structured-content`) are
  unchanged. A model is one record's shape: `oneOf` and `x-polymorphic` aren't supported,
  as in SDK 0.9.

## Test it

The WKND demo is the test case: `aemxsc/wknd-adventures`, shown in the Next.js app
`https://wknd-next-sc.vercel.app/` (channels: desktop app and phone). Replace `<branch>`
with the branch to test (`/` becomes `-`).

- **Record mode** (SC Editor, the channel previews):
  `https://da.live/app/aemxsc/sc-studio/studio?ref=<branch>#/aemxsc/wknd-adventures/wknd-next/hero/default`
- **Page mode** (the visual editor on the app):
  `https://da.live/app/aemxsc/sc-studio/studio?ref=<branch>&app=https%3A%2F%2Fwknd-next-sc.vercel.app%2F`

These records feed the live demo: typing autosaves to them. Undo, or don't Send, when
trying edits.

## Target layout (mirrors schema-editor)

```
studio.html  studio.js  studio.css     entry: the shell and the app frame only
bridge.js                              public contract, unchanged
core/          pure: no DOM, no network, no Lit; node --test; lint enforces it
  model/       record, metadata schema, fields, versions
  session/     bus.js, store.js, modes.js
  routes.js    Studio, EW and site URLs
adapters/      the only I/O: DA SDK and admin, SC API, version API, Source Bus,
               the form iframe and the app frame (postMessage), nx2 loading
ui/            Lit views, each with its own CSS on nx2 S2 tokens (--s2-*)
  shared/      styles.js, bus-controller.js, icons.js, toast.js
  header/  form/  rail/{properties,outline,browse,page,versions}/  frame/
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
- [x] **1b. SDK 0.9 and one form; no page builder.** `@adobe/da-sc-sdk` 0.9.0 is
  bundled in `tools/deps/da-sc-sdk` with its engine and HTML codecs, as EW's own form bundles
  it; schema warnings (a model that isn't a document schema yet) don't block Preview, as in
  EW's form. The page builder is removed (out of scope). Studio's tests: 45/45. The SC Model
  Editor on 0.9: it checks the data schema and wraps it when it saves, so 0.9's
  missing-document-schema warning is dropped; the SDK's other warnings show without blocking
  Save, as the SDK's own verdict (it had blocked every save). Fragment Reference and Tags no
  longer use `x-semantic-type`, which 0.9 keeps for its own `long-text` and `rich-text`:
  a reference is a string with `x-reference`, tags a list of strings with `x-taxonomy`,
  annotations the SDK ignores, so models raise no SDK warnings. Older models still read and
  save in this form; records don't change. Tests 407/407.
  **After merging to main:** re-save `wknd-hero` and `wknd-landing-page` (wknd-adventures)
  and `kiosk-screen` (frescopa26) in the new form. Not before: Studio on `main` finds
  references only by `x-semantic-type`, so the live demos would lose their record pickers.
  Model Editor's Save stays off for an unchanged model, so re-save them through its own
  repository code (read, parse, serialize, save), dry run first.
- [x] **2. Store and bus.** `core/session/bus.js` and `store.js`: one `RecordStore` per open
  record (record, schema, draft, history, save, busy and publish state), as schema-editor's
  `SchemaStore`. Its I/O is `adapters/record-repository.js` and the SDK's `createEngine`, both
  injected, so `test/core/session/` runs it under `node --test` with the real SDK. `live.js` is
  now a view: it creates the store, draws the form and subscribes to the bus; the handle it
  returns is unchanged, so record mode, page mode and nested records didn't change. Selection
  and mode stay in `page.js` and `panels.js` until phase 3 moves those views. Tests 58/58;
  smoke test passed on the WKND demo (edit, draft, undo, JSON, page mode, Versions).
- [x] **3. Views rebuilt as Lit on nx2, one at a time.** Each view is rebuilt, not ported:
  a Lit element in `ui/<view>/` drawn as Experience Workspace's own view is (nx2 components,
  S2 styles, EW's markup and CSS where EW has the view), so Studio looks like the rest of EW.
  Its old rules leave `studio.css`, and its pure logic lives in `core/` with tests in
  `test/core/`. Shared: `ui/shared/` (nx2 loading and `setConfig`, its sheets, S2 icons);
  `studio.html` maps `da-lit`. Order: Versions, Info and Publish, Browse, Outline, Page, header,
  form pane, app frame.
  - [x] Versions: `sc-versions`, from EW's Versions panel (da-live `ew-canvas-versions`), the
    same element in both modes. Compare shows the fields that differ from now; Restore
    confirms in nx2's dialog. Tests 62/62. Smoke-tested on WKND in both modes: list, filter,
    change groups, new-version row, the ⋯ menu, Compare (a difference and "Same as now.") and
    closing it from Current. Restore was not run on a demo record.
    Beyond EW's panel: opening "N changes" shows what those edits changed (the fields that
    differ between the saved versions on either side, or now for the newest group), and every
    comparison marks only the changed text. EW's history records who and when, not what.
  - [x] Info: `sc-info`, from EW's file details (da-live `da-file-item`): Version
    counts saved copies and Modified by names the latest editor, as EW does; Previewed and
    Published link to their pages. A record adds status, title, location (copy), model and
    first version. Basic | Metadata is nx2's segmented control; the model's metadata and
    governance forms go in its `metadata` slot until the form pane is rebuilt. Tests 65/65.
    Smoke-tested on WKND (record mode): both tabs, links, copy, Versions and References tabs.
    Found then: opening Metadata re-saved the record when it had a list field (compared by
    reference), so a published record read as changed. Fixed (`changedMetadata`, tested).
  - [x] Publish: `sc-send`, Send as EW's (nx2 `ew-actions`): Preview and Preview &
    Publish cards with their last time, the chosen one's URL to open or copy, Update or
    Publish, the unpublished-changes dot, and a dialog on failure. Studio keeps saving a
    version before publishing (so the record doesn't read as changed since). Record mode and
    the nested record editor use it as is. Page mode goes beyond EW, which sends one document:
    the same cards say how many of the page's records need the chosen destination ("2 of 15
    records not published"), and View lists them (Modified or All, each with its state and a
    checkbox) to choose which to send. Tests 72/72. Smoke-tested on WKND: a real Preview &
    Publish of one record (record mode); page mode's cards, list, filters and selection, and
    the nested editor's Send (the referenced record's own status and URL), without sending.
  - [x] Browse: `sc-browse`, as EW's file explorer (da-live `canvas/ew-file-explorer`): the
    site as the tree's root, the folders on the way to the page in the app opened and that page
    selected, `nx-search` over the whole site (crawled once, results as they come, each with
    its folder), Copy URL on each page, EW's treegrid keyboard. A page opens in the app; a
    record opens in Properties and, where a channel shows it, in the app. Not taken from EW:
    its type picker (pages, sheets, fragments: page mode lists pages and records only) and New
    page (Studio doesn't create content). Rules in `core/model/browse.js`. Tests 412/412.
    Smoke-tested on WKND: tree, current page, folders, search, opening a record.
  - [x] Outline (record mode): `sc-outline`, as EW's form outline (da-live
    `form/tool-panel/outline`, `ew-form-outline`), with EW's dots and tree lines: the record's
    fields, and each section of a page as one row named by what it holds ("Adventure · Skin
    up, ski down: the Mont Blanc massif", "Alert · Torres del Paine — W Circuit open"): its
    type, then its title or heading, else the referenced record's title, else its first short
    text, as Sanity's previews and Contentful's entry cards name components. The fields inside a
    section stay in the form: the outline finds a component, it doesn't repeat the form. A
    section's row is marked while one of its fields is edited and shows a red dot for an error
    anywhere in it; a click opens the section at its top. It replaces the icon rail and
    `core/model/fields.js`. Rules in `core/model/outline.js` (tested). Smoke-tested on WKND:
    names, jump, current row, error dots, with Studio's form and with EW's (below).
  - [x] Outline (page mode): `sc-page-outline`, as EW's page outline (da-live
    `canvas/ew-page-outline`) when the page can't be changed: each record on the page a section
    header, its fields rows with a line of what they show (an image's file name), the
    selection blue, EW's treegrid keyboard. Beyond EW: records fold, and a click selects the
    record or field in the app. Not taken: drag, menus and delete (Studio doesn't restructure
    the app's page). Rules in `core/model/page-outline.js`. Tests 416/416. Smoke-tested on WKND
    (Patagonia landing page): rows, levels, keyboard fold and moves, a click opening the record
    with its field marked.
  - [x] Page: `sc-page-metadata`, as EW's page metadata (da-live `canvas/ew-page-metadata`)
    when the page can't be changed: "Page Metadata", each value of the head the app rendered in
    a read-only nx2 field. Beyond EW: under each value, the fields on the page that show it (a
    click selects one) or "Set by the app"; and when the site has a document at this path, a
    link to open it in the page editor. Not taken: add and delete (a headless app builds its
    head in code). Rules in `core/model/page-metadata.js`. Tests 417/417. Smoke-tested on WKND
    (Patagonia landing page): title, description and robots read-only; the "From" line.
  - [x] Form pane: `sc-form` mounts EW's own form, da-live's `<ew-form-fields>`
    (`blocks/form/views/editor.js`), loaded from da.live as Studio loads nx2, on the record's
    SDK engine (0.9.0), wired as EW's `<ew-form-editor>` wires it (state after every change,
    `nav`, `onSelect`, asset sources, preview origin); saving stays Studio's store. It is the
    form everywhere: record mode, the nested editor, page mode and the Info panel's Metadata.
    Studio's old form (`form.js`), its decorators and their CSS are gone. Studio's fields come
    in through `<sc-form-fields>`, EW's element extended by its renderers (`_renderPrimitive`,
    `_renderArray`); neither SDK 0.9.0 nor EW's form (da-live 1.45.1) ships these:
    - References (`x-reference`): EW's own picker over the site's records of the schemas it
      allows, with Open (the nested editor). EW's picker takes its options once, so it is
      drawn again when the records load.
    - Images and files on the SDK's shared schemas (da-sc-sdk#18, `{ src, alt }`): EW's own
      asset field (da-live#1520), with EW-shaped sources signed in with Studio's token
      (`ui/form/sources.js`): Upload runs EW's uploader over Studio's upload (media bus on
      Helix 6 sites, DA otherwise, as nx2's `uploadMedia`); AEM Assets opens the selector.
      EW's own sources sign in through nx2's IMS, which has no session in Studio's frame.
    - Images in plain URL fields (older models, such as WKND's "Image URL"): EW's same asset
      field, the URL as its value and the alt text field beside it, if any, as its alt.
    - The Outline's jump focuses the field: EW's form scrolls only to a field out of view and
      marks only groups, so on a short record a jump showed nothing.
    - Tags (`x-taxonomy`): the site's taxonomy sheet (in the field's category) as EW's
      switches; a tag the sheet no longer lists stays, so it can be removed.
    - `x-unique`: a warning under the field when another published record of the model holds
      the value (the site's live index). `x-translatable`: a Translatable badge.
    - `"format": "fragment"`: Choose beside EW's text field, the AEM Apps fragment picker.
    - Page mode: a click in the app selects its field in EW's form (scrolled to and marked).
    Smoke-tested: WKND landing page without typing (form, Outline both ways, references and
    Open; nothing saved); a throwaway model and record (`aemxsc/sc-studio-test`, shared Image
    and File): EW's asset field with Upload and AEM Assets, the selector opening on Studio's
    token, cancel, and an upload saved to the record. Limit: a DA upload (`content.da.live`)
    doesn't preview in Studio's frame (neither did Studio's card): its sign-in cookie can't be
    set from there. Tags, Translatable and Choose tested on a throwaway model
    (`aemxsc/sc-studio-test/annotations`) and read-only on hls-structured (drugs/corvanta);
    the uniqueness rule by unit tests (the throwaway has no published records to clash with).
    **Asks for Engineering:**
    - A public way to render a field (by annotation or pointer) in `<ew-form-fields>`,
      instead of overriding `_renderPrimitive`.
    - The `gimme_cookie` endpoints of content.da.live and preview.da.live answer CORS with
      `*`, so an app in EW's frame (another origin) can't sign in to show a site's media;
      allow EW app origins, or offer a token-based preview.
    - da-live#1856 (retry previews that failed before sign-in) and #1855 (the asset widget's
      redesign) are open; Studio picks both up when they ship.
    **After merge (needs the owner's OK):** move WKND's image fields to the shared Image (models,
    records, and the wknd-next app reading `image.src` and resolving `./media_…` against the
    page, as da-sc#21's closing note says).
  - [x] Header: `sc-canvas-header`, the bar over the app or the channel, as EW's canvas header
    (da-live `canvas/ew-canvas-header`): its three groups, nx2 action buttons and segmented
    control, one element for both modes (`mode`). Page mode: back to the site, undo and redo;
    the app's address (as Universal Editor's location: host and path at rest, the scheme as its
    own segment while typing) and Edit | Preview; device, the app in a new tab, Send (slotted)
    and More. Record mode: undo and redo; channel and Draft | Live; the channel in a new tab,
    reload, and the tool panel's toggle (`tools.js` sets `infoOpen`; the bar keeps one line). It
    fires events (`undo`, `navigate`, `mode`, `device`, `tier`…) that `page.js`, `studio.js` and
    `info.js` listen to, instead of reaching for its IDs. Not taken: EW's Layout | Content |
    Split and comments (an app has no document view). Address rules in `core/model/address.js`.
    Tests 425/425. Smoke-tested on WKND in both modes: address focus and rest, Edit | Preview,
    device sizes, More, Draft | Live, reload, the details panel opening and closing.
  - [x] App frame: `sc-tool-panel` (`ui/tool-panel/`), the panel on the right as EW's tool
    panel (da-live `shared/tool-panel`, `da-tool-panel`): its views as tabs in its header, and
    Close; the canvas header's toggle opens it again on the view it last showed (`tools.js`).
    EW's own element moves each view into its shadow root, out of reach of Studio's code and
    styles, so Studio's keeps its views in the page and slots in the active one; EW's pinning,
    tab reordering and Panels picker are left out (Studio's views are few and always shown).
    Page mode, as EW's page editor: the header and the app in the middle, the tool panel the
    whole height on the right with Properties (the form), Outline, Files, Page and Versions.
    Record mode: the Outline stays beside the form (the author finds a field next to it), the
    channel preview in the middle, and Info, Versions and References in the tool panel (they
    were an overlay on the preview). Layouts compared in a mock first; option 1 (mirror EW)
    chosen, with the Outline kept beside the record.
    Tests 424/424. Smoke-tested on WKND in both modes: tabs, Close and the header's reopen,
    the Outline's jump (focus), EW's asset field on WKND's image URL fields.
  - Naming, as Engineering's schema editor: `ui/<view>/<view>.js` and `.css`, the app's prefix
    (`sc-`, as its `se-`; EW's own are `ew-`, nx2's `nx-`), a guarded define.
- [ ] **4. Docs and handoff.** `docs/README.md`, `spec.md`, `recipes.md`, diagrams; gate run;
  `review.md` for the PR.
  - [x] Docs: `docs/README.md` (mental model, rules, one edit and one save), `spec.md`
    (the contracts), `recipes.md`, `diagrams/architecture.svg`, as schema-editor's.
  - [x] Gate run (aem-apps `a2f59e1`): eslint, stylelint, node-test and license PASS on Studio
    at `tools/apps/sc-studio`. The PR also changes two files outside it: the shared SDK bundle
    exports the engine and HTML codecs, and `.eslintrc.js` gets sc-studio's core and Lit blocks.
  - [x] Review findings (`review.md`), fixed: the wiring modules are in `ui/` and `adapters/`; no
    network call is left in `ui/` (listings, sources, AEM admin, the index and media are adapter
    functions with tests); no function in the app is over 50 lines (page mode is `address`,
    `records`, `bridge` and `chrome` around one context; `studio.js` is routing and record-mode
    wiring, with the channel preview in `ui/channel`); the tests mirror the tree; the hosts are
    named once in `core/routes.js`; `studio.css` is the page shell (the rest is in the views).
  - [x] Production-bug and spec reviews run; their findings fixed (AEM Assets' folder,
    Translatable and unique marks on image and tag fields, a failed ping kept for the session, a
    failed check read as "nothing changed").

## Smoke test after each phase (in Experience Workspace)

Open a record; edit a field; undo/redo; each channel previews and follows the draft; page mode
with an app (`?app=`): click to edit, Outline, Browse, Page, Versions; Preview & Publish.
