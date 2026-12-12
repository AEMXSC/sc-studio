# Pick up here

For a coding agent or engineer taking over mid-stream (Claude Code, GitHub Copilot, Antigravity,
Cursor…). Read [AGENTS.md](../AGENTS.md) first for how this repo works and the three kinds of
task. This page is only **where things stand** and **what is next**. It is a snapshot (2026-12-11):
check `git log` and `gh pr list` before trusting it, and update or delete it when it is stale.

## State

- **SC Studio v1 is on `main`** (tag `v1.0.0`; rollback tag `pre-v1-main`). Built on schema-editor's
  layering and EW's own form and nx2 components. What it is built on, what is left for GA and the asks of
  Experience Workspace (EW) engineering: [handoff.md](handoff.md). Every review finding, fixed or open:
  [review.md](review.md).
- **Gate:** lint, stylelint, 516 tests, license check all pass on `main`. Run `npm run lint && npm test`
  before every commit.
- **Test app:** WKND Next (`AEMXSC/wknd-next`, deployed at `https://wknd-next-sc.vercel.app/`), on the
  site `aemxsc/wknd-adventures`. Open a record in SC Editor:
  `https://da.live/app/aemxsc/sc-studio/studio#/aemxsc/wknd-adventures/wknd-next/adventures/lofoten-kayak`.
  Visual editor: `https://da.live/app/aemxsc/sc-studio/studio?app=https://wknd-next-sc.vercel.app/?tier=preview`.
- **Done on 2026-12-11 (all merged):** WKND models and records moved to the shared Image
  (`{ src, alt }`); `kiosk-screen`, `wknd-hero`, `wknd-landing-page` re-saved without the old
  `x-semantic-type: reference`; WKND landing page without the page-builder tools; `bridge.js` shows
  uploaded images and alt text; `AGENTS.md` explains how an app marks and reads images; `setup-site.mjs`
  keeps the data sheet first and lists that move in its dry run.

## Open, in the order I would do them

1. **Let the team test.** The owner's team is exercising `main` in the browser. Fix what they find.
   Not smoke-tested on live `main` after the merge, by choice.
2. **Not exercised in a browser yet:** the nested record rail (a reference's **Open**), the AEM Assets
   selector inside the new dialog, **Replace** on an image, anything that **Sends**, and `setup-site.mjs`'s
   data-first reorder on a real config (first candidate: `aemxsc/omni-zendesk`, dry run first). Details
   under "Not exercised" in [handoff.md](handoff.md).
3. **Alt text** on the 3 hero records and the landing banner is empty (the old models had none). An author
   fills it in the form.
4. **The GA asks of EW engineering** in [handoff.md](handoff.md) (a public field render hook, size hooks, the
   `nx-dialog` close icon, `gimme_cookie` CORS, and the rest). Open items in [review.md](review.md):
   `studio.css` page shell, the model editor's serializer, setup-site script changes, the `channelOrigins`
   quirk (left as is on purpose), desktop-first media queries.
5. **`bridge.js` has no unit tests** (a classic script that runs in customer apps). Worth a small harness.
6. **`aem-psi-check` fails on PRs.** It audits aem.live's own tutorial page, not this repo's code. Not
   investigated.
7. Other open PR: `AEMXSC/wknd-next` #2 (docs case study), not part of this work.

## Rules that are not obvious from the code

- **Say "Experience Workspace"** (EW) in docs and to people; URLs and APIs keep `da`.
- **Demo safety.** Never send, preview, publish, restore a version or re-save a record or model on the
  demo sites (`aemxsc/wknd-adventures`, `aemxsc/frescopa26`, `aemxsc/hls-structured`) without the owner's
  say-so. Dry run first, show it, then apply. Back up what you overwrite (originals of the 2026-12-11
  writes were kept only in the previous agent's local scratch folder).
- **Live demos follow `main`.** Before writing a new data format to a live model or record, check that
  `main` reads it.
- **Tokens.** Never print, log or commit one. `npx github:adobe-rnd/da-auth-helper token` signs in and saves
  `~/.aem/da-token.json`; it expires within hours. Writes to DA and AEM's admin API need both
  `Authorization` and `x-content-source-authorization`.
- **Records are written through the SDK's engine** (`createEngine`, `convertJsonToHtml` from
  `tools/deps/da-sc-sdk`), never by hand-editing their HTML. Models are written the way the Model Editor
  does (`tools/apps/model-editor`), and previewed and published after saving.
- **Surgical changes.** Touch only what the task needs; match the surrounding style; no speculative
  features. Branch off `main`, conventional commits, a PR for each change. Commit and push only when the
  owner asks.
- **`core/` is pure, `adapters/` is the only I/O, `ui/<view>/` is Lit with its own shadow CSS.** Lint
  enforces the layering. Tests mirror the tree under `test/`.
