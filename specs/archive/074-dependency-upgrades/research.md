# Phase 0 Research: Dependency Upgrades

This document records the compatibility audit and technical decisions behind `plan.md`. Every decision is backed by package metadata from the npm registry and direct inspection of the repository's source and configuration files.

## Outdated Package Inventory

At the start of this effort, 36 direct dependencies in `package.json` are outdated:

- **Minor and patch (25)**: `@codemirror/lang-markdown` (`6.5.2 -> 6.5.3`), `@codemirror/language` (`6.12.4 -> 6.13.1`), `@codemirror/search` (`6.7.1 -> 6.7.3`), `@codemirror/state` (`6.7.1 -> 6.7.6`), `@codemirror/view` (`6.43.9 -> 6.44.2`), `@fontsource/inter` (`5.3.0 -> 5.3.1`), `@milkdown/crepe` (`7.21.3 -> 7.24.0`), `@milkdown/kit` (`7.21.3 -> 7.24.0`), `@playwright/test` (`1.64.1 -> 1.65.2`), `@types/react` (`19.2.18 -> 19.3.3`), `@types/react-dom` (`19.2.4 -> 19.3.0`), `electron-builder` (`26.17.0 -> 26.18.0`), `fast-xml-parser` (`5.11.0 -> 5.12.1`), `lucide-react` (`1.28.0 -> 1.88.0`), `mdast-util-gfm-autolink-literal` (`2.0.1 -> 2.1.2`), `mdast-util-gfm-strikethrough` (`2.0.0 -> 2.0.1`), `mdast-util-gfm-table` (`2.0.0 -> 2.0.1`), `mdast-util-gfm-task-list-item` (`2.0.0 -> 2.0.1`), `micromark-extension-gfm-table` (`2.1.1 -> 2.1.2`), `prettier` (`3.9.6 -> 3.10.2`), `react` (`19.2.8 -> 19.3.1`), `react-dom` (`19.2.8 -> 19.3.1`), `react-resizable-panels` (`4.12.2 -> 4.27.1`), `typescript-eslint` (`8.65.0 -> 8.74.0`), `unist-util-visit` (`5.1.0 -> 5.2.0`).
- **Major (11)**: `@electron/notarize` (`2.5.0 -> 3.1.2`), `@eslint/js` (`9.39.5 -> 10.0.1`), `@types/node` (`22.20.1 -> 26.6.11`, wanted `22.20.7`), `@vitejs/plugin-react` (`4.7.0 -> 6.3.1`), `electron` (`43.8.6 -> 45.6.1`), `electron-vite` (`5.0.0 -> 6.0.0`), `eslint` (`9.39.5 -> 10.16.0`), `react-arborist` (`3.16.0 -> 5.2.0`), `typescript` (`5.9.3 -> 7.0.2`), `vite` (`7.3.6 -> 8.4.1`), `vitest` (`4.1.10 -> 5.1.2`).

## R1. TypeScript 7.0.2 peer-dependency blocker

**Decision**: Upgrade `typescript` to `6.0.3` (the latest 6.x stable release) instead of `7.0.2`. Remove the deprecated `"baseUrl": "."` option from `tsconfig.json`, `tsconfig.main.json`, `tsconfig.preload.json`, and `tsconfig.renderer.json`, and rewrite `paths["@shared/*"]` from `["src/shared/*"]` to `["./src/shared/*"]`.

**Rationale**: `typescript-eslint@8.74.0` (along with `@typescript-eslint/parser` and `@typescript-eslint/eslint-plugin`, including canary `8.74.1-alpha.17`) declares `peerDependencies.typescript: ">=4.8.4 <6.1.0"` because TypeScript 7 (`tsgo`) does not yet expose the JavaScript compiler API that `typescript-eslint` depends on. Installing `typescript@7.0.2` causes `npm install` to fail with `ERESOLVE`. Upgrading to `typescript@6.0.3` advances to the highest compatible major version while keeping `typescript-eslint` functional and strict type checking intact. TypeScript 6 deprecates `baseUrl`, so removing `"baseUrl": "."` and prefixing the `@shared/*` path mapping with `./` keeps all four TypeScript project configs clean.

**Alternatives rejected**:
- Force-install `typescript@7.0.2` with `--legacy-peer-deps`: breaks `typescript-eslint` runtime linting and leaves an unsupported dependency graph.
- Stay on `typescript@5.9.3`: passes up the compatible TypeScript 6.0.3 upgrade unnecessarily.

**Evidence**: Registry peerDependencies for `typescript-eslint@8.74.0` (`>=4.8.4 <6.1.0`). Local configs `tsconfig.json:14-17`, `tsconfig.main.json:16-19`, `tsconfig.preload.json:16-19`, and `tsconfig.renderer.json:17-20`.

## R2. Node.js engine target and `@types/node`

**Decision**: Bump the repository Node.js target to Node 26 (`"engines": { "node": ">=26 <27" }`, `node-version: 26` across `.github/workflows/*.yml`, and `node@26.14.0` in `tests/e2e/Dockerfile`) and upgrade `@types/node` to `^26.6.11`.

**Rationale**: By explicit project decision, the development, CI, and container toolchain moves to Node 26 (`>=26 <27`), aligning `@types/node` (`^26.6.11`) with the declared Node 26 engine range and leaving `typescript@6.0.3` as the sole deferred major upgrade.

**Runtime caveat**: Electron 45 bundles Node 24 internally for the main process runtime, so `src/main/` code must continue to avoid Node 25/26-only runtime APIs that are absent in Node 24. All upgraded packages satisfy `engines.node >=26 <27`.

**Alternatives rejected**:
- Stay on Node 22 and `@types/node@^22.20.7`: superseded by the explicit decision to move the repo toolchain to Node 26.

**Evidence**: `package.json:7-10` (`"node": ">=26 <27"`), `.github/workflows/*.yml`, `tests/e2e/Dockerfile`.

## R3. ESLint 10 and `@eslint/js` 10

**Decision**: Upgrade `eslint` to `^10.16.0`, `@eslint/js` to `^10.0.1`, and `typescript-eslint` to `^8.74.0`. Remove the removed `--ext .ts,.tsx,.mjs` flag from the `lint` script in `package.json` so it runs `eslint .`.

**Rationale**: `typescript-eslint@8.74.0` supports `eslint ^10.0.0`. ESLint 10 removed the legacy `--ext` CLI flag (flat config in `eslint.config.mjs` already determines matched files), so `eslint . --ext .ts,.tsx,.mjs` fails under ESLint 10.

**Evidence**: `package.json:29` (`"lint": "eslint . --ext .ts,.tsx,.mjs"`).

## R4. Vite 8, `electron-vite` 6, Vitest 5, and `@vitejs/plugin-react` 6

**Decision**: Upgrade `vite` to `^8.4.1`, `electron-vite` to `^6.0.0`, `vitest` to `^5.1.2`, and `@vitejs/plugin-react` to `^6.3.1` together.

**Rationale**: All peer dependencies align cleanly: `electron-vite@6.0.0` and `vitest@5.1.2` accept `vite ^8.0.0`, and `@vitejs/plugin-react@6.3.1` requires `vite ^8.0.0`.
- `electron.vite.config.ts` uses `build.rollupOptions` without `manualChunks` objects or `esbuild` options; `electron-vite@6` still accepts `build.rollupOptions` (Vite 8 deprecates it in favor of `build.rolldownOptions`). Keep `build.rollupOptions` unless a deprecation error or warning requires switching to `build.rolldownOptions`.
- `vitest@5.1.2` changes `clearMocks` default to `true`, makes `toThrow('')` match any error, and writes test reports to `.vitest/`. Check whether `.gitignore` should ignore `.vitest/` if generated and verify no existing unit test relies on `clearMocks: false` or empty-string `toThrow('')`.

**Evidence**: Registry peerDependencies for `electron-vite@6.0.0`, `vitest@5.1.2`, and `@vitejs/plugin-react@6.3.1`; local `electron.vite.config.ts`, `vitest.config.ts`, and `docs/site/vite.config.ts`.

## R5. `react-arborist` 5.2.0 and `@dnd-kit/core`

**Decision**: Upgrade `react-arborist` to `^5.2.0`, add its required peer dependency `@dnd-kit/core` (`^6.3.1`) to `dependencies`, and update `TreeRow` in `src/renderer/explorer/Tree.tsx` to spread `attrs` onto the row container while composing local event handlers and ARIA attributes.

**Rationale**: `react-arborist@5.2.0` replaces `react-dnd` with `@dnd-kit/core` (`^6.3.1`, compatible with React 19). Adding `@dnd-kit/core` is justified by the constitution's Technology Constraints because `react-arborist` is the fixed file-tree dependency and requires `@dnd-kit/core` as a peer dependency. In `src/renderer/explorer/Tree.tsx:301-320`, `TreeRow` currently cherry-picks `attrs.style`, `attrs.className`, and `attrs.tabIndex` instead of spreading `{...attrs}`. In `react-arborist` v5, drag-and-drop listeners are attached through `attrs`, so omitting them breaks drag-and-drop. Spreading `{...attrs}` first and composing any overlapping handlers (such as `onKeyDown` or `onClick`) preserves both drag-and-drop and existing keyboard/click behavior. No removed v4 props are used in `Tree.tsx`.

**Evidence**: `src/renderer/explorer/Tree.tsx:300-322`.

## R6. `@electron/notarize` 3.1.2

**Decision**: Upgrade `@electron/notarize` to `^3.1.2` and verify `scripts/notarize-macos.cjs` and `tests/main/notarize-macos.test.ts` against its ESM-only package format.

**Rationale**: `@electron/notarize@3.1.2` is ESM-only (`"type": "module"`, `"exports": "./lib/index.js"`) and supports `notarytool` only. `scripts/notarize-macos.cjs` already passes `notarytool` options (`appleApiKey`, `appleApiKeyId`, `appleApiIssuer`). Node 26 supports `require(esm)` for synchronous ESM graphs, so `require('@electron/notarize')` works as-is without modifying `scripts/notarize-macos.cjs`. `node --check scripts/notarize-macos.cjs`, `node -e "require('./scripts/notarize-macos.cjs')"`, and `tests/main/notarize-macos.test.ts` all pass.

**Evidence**: `scripts/notarize-macos.cjs:1-52`, `tests/main/notarize-macos.test.ts`.

## R7. `electron` 45.6.1

**Decision**: Upgrade `electron` to `^45.6.1`.

**Rationale**: Audit of `src/preload/index.ts` and `src/main/` found no breaking Electron 44/45 API usage (no preload Node shims such as `Buffer` or `setImmediate`, and no affected `clipboard`, `setLoginItemSettings`, `desktopCapturer`, `enableHeapProfiling`, or `setPermissionRequestHandler` calls). Electron 45 drops 32-bit builds and macOS 12; MarkdownMeister ships 64-bit builds only.

**Evidence**: `src/preload/index.ts`, `src/main/`.

## R8. Milkdown 7.21.3 to 7.24.0 (`@milkdown/crepe` and `@milkdown/kit`)

**Decision**: Upgrade `@milkdown/crepe` and `@milkdown/kit` to `^7.24.0` and apply three targeted compatibility updates in `src/renderer/editor/`:

1. **Remove `tightList.ts` and its registration in `CrepeHost.tsx`**: Upstream Milkdown #2423 (7.22.0) changed `spread` on `bullet_list`, `list_item`, and `task_list_item` to a real boolean. Keeping `tightList.ts`'s `node.attrs.spread === 'true'` check would evaluate to `false` for boolean `true` and break loose lists. Additionally, upstream #2560 (7.24.0) preserves parsed list markers (`-`, `*`, `+`), which `fixedBulletListSchema` would overwrite. Remove `src/renderer/editor/tightList.ts`, remove its import and `.use(tightListPlugins)` registration in `src/renderer/editor/CrepeHost.tsx`, and update `tests/e2e/tight-list.spec.ts` expectations where parsed `-` lists now stay `-` rather than normalizing to `*`.
2. **Update `GATED_RULES` regexes in `src/renderer/editor/markdownSyntaxInputRules.ts` and `tests/renderer/markdownSyntaxInputRules.test.ts`**: Two upstream input-rule regexes changed:
   - `strikethrough` (#2433) is now anchored with `$`: `/(?<![\w:/])(~{1,2})(.+?)\1(?!\w|\/)$/`
   - inline `math` in installed `@milkdown/crepe@7.24.0` (`node_modules/@milkdown/crepe/lib/esm/feature/latex/index.js:352`) is `/\$([^\s$](?:[^$]*[^\s$])?)\$$/` (without `\uFFFC`).
   Table, task-list, and block-math regexes are unchanged. `tests/renderer/markdownSyntaxInputRules.test.ts` verifies all five regexes against a live Milkdown Crepe `inputRulesCtx` so future upstream regex changes fail immediately.
3. **Fix `featureConfigs[CrepeFeature.CodeMirror].languages` in `src/renderer/editor/CrepeHost.tsx` and remove unused `@codemirror/lang-javascript`**: Upstream #2550 changed `featureConfigs` array handling to replace defaults rather than merge them. Removing the single-language `codeBlockLanguages` override lets Crepe use its default `languages` from `@codemirror/language-data` (which already covers JavaScript and 140+ languages). Removing that import left `@codemirror/lang-javascript` unused as a direct dependency in `package.json`, so it is removed from `dependencies`.
4. **Preserve literal tildes and clean baselines across syntax toggles (`markdownSyntaxOptions.ts`, `markdownSyntaxRuntime.ts`, `instancePool.ts`)**: When `options.strikethrough` is `false`, `gfmStrikethroughToMarkdown()` in `mdast-util-gfm-strikethrough@2.0.1` includes an `unsafe` rule for `~` that escapes literal `~~text~~` to `\~\~text\~\~`. Passing `{ handlers: strikethroughToMarkdown.handlers }` when `options.strikethrough` is `false` keeps existing `delete` nodes serializable while leaving literal `~~` unescaped. Additionally, `reconfigureAll` replaces the ProseMirror document via `replaceAll`, which previously invalidated `InstancePool`'s `baselineDoc` for clean documents and caused `planSwitchCapture` to overwrite raw source bytes on view switch. `InstancePool.forEachEntry` (replacing unused `forEach`) lets `reconfigureAll` advance `baselineDoc` to the post-reconfigure doc only when the document was already clean.
5. **Remove obsolete SVG `g[clip-path]` CSS workaround (`editor.css`, `app.spec.ts`, `tabs.spec.ts`)**: Milkdown 7.24 removed all `g[clip-path]` wrappers from list-item and top-bar SVGs. Remove the obsolete `.milkdown svg g[clip-path] { clip-path: none; }` rule from `src/renderer/editor/editor.css` and update `tests/e2e/app.spec.ts` and `tests/e2e/tabs.spec.ts` to verify visible SVG icons render with non-zero bounding boxes (while still guarding that any `g[clip-path]` present has `clipPath === 'none'`).
6. **Filter virtual cursor overlay in `tests/e2e/source-scroll-wedge.spec.ts`**: Milkdown 7.24's `prosemirror-virtual-cursor` inserts `<div contenteditable="false" class="prosemirror-virtual-cursor ...">` as a direct child of `.ProseMirror`, shifting raw `pm.children` indices by 1. `readVisualCaret()` filters out `.prosemirror-virtual-cursor` so `blockIndex` measures real document blocks.
7. **Update explorer drag-and-drop e2e helpers (`tests/e2e/organize.spec.ts`)**: Because `react-arborist@5.2.0` replaced `react-dnd` HTML5 drag events with `@dnd-kit/core` `MouseSensor`, replace synthetic `DragEvent` dispatches in `dragTreeRow` and `dragTreeRowToRoot` with real Playwright mouse drags (`window.mouse.move`, `down`, `move(..., { steps: 10 })`, `up`).
8. **Verify non-conflicting upstream fixes**: `taskBackspace.ts`, `cursorRestore.ts`, and `toolbarLabels.ts` have no conflicts with #2596, #2597, or #2435; top-bar control count stays 16 in e2e.

**Evidence**: `src/renderer/editor/tightList.ts`, `src/renderer/editor/CrepeHost.tsx`, `src/renderer/editor/editor.css`, `src/renderer/editor/markdownSyntaxInputRules.ts`, `src/renderer/editor/markdownSyntaxOptions.ts`, `src/renderer/editor/markdownSyntaxRuntime.ts`, `src/renderer/editor/instancePool.ts`, `tests/renderer/markdownSyntaxInputRules.test.ts`, `tests/renderer/markdownSyntaxOptions.test.ts`, `tests/renderer/instancePool.test.ts`, `tests/renderer/reconfigureSkip.test.ts`, `tests/renderer/treeRow.test.tsx`, `tests/e2e/tight-list.spec.ts`, `tests/e2e/app.spec.ts`, `tests/e2e/tabs.spec.ts`, `tests/e2e/organize.spec.ts`, `tests/e2e/source-scroll-wedge.spec.ts`.

## R9. Remaining 25 minor and patch upgrades

**Decision**: Upgrade all remaining minor and patch dependencies (CodeMirror 6 packages, `@fontsource/inter`, `@playwright/test`, `@types/react`, `@types/react-dom`, `electron-builder`, `fast-xml-parser`, `lucide-react`, `mdast-util-gfm-*`, `micromark-extension-gfm-table`, `prettier`, `react`, `react-dom`, `react-resizable-panels`, `unist-util-visit`) to their latest compatible versions and regenerate `package-lock.json`.

**Rationale**: None of these introduce peer-dependency conflicts with the rest of the stack. `prettier` 3.10.2 may introduce minor formatting differences; run `npm run format:check` after upgrading and verify formatting cleanly.
