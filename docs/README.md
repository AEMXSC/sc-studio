# SC Studio: developer guide

Read this before changing SC Studio. The [repo README](../README.md) describes what authors
can do and how a site is set up. These pages explain how Studio works.

| Page | Read it when you |
|---|---|
| [pickup.md](pickup.md) | are picking the work up mid-stream: where things stand, what is next, the rules that aren't in the code |
| [handoff.md](handoff.md) | are taking Studio over: what v1 is built on, how it follows EW's specs, what is left for GA |
| [review.md](review.md) | want the gate's review: every finding, and whether it is fixed or open |
| [spec.md](spec.md) | change what Studio reads, writes or sends: records, config sheets, URLs, the bridge |
| [recipes.md](recipes.md) | add a tool panel view, a field annotation, a bridge message or a bus channel |

## Mental model

Studio is an Experience Workspace (EW) app: `studio.html`, framed by
`https://da.live/app/aemxsc/sc-studio/studio`, signed in through EW's SDK
(`https://da.live/nx/utils/sdk.js`). It has two modes.

- **Record mode** (SC Editor): one record. The form (EW's own) and the Outline beside it;
  the record's channels in the middle, each a real app or page showing the draft; Info,
  Versions, Locales (when the record is in one of the site's locations) and References in the
  tool panel on the right.
- **Page mode** (the visual editor): an app page in the middle, made editable by
  `bridge.js`. A click selects a record; its form opens in the tool panel's Properties view,
  beside Outline, Files, Page and Versions.

In both, each open record has one `RecordStore` (`core/session/store.js`).

- The store owns the record through the SC SDK's engine (`createEngine`). The engine holds
  the document, its validation and its storage format; Studio never re-implements them.
- The form is EW's `<ew-form-fields>` (`ui/form/`), on the store's engine. Studio's own
  fields (references, tags, image URLs, fragments) extend it; they are not a second form.
- The store autosaves, keeps undo history, and previews and publishes. It reports on its bus;
  views listen and call the store.

![Architecture: views call one RecordStore per record; the store runs the SC SDK engine, broadcasts on its bus and reaches Experience Workspace and AEM through adapters; drafts go to the channel or app, and bridge.js reports clicks and edits back](diagrams/architecture.svg)

## Rules

1. **`core/` is pure.** No DOM, no network, no Lit; it runs under `node --test`. ESLint fails
   any import from outside `core/` but the bundled SC SDK. A rule that decides *what* Studio
   does (an outline's rows, a URL, a channel's address, an annotation's meaning) belongs here.
2. **The store is the only gateway to a record.** Views call `setField`, `setMetadata`,
   `undo`, `redo`, `publish`, `createVersion` and `close`. They never save or publish
   themselves. (Translate writes another location's copy, never the open record, through the
   repository: `adapters/translate.js`.)
3. **State goes out on the bus** (`core/session/bus.js`). `*State` channels broadcast and
   replay their last value to late subscribers; `*Event` channels reach only those already
   listening.
4. **I/O is injected.** The store receives `repository` (`adapters/record-repository.js`) and
   `createEngine`; tests pass fakes. Only `adapters/` and the root modules that wire views
   talk to EW, AEM's admin API and the Structured Content API.
5. **EW's elements are used, not copied.** The form, its fields and nx2's components load
   from da.live at runtime (`ui/form/ew.js`, `ui/shared/nx.js`, always through `getNx2()`), so
   Studio picks up EW's fixes. Where Studio needs more, it extends EW's element (as
   `<sc-form-fields>` extends `<ew-form-fields>`); views EW has no element for are rebuilt as
   Lit elements in `ui/<view>/`, drawn with EW's markup and S2 styles.
6. **The contracts don't change.** Records, their metadata, the config sheets, Studio's URLs
   and the bridge protocol are read by other apps and by customer apps. See [spec.md](spec.md).
7. **The SC SDK decides what a record is.** Validation, defaults, the HTML storage format and
   the shared schemas (Image, File) are the SDK's. Studio's annotations (`x-reference`,
   `x-taxonomy`, `x-unique`, `x-translatable`, `"format": "fragment"`) only change how a field
   is edited, and what Translate sends; the SDK ignores them.

## One edit, one save

**Edit.** A field changes in EW's form (or in the app, in page mode):

1. The engine applies it and validates the record.
2. The store adds an undo step and queues a save.
3. The bus sends `draftEvent`; Studio posts the draft to the channel (record mode) or the app
   (page mode), which shows it before it is saved.

**Save.** Saves never overlap. A change made during a save waits for it, then saves again.
Each save writes the record's HTML to its source in EW.

**Send.** Preview (and, for Live, Publish) waits for the last save and runs only for a valid
record. It calls AEM's admin API; publishing saves a version first.

## Working on it

```sh
npm test
npm run lint
npm run license:check
```

- **Tests** mirror the tree: `test/core/{model,session}`, `test/core/routes.test.js`, and
  `test/adapters/` with a fake fetch (`test/adapters/helpers/fake-fetch.js`). New logic goes in
  `core/` with a test next to its peers; adapters keep the DOM out, so they run under `node --test`.
- **To try a branch**, push it (AEM Code Sync deploys it), then open
  `https://da.live/app/aemxsc/sc-studio/studio?ref=<branch>` (a `/` in the branch name becomes
  `-`). [eng-handoff.md](eng-handoff.md#test-it) lists the WKND records and app to test on.
- **The SDK** ships as a bundle in `tools/deps/da-sc-sdk`. To move to a new SDK, bump
  `@adobe/da-sc-sdk`, run `npm run build:da-sc-sdk`, commit the bundle and run the tests.
- **The diagram** in `diagrams/` is a hand-written SVG in schema-editor's palette. When the
  architecture changes, update it in the same change.
- **The handoff gate** (`agent-kit-adobe/agents/ew-handoff-gate`) runs aem-apps' own lint,
  tests and license check on Studio placed in that repo.
