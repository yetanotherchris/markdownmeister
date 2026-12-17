# Feature Specification: External File Watching and OS Open New Tab

**Feature Branch**: `spec-075-external-watch-and-os-open-tab`

**Created**: 2026-12-16

**Status**: Archived

**Input**: User description: "there is a bug where if a file is changed outside of markdownmeister, it doesn't prompt the user to update the copy in their markdownmeister editor. Another bug is if you use openwith on Windows with a file, it re-uses any open tab (rather than opening in a new tab)"

## Clarifications

- **2026-12-16**: For external file changes, standalone and out-of-workspace files follow the same rule as workspace files (spec 001 FR-035 and FR-036): when the open document has no unsaved edits, it reloads automatically without interrupting the user; when it has unsaved edits, the user is prompted to keep their version or reload from disk.
- **2026-12-16**: Opening a file via the operating system (such as Windows Open With) always opens a new tab when that file is not already open, even if the active tab is clean. Opening a file that is already open still activates its existing tab (spec 006 FR-007 and spec 073 FR-001).

## User Scenarios & Testing *(mandatory)*

### User Story 1 - External changes to standalone and out-of-workspace files (Priority: P1)

A writer opens a markdown file without opening a folder, or opens a file located outside the currently open folder (for example through File > Open, Recent Items, Save As, or the operating system's Open With action). Another program modifies or removes that file on disk while it is open in the editor. The editor detects the change just as it does for files inside an open folder: if the document has no unsaved edits, it reloads automatically; if the document has unsaved edits, it prompts the writer to keep their copy or reload from disk; if the file is removed on disk, it informs the writer and lets them save a copy.

**Why this priority**: Writers who open individual files without a folder currently receive no notification or update when another tool modifies the file on disk, risking stale views or accidental overwrites.

**Independent Test**: With no folder open, open a markdown file, make an unsaved edit, and modify the file on disk outside the application. Confirm the external-change confirmation appears and choosing Reload updates the editor with the on-disk content. Repeat with a clean document and confirm it reloads automatically without a prompt.

**Acceptance Scenarios**:

1. **Given** a markdown file is open with no folder open and the document has unsaved edits, **When** another program modifies that file on disk, **Then** the application prompts the user to keep their version or reload from disk, and choosing Reload updates the editor to the new on-disk content.
2. **Given** a markdown file is open with no folder open and the document has no unsaved edits, **When** another program modifies that file on disk, **Then** the application reloads the document automatically with the new on-disk content without interrupting the user.
3. **Given** a folder is open and a markdown file located outside that folder is open in a tab, **When** another program modifies that file on disk, **Then** the application reloads it automatically when clean or prompts when dirty.
4. **Given** a standalone or out-of-workspace file is open, **When** the user saves that document inside the application, **Then** the application's own save does not trigger an external-change reload or prompt.
5. **Given** a standalone or out-of-workspace file is open, **When** another program deletes that file on disk, **Then** the application informs the user that the file was removed and keeps the document content available to save elsewhere.
6. **Given** an open file (inside or outside a folder) is replaced atomically by another program (write temporary file and rename over target), **When** the replacement completes, **Then** the application treats it as a modification rather than a deletion.

---

### User Story 2 - Operating-system file opens always use a new tab (Priority: P1)

A writer already has a clean document open in the application. From the operating system's file browser (such as Windows Open With), they open a different markdown file. The newly chosen file opens in its own new tab, leaving the previously open tab intact.

**Why this priority**: Reusing an existing clean tab when the user invokes Open With from outside the application unexpectedly hides the document they were already viewing.

**Independent Test**: Open a file so one clean tab is active, then invoke an operating-system file open for a second, different file. Confirm two tabs are open, the new file is active, and the first file's tab remains open.

**Acceptance Scenarios**:

1. **Given** one or more tabs are open and the active tab is clean, **When** the user opens a different markdown file via an operating-system open action (such as Windows Open With), **Then** the file opens in a new tab and the previously active tab remains open and unchanged.
2. **Given** the active tab is dirty, **When** the user opens a different markdown file via an operating-system open action, **Then** the file opens in a new tab and the dirty tab remains open and unchanged.
3. **Given** the file opened via the operating system is already open in a tab, **When** the user invokes the operating-system open action for that same file, **Then** its existing tab is activated and no duplicate tab is created.
4. **Given** no tabs are open, **When** the user opens a file via an operating-system open action, **Then** the file opens in a single new tab.

---

### Edge Cases

- A file is opened with no folder open, then its containing folder is opened later: external changes to that file are handled once without duplicate prompts or reloads.
- A file is saved to a new location via Save As outside any open folder: subsequent external edits to the new file are detected, while the Save As write itself does not trigger an external-change event.
- Reloading an external file that is no longer readable fails quietly without clearing unsaved edits or crashing.
- Attempting to reload a path that was never opened by the application or chosen by the user is refused.
- Opening a file from the folder explorer continues to follow the user's configured file-open preference (same-tab or new-tab) without change.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The system MUST detect external modifications and deletions for every open file backed by a path on disk, whether or not a workspace folder is open and whether the file is inside or outside the open folder.
- **FR-002**: When an externally modified file backs a clean document, the system MUST reload its content automatically without prompting.
- **FR-003**: When an externally modified file backs a document with unsaved edits, the system MUST prompt the user to keep their version or reload from disk, and MUST NOT discard either version without a choice.
- **FR-004**: When an open file is deleted externally, the system MUST inform the user and keep the document content available to save elsewhere.
- **FR-005**: The system MUST NOT treat its own saves (including Save and Save As of standalone or out-of-workspace files) as external changes.
- **FR-006**: When another program replaces an open file atomically (such that the file still exists on disk immediately after a temporary removal during replacement), the system MUST treat the event as a modification rather than a removal.
- **FR-007**: Reloading an opened file outside the workspace MUST validate the resolved real path against the set of files opened by the application or chosen by the user, and MUST refuse any other path without disclosing unrelated filesystem locations.
- **FR-008**: Opening a file through an operating-system open action MUST open it in a new tab when that file is not already open, regardless of whether the active tab is clean or dirty.
- **FR-009**: Opening a file through an operating-system open action when that file is already open MUST activate its existing tab without creating a duplicate.
- **FR-010**: Opening files from the folder explorer, File > Open, and Recent Items MUST keep their existing tab-opening behavior.

### Key Entities

- **Standalone opened file**: An open document backed by a file on disk when no workspace folder is open, or whose file lies outside the open workspace folder.
- **External change event**: A notification that a watched file on disk was modified or removed by another program, carrying the identity needed to match either a workspace-relative document or a standalone opened document.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: In 100% of external-change tests for standalone and out-of-workspace files, clean documents reload automatically and dirty documents display the external-change confirmation and reload when confirmed.
- **SC-002**: In 100% of self-save tests for standalone and out-of-workspace files, saving produces zero spurious external-change prompts or reloads.
- **SC-003**: In 100% of adversarial reload tests, requesting a reload of a path not previously opened or chosen by the user is refused with a typed error.
- **SC-004**: In 100% of operating-system open tests with a clean active tab, opening a different file creates a new tab while leaving the existing tab open, and opening an already-open file activates its existing tab.

## Assumptions

- Explorer single-click, double-click, middle-click, File > Open, and Recent Items retain their existing tab-replacement and preference rules; only operating-system file opens change to always open a new tab for non-open files.
- Standalone file reload follows the same main-process allowlist model established for standalone file saves in spec 069.
