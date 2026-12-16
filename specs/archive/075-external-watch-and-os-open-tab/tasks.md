# Tasks: External File Watching and OS Open New Tab

- [x] T001 Extend `DocumentChangeEvent` and `DesktopApi` (`readOpenedFile`) in `src/shared/ipc-contract.ts` and `src/preload/index.ts`
- [x] T002 Implement `OpenedFileWatcher` in `src/main/fs/openedFileWatch.ts` and atomic-replace handling in `src/main/fs/watch.ts`
- [x] T003 Wire `openedFileWatcher` lifecycle, self-write suppression, and `file:readOpened` handler in `src/main/ipc/handlers/context.ts`, `src/main/ipc/handlers/files.ts`, `src/main/ipc/register.ts`, and `src/main/index.ts`
- [x] T004 Update renderer external-change matching (`App.tsx`, `useDialogQueue.ts`, `state/documents.ts`) and standalone reload (`useDocumentSession.ts`)
- [x] T005 Update `src/renderer/hooks/useOsOpen.ts` to pass `explicitNew = true` for OS file opens
- [x] T006 Add unit tests for `OpenedFileWatcher`, `WorkspaceWatcher` atomic replace, `file:readOpened` allowlist/adversarial checks, and `EXTERNAL_CHANGE` matching
- [x] T007 Add Playwright e2e tests for standalone external file changes (clean auto-reload + dirty prompt) and OS Open With creating a new tab when a clean tab is active
- [x] T008 Run required local checks (`lint`, `typecheck`, `test`, and Playwright e2e suites)
