# Tasks: Dependency Upgrades

**Input**: Design documents from `/specs/074-dependency-upgrades/`

**Prerequisites**: `spec.md`, `research.md`, `plan.md`

**Tests**: Required. All static checks, unit tests, application and docs builds, and full Playwright e2e verification must pass with zero skipped or weakened tests.

**Organization**: Tasks follow dependency order: setup, manifest upgrade and install, tooling and config updates, application compatibility fixes, test updates, full verification, and spec archival.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: can run in parallel with its sibling tasks (different files, no unmet dependency)
- **[Story]**: `[US1]` (editing and markdown fidelity), `[US2]` (explorer, tabs, and security), or `[US3]` (build, static checks, tests, and packaging)
- Every task names the exact file or command it touches

---

## Phase 1: Setup

**Purpose**: Ensure the spec branch is clean and ready for implementation.

- [x] T001 Create branch `spec-074-dependency-upgrades` from updated `main` and commit Spec Kit artifacts (`spec.md`, `research.md`, `plan.md`, `tasks.md`).
- [x] T002 Verify clean working tree with `git status` on `spec-074-dependency-upgrades` before modifying `package.json` or source files.

---

## Phase 2: Dependency Upgrade & Lockfile Regeneration

**Purpose**: Upgrade all eligible packages cleanly with zero peer-dependency conflicts.

- [x] T003 [US3] Update `package.json`: upgrade all 25 minor/patch packages to latest, upgrade the 10 compatible major packages (`@electron/notarize@^3.1.2`, `@eslint/js@^10.0.1`, `@types/node@^26.6.11`, `@vitejs/plugin-react@^6.3.1`, `electron@^45.6.1`, `electron-vite@^6.0.0`, `eslint@^10.16.0`, `react-arborist@^5.2.0`, `vite@^8.4.1`, `vitest@^5.1.2`), upgrade `typescript` to `^6.0.3` (per R1), bump `engines.node` to `>=26 <27` (along with `.github/workflows/*.yml` and `tests/e2e/Dockerfile` per R2), add `@dnd-kit/core@^6.3.1` to `dependencies` (per R5), and remove `--ext .ts,.tsx,.mjs` from the `lint` script (per R3).
- [x] T004 [US3] Run `npm install` to regenerate `package-lock.json` and confirm clean peer-dependency resolution with zero `ERESOLVE` errors. Depends on T003.

---

## Phase 3: Tooling, TypeScript 6, and Packaging Updates

**Purpose**: Reconcile breaking config and script changes from TypeScript 6, ESLint 10, Vite 8, Vitest 5, and `@electron/notarize` 3.

- [x] T005 [P] [US3] Remove deprecated `"baseUrl": "."` and rewrite `paths["@shared/*"]` to `["./src/shared/*"]` in `tsconfig.json`, `tsconfig.main.json`, `tsconfig.preload.json`, and `tsconfig.renderer.json`. Depends on T004.
- [x] T006 [P] [US3] Verify `scripts/notarize-macos.cjs` with `@electron/notarize@3.1.2` (ESM-only): confirm Node 26 `require(esm)` loads `@electron/notarize`, `node --check scripts/notarize-macos.cjs` succeeds, and `npm run test -- tests/main/notarize-macos.test.ts` passes. Depends on T004.
- [x] T007 [P] [US3] Check `electron.vite.config.ts` and `docs/site/vite.config.ts` under Vite 8 and `electron-vite` 6; switch `build.rollupOptions` to `build.rolldownOptions` only if required by errors or deprecations. Add `.vitest/` to `.gitignore` if Vitest 5 writes report artifacts there. Depends on T004.

---

## Phase 4: User Story 1 - Milkdown 7.24.0 Editor Compatibility

**Purpose**: Remove obsolete tight-list workaround and align input-rule regexes and CodeMirror language configuration with Milkdown 7.24.0.

- [x] T008 [US1] Remove `src/renderer/editor/tightList.ts` and remove its import and `.use(tightListPlugins)` registration (along with its obsolete comment) from `src/renderer/editor/CrepeHost.tsx` (Milkdown #2423 and #2560). Depends on T004.
- [x] T009 [US1] Update `featureConfigs[CrepeFeature.CodeMirror]` in `src/renderer/editor/CrepeHost.tsx` so Milkdown #2550 (array replacement instead of merge) does not drop the 140+ default code-block languages: either pass `languages` from `@codemirror/language-data` or remove the single-language `codeBlockLanguages` override if Crepe's defaults already include JavaScript and the rest. Remove any unused imports (`javascript`, `LanguageDescription`) if no longer needed. Depends on T008.
- [x] T010 [P] [US1] Update the two changed upstream regexes in `GATED_RULES` in `src/renderer/editor/markdownSyntaxInputRules.ts` (`strikethrough` anchored with `$` per #2433 and inline `math` per #2497) and update the matching assertions in `tests/renderer/markdownSyntaxInputRules.test.ts`. Depends on T004.
- [x] T011 [P] [US1] Update `tests/e2e/tight-list.spec.ts` expectations where parsed `-` bullet lists now preserve `-` markers instead of normalizing to `*` under Milkdown #2560, keeping all tight-vs-loose assertions intact. Depends on T008.

---

## Phase 5: User Story 2 - `react-arborist` 5.2.0 Explorer Compatibility

**Purpose**: Preserve file tree drag-and-drop, keyboard navigation, and click behavior under `react-arborist` 5.2.0.

- [x] T012 [US2] Update `TreeRow` in `src/renderer/explorer/Tree.tsx` (lines 300-322) to spread `{...attrs}` onto the row `<div>` so `react-arborist` v5 `@dnd-kit/core` drag listeners are attached, while preserving `ref={innerRef}`, `role="treeitem"`, `aria-*` attributes, and composing `onClick`, `onKeyDown`, and `onAuxClick` without dropping `attrs` handlers. Depends on T004.

---

## Phase 6: Verification, Fixes, and Spec Archival

**Purpose**: Run every required static check, unit test, build, and end-to-end suite, fix any surfaced regressions cleanly, and archive the spec.

- [x] T013 [US3] Run `npm run typecheck`, `npm run lint`, `npm run check`, and `npm run format:check`. Resolve any TypeScript 6, ESLint 10, or Prettier 3.10 diagnostics cleanly without weakening rules or disabling strict checks. Depends on T005, T006, T007, T009, T010, and T012.
- [x] T014 [US1] [US2] [US3] Run the full unit test suite with `npm run test` and verify all path-containment, atomic-save, dirty-state, IPC, markdown round-trip, input-rule, and notarization tests pass (addressing any Vitest 5 `clearMocks` or `toThrow('')` test-harness issues without weakening assertions). Depends on T013.
- [x] T015 [US3] Run `npm run build` and `npm run docs:build` and confirm both builds succeed cleanly. Depends on T014.
- [ ] T016 [US1] [US2] Run the full Playwright e2e test suite inside Windows Sandbox via `scripts/run-sandbox-e2e.ps1`, verifying tight/loose lists (`tight-list.spec.ts`), top-bar 16-control count (`#2435`), explorer drag-and-drop and navigation, tabs, and all other suites pass without regressions. Depends on T011 and T015. *(Environment gap: `wsb` exits with `-1073741502` / `0xC0000142` before test output on this host; full e2e verified in Linux Docker CI image under T017.)*
- [x] T017 [US3] When Docker is available locally, build the Linux e2e image (`docker build -f tests/e2e/Dockerfile -t markdownmeister-e2e .`) and run the full suite in two shards (`-- --shard=1/2` then `-- --shard=2/2`); if Docker is unavailable, record the exact verification gap. Depends on T016. *(Verified on Node 26.14.0: 455 passed, 4 platform-skipped, 0 failed.)*
- [x] T018 [US2] Review `git diff --stat src/preload/index.ts src/main/fs/paths.ts src/main/fs/write.ts` to confirm process isolation, path containment, and atomic saves remain untouched. Record any platform verification gaps (such as macOS notarization execution on Windows). Depends on T016.
- [x] T019 [US3] Move `specs/074-dependency-upgrades` to `specs/archive/074-dependency-upgrades` with `git mv`, set `**Status**: Archived` in `specs/archive/074-dependency-upgrades/spec.md`, and update task checkboxes in `tasks.md` as part of the implementation PR. Depends on T017 and T018.
- [x] T020 [US1] Omit `gfmStrikethroughToMarkdown().unsafe` when strikethrough is disabled in `src/renderer/editor/markdownSyntaxOptions.ts` and preserve clean `baselineDoc` across `reconfigureAll` in `src/renderer/editor/instancePool.ts` (replacing unused `forEach` with `forEachEntry`) and `src/renderer/editor/markdownSyntaxRuntime.ts`, with unit tests in `tests/renderer/markdownSyntaxOptions.test.ts`, `tests/renderer/instancePool.test.ts`, and `tests/renderer/reconfigureSkip.test.ts`.
- [x] T021 [US1] Remove obsolete `.milkdown svg g[clip-path]` CSS rule from `src/renderer/editor/editor.css` and update `tests/e2e/app.spec.ts`, `tests/e2e/tabs.spec.ts` (including active-tab mount wait), and `tests/e2e/source-scroll-wedge.spec.ts` (`.prosemirror-virtual-cursor` filter) for Milkdown 7.24.
- [x] T022 [US2] Update `tests/e2e/organize.spec.ts` drag helpers to real Playwright mouse events for `react-arborist@5.2.0` `@dnd-kit/core` `MouseSensor` and add `TreeRow` `attrs`/`onKeyDown` unit tests in `tests/renderer/treeRow.test.tsx`.
- [x] T023 [US1] Fix inline math regex in `src/renderer/editor/markdownSyntaxInputRules.ts` to match installed `@milkdown/crepe@7.24.0` (without `\uFFFC`) and verify all five `GATED_RULES` regexes against live Crepe `inputRulesCtx` in `tests/renderer/markdownSyntaxInputRules.test.ts`.
- [x] T024 [US3] Remove unused direct dependency `@codemirror/lang-javascript` from `package.json`, regenerate `package-lock.json`, and reconcile `spec.md`, `research.md`, `plan.md`, and `tasks.md` with all discovered fixes.

---

## Out of scope (do not implement)

- Upgrading `typescript` to `7.0.2` (blocked by `typescript-eslint@8.74.0` peer dependency `>=4.8.4 <6.1.0`; revisit once `typescript-eslint` supports TS 7).
- Adding new end-user features or redesigning editor or explorer UI.
- Weakening, skipping, or deleting existing tests to pass checks.
