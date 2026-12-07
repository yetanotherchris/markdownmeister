# Implementation Plan: Dependency Upgrades

**Branch**: `spec-074-dependency-upgrades` | **Date**: 2026-12-07 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/074-dependency-upgrades/spec.md`

## Summary

Upgrade all 36 outdated direct dependencies in `package.json` to their latest compatible versions while preserving all existing editor behavior, file tree interaction, markdown round-trip fidelity, security boundaries, build pipelines, and release packaging workflows. One version is intentionally bounded by a verified peer-dependency constraint: `typescript` upgrades to `6.0.3` (instead of `7.0.2`, which is blocked by `typescript-eslint@8.74.0`'s `>=4.8.4 <6.1.0` peer dependency). By explicit project decision, the repository Node.js target bumps to Node 26 (`engines.node: ">=26 <27"`, GitHub Actions `node-version: 26`, and `node@26.14.0` in `tests/e2e/Dockerfile`) and `@types/node` upgrades to `^26.6.11` (noting that Electron 45 bundles Node 24 at runtime, so `src/main/` must avoid Node 25/26-only runtime APIs). Required companion updates include adding `@dnd-kit/core` (`^6.3.1`) for `react-arborist@5.2.0`, spreading `attrs` on `TreeRow` in `src/renderer/explorer/Tree.tsx`, removing the obsolete `src/renderer/editor/tightList.ts` workaround and SVG `g[clip-path]` CSS workaround for Milkdown 7.24.0, updating `markdownSyntaxInputRules.ts` regexes, `markdownSyntaxOptions.ts` disabled-strikethrough escaping, `markdownSyntaxRuntime.ts` clean-baseline preservation, and `CrepeHost.tsx` CodeMirror language configuration, dropping `--ext` from the ESLint 10 `lint` script, removing deprecated `baseUrl` from `tsconfig*.json`, and verifying ESM compatibility in `scripts/notarize-macos.cjs`.

## Technical Context

**Language/Version**: TypeScript 6.0.3 with `strict`, Node.js 26 (`>=26 <27`), Electron 45.6.1 (bundles Node 24 at runtime), React 19.3.1.

**Primary Dependencies**: Electron 45, React 19, `@milkdown/crepe` and `@milkdown/kit` 7.24.0, `react-arborist` 5.2.0 with `@dnd-kit/core` 6.3.1, `react-resizable-panels` 4.27.1, CodeMirror 6, `electron-vite` 6.0.0, Vite 8.4.1, Vitest 5.1.2, ESLint 10.16.0, `typescript-eslint` 8.74.0, Playwright 1.65.2, `electron-builder` 26.18.0, `@electron/notarize` 3.1.2.

**Storage**: Unchanged. The filesystem remains the only persistent store, with atomic writes in main.

**Testing**: Full static checks (`format:check`, `lint`, `typecheck`, `check`), full Vitest 5 unit test suite (`npm run test`), application and docs-site builds (`npm run build`, `npm run docs:build`), and full Playwright e2e suite run in Windows Sandbox (`scripts/run-sandbox-e2e.ps1`) plus Linux Docker e2e if Docker is available.

**Target Platform**: Desktop application on Windows, macOS, and Linux, plus static documentation site.

**Project Type**: Desktop application with main, preload, and renderer processes, plus `docs/site` Vite app and release scripts under `scripts/`.

**Performance Goals**: No regression in typing latency, tab switching, or startup/open performance.

**Constraints**: Preserve all five constitution principles. Do not weaken strict TypeScript settings, ESLint rules, path containment, preload isolation, atomic saves, or any test assertion. Keep `engines.node` on `>=26 <27` and avoid Node 25/26-only runtime APIs in `src/main/` (Electron 45 bundles Node 24).

**Scale/Scope**: Repository-wide dependency upgrade touching `package.json`, `package-lock.json`, TypeScript configs, targeted renderer editor/explorer files, macOS notarization script/test, and affected test expectations.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle or constraint | Gate | How the design satisfies it |
|--------------------------|------|-----------------------------|
| I. Process Isolation Is Absolute | PASS | No change to `BrowserWindow` isolation flags (`contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`) or `src/preload/index.ts`. Electron 45 audit confirmed no preload Node shims or broken APIs. |
| II. Every Path Is Untrusted | PASS | `src/main/fs/paths.ts` and all main-process path containment logic remain untouched. Full path-containment unit tests run after upgrade. |
| III. Never Lose The User's Words | PASS | Atomic write logic, dirty-state tracking, and close/quit confirmation prompts are untouched. Milkdown 7.24.0 tight/loose list handling is verified via round-trip and e2e tests so documents are not silently altered. |
| IV. Calm, Predictable Editing | PASS | Removing obsolete `tightList.ts`, updating `GATED_RULES` regexes, preserving CodeMirror languages, and spreading `attrs` in `TreeRow` keep editing, syntax toggles, code blocks, and tree drag-and-drop working predictably. |
| V. Test What Can Corrupt Or Escape | PASS | All existing path-containment, atomic-save, dirty-state, IPC-contract, and markdown round-trip tests run unchanged (except updating `tests/e2e/tight-list.spec.ts` for upstream list-marker preservation and `tests/renderer/markdownSyntaxInputRules.test.ts` for updated upstream regexes). No test is skipped or weakened. |
| Technology Constraints | PASS | Stack choices remain identical. Strict TypeScript stays enabled across all four project configs. Adding `@dnd-kit/core` is justified as a required peer dependency of `react-arborist@5.2.0` (replacing `react-dnd`). |
| Development Workflow | PASS | Spec, research, plan, and tasks precede implementation on branch `spec-074-dependency-upgrades`. The sole deferred major (`typescript@6.0.3`) and the Node 26 / `@types/node@26.6.11` bump (with Electron 45 Node 24 runtime caveat) are documented in `research.md` and `plan.md`. No principle is violated. |

## Project Structure

### Documentation (this feature)

```text
specs/074-dependency-upgrades/
├── spec.md              # Feature specification (WHAT and WHY only)
├── research.md          # Phase 0 compatibility audit and decisions
├── plan.md              # This file
└── tasks.md             # Ordered, verifiable implementation tasks
```

### Files Modified by Implementation

```text
package.json                                    # Upgraded versions, Node 26 engine, @dnd-kit/core added, @codemirror/lang-javascript removed, lint script updated
package-lock.json                               # Regenerated lockfile
tsconfig.json                                   # Remove baseUrl, update @shared/* path
tsconfig.main.json                              # Remove baseUrl, update @shared/* path
tsconfig.preload.json                           # Remove baseUrl, update @shared/* path
tsconfig.renderer.json                          # Remove baseUrl, update @shared/* path
.github/workflows/*.yml                         # Bump node-version to 26 across all 6 workflows
tests/e2e/Dockerfile                            # Bump container Node runtime to node@26.14.0
scripts/notarize-macos.cjs                      # Verified Node 26 require(esm) with @electron/notarize@3.1.2 (unchanged)
src/renderer/editor/tightList.ts                # Removed (superseded by Milkdown #2423 and #2560)
src/renderer/editor/CrepeHost.tsx               # Remove tightListPlugins; remove single-language CodeMirror override
src/renderer/editor/editor.css                  # Remove obsolete .milkdown svg g[clip-path] CSS workaround
src/renderer/editor/markdownSyntaxInputRules.ts # Update strikethrough (#2433) and inline math regexes
src/renderer/editor/markdownSyntaxOptions.ts    # Omit strikethrough unsafe tilde-escaping when disabled
src/renderer/editor/markdownSyntaxRuntime.ts    # Preserve clean baselineDoc across reconfigureAll
src/renderer/editor/instancePool.ts             # Replace unused forEach with forEachEntry
src/renderer/explorer/Tree.tsx                  # Spread attrs onto TreeRow div and export TreeRow for unit tests
tests/renderer/markdownSyntaxInputRules.test.ts # Update regex expectations and verify against live Crepe inputRulesCtx
tests/renderer/markdownSyntaxOptions.test.ts    # Add regression test for literal ~~ preservation when disabled
tests/renderer/instancePool.test.ts             # Add unit test for forEachEntry
tests/renderer/reconfigureSkip.test.ts          # Add unit test for reconfigureAll baseline preservation
tests/renderer/treeRow.test.tsx                 # Add unit tests for TreeRow attrs spreading and onKeyDown guard
tests/e2e/tight-list.spec.ts                    # Update list-marker expectations for Milkdown #2560
tests/e2e/app.spec.ts                           # Verify visible bullet SVGs without relying on removed g[clip-path]
tests/e2e/tabs.spec.ts                          # Verify visible top-bar SVGs with mount wait on active tab
tests/e2e/organize.spec.ts                      # Use real Playwright mouse drags for react-arborist v5 @dnd-kit/core
tests/e2e/source-scroll-wedge.spec.ts           # Filter .prosemirror-virtual-cursor overlay in readVisualCaret
```

## Implementation Sequence

1. **Baseline**: Confirm clean working tree on `spec-074-dependency-upgrades` and record baseline status.
2. **Dependency manifest and install**: Update `package.json` with all 36 upgraded versions (`typescript` to `^6.0.3`, `@types/node` to `^26.6.11`, remaining 9 majors and 25 minor/patch packages to latest), bump `engines.node` to `>=26 <27`, add `@dnd-kit/core` (`^6.3.1`), remove unused `@codemirror/lang-javascript`, remove `--ext .ts,.tsx,.mjs` from the `lint` script, and run `npm install` to regenerate `package-lock.json` cleanly with zero peer-dependency errors.
3. **TypeScript 6 config migration**: Remove `"baseUrl": "."` and update `paths["@shared/*"]` to `["./src/shared/*"]` in `tsconfig.json`, `tsconfig.main.json`, `tsconfig.preload.json`, and `tsconfig.renderer.json`. Run `npm run typecheck` and fix any strict TypeScript 6 diagnostics.
4. **Milkdown 7.24.0 compatibility**:
   - Remove `src/renderer/editor/tightList.ts` and its import/registration in `src/renderer/editor/CrepeHost.tsx`.
   - Update `CrepeHost.tsx` `featureConfigs[CrepeFeature.CodeMirror]` so all languages remain available under #2550 (using `languages` from `@codemirror/language-data` or removing the single-language override if defaults suffice).
   - Update `GATED_RULES` regexes for strikethrough (#2433) and inline math (#2497) in `src/renderer/editor/markdownSyntaxInputRules.ts` and `tests/renderer/markdownSyntaxInputRules.test.ts`.
   - Update `tests/e2e/tight-list.spec.ts` expectations for preserved `-` list markers (#2560).
5. **`react-arborist` 5.2.0 compatibility**: Update `TreeRow` in `src/renderer/explorer/Tree.tsx` to spread `{...attrs}` onto the row `<div>` while preserving and composing `style`, `className`, `tabIndex`, `role`, `aria-*`, `onClick`, `onKeyDown`, and `onAuxClick`.
6. **`@electron/notarize` 3.1.2 compatibility**: Verify `scripts/notarize-macos.cjs` works with `@electron/notarize@3.1.2` (or update to `await import('@electron/notarize')`) and ensure `node --check scripts/notarize-macos.cjs` and `tests/main/notarize-macos.test.ts` pass.
7. **Static checks and unit tests**: Run `npm run format:check`, `npm run lint`, `npm run typecheck`, `npm run check`, and `npm run test`. Reconcile any ESLint 10, Prettier 3.10, TypeScript 6, or Vitest 5 issues cleanly (and ignore `.vitest/` in `.gitignore` if generated).
8. **Builds and Playwright e2e**: Run `npm run build` and `npm run docs:build`. Run the full Playwright e2e suite in Windows Sandbox via `scripts/run-sandbox-e2e.ps1` (verifying tight/loose lists, top-bar 16-control count, explorer tree drag-and-drop, and all other suites). Run Linux Docker e2e if Docker is available; otherwise record the verification gap.
9. **Archive spec**: Move `specs/074-dependency-upgrades` to `specs/archive/074-dependency-upgrades` with `git mv` and set `**Status**: Archived` in `spec.md` as part of the implementation PR.

## Complexity Tracking

No constitution violations. Adding `@dnd-kit/core` is a required peer dependency of the constitution-mandated `react-arborist` library in v5 (replacing `react-dnd`). No other new dependencies, process boundaries, or preload operations are introduced.
