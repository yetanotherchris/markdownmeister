# Implementation Plan: External File Watching and OS Open New Tab

**Branch**: `spec-075-external-watch-and-os-open-tab` | **Date**: 2026-12-16 | **Spec**: [spec.md](spec.md)

## Summary

1. Add a main-process `OpenedFileWatcher` (`src/main/fs/openedFileWatch.ts`) using `chokidar` to watch files opened outside a workspace (or when no workspace is open), with self-write suppression and atomic-replace handling. Also handle atomic-replace (`unlink` while file still exists) in `WorkspaceWatcher`.
2. Extend `DocumentChangeEvent` with nullable `path` and optional `canonicalPath`, and match incoming events in the renderer with `sameFile`.
3. Add a named IPC channel `file:readOpened` (`window.api.readOpenedFile`) validated against `ctx.openedPaths` (matching the `file:writeOpened` security model from spec 069) so `reloadDocument` can reload standalone and out-of-workspace files.
4. Pass `explicitNew = true` in `useOsOpen.ts` when handling `onOsFileOpen` so OS-initiated file opens always open in a new tab when the file is not already open.

## Constitution Check

- **Principle I (Process Isolation)**: All file watching and reading remains in the main process. One named preload method (`readOpenedFile`) is added to `DesktopApi`; no generic invoke escape hatch is introduced.
- **Principle II (Every Path Is Untrusted)**: `file:readOpened` validates the request shape, checks the resolved real path (`canonicalPath`) against `ctx.openedPaths`, and reads through the validated file handle so a symlink or directory entry swapped in before the read cannot expose an unapproved file. Rejected paths return `OUTSIDE_WORKSPACE` with sanitized error messages.
- **Principle III (Never Lose The User's Words)**: Dirty standalone/out-of-workspace documents prompt via `external-changed` before reloading; clean documents reload automatically; removed files prompt via `external-removed` so the user can save a copy.
- **Principle IV (Calm, Predictable Editing)**: OS-opened files no longer clobber a clean active tab; self-writes are suppressed so saving never triggers spurious prompts.
- **Principle V (Test What Can Corrupt Or Escape)**: Unit tests cover `OpenedFileWatcher` (changes, removals, atomic replace, self-write suppression), `WorkspaceWatcher` atomic replace, `file:readOpened` allowlist/IPC-shape/TOCTOU enforcement, and `EXTERNAL_CHANGE` matching. Playwright e2e tests cover external changes on standalone and out-of-workspace files (clean auto-reload, dirty prompt, deletion, self-save) and OS open with a clean active tab.

## Project Structure

- `src/main/fs/openedFileWatch.ts`: New watcher class for opened files outside the active workspace.
- `src/main/fs/watch.ts`: Treat `unlink` when the target still exists on disk as `changed` (atomic replace).
- `src/shared/ipc-contract.ts`: Allow `path: string | null` and optional `canonicalPath?: string` on `DocumentChangeEvent`; add `readOpenedFile` to `DesktopApi`.
- `src/preload/index.ts`: Expose `readOpenedFile` calling `file:readOpened`.
- `src/main/ipc/handlers/context.ts`: Store `openedFileWatcher` in `ctx`, watch files opened via `openFileFromPath`, and provide `isRealPathWithinRoot` for deleted-file-safe containment checks.
- `src/main/ipc/handlers/files.ts`: Add `file:readOpened` handler using handle-validated `readOpenedFile`; suppress `openedFileWatcher` on `file:write`, `file:writeOpened`, and `file:saveDialog`; watch newly saved files on `file:saveDialog` (and their workspace directory when inside the open folder).
- `src/main/ipc/handlers/workspace.ts`: Watch parent directories of any already-opened files that fall inside a newly committed workspace folder.
- `src/main/ipc/register.ts`: Remove and register `file:readOpened`; bind `openedFileWatcher` to the current window.
- `src/main/index.ts`: Stop `openedFileWatcher` when the window closes.
- `src/renderer/App.tsx`, `src/renderer/hooks/useDialogQueue.ts`, `src/renderer/state/documents.ts`: Match external change events with `sameFile`.
- `src/renderer/hooks/useDocumentSession.ts`: Support reloading documents with `path === null` via `window.api.readOpenedFile(doc.canonicalPath)`.
- `src/renderer/hooks/useOsOpen.ts`: Pass `explicitNew = true` to `openFileFromTree`.
