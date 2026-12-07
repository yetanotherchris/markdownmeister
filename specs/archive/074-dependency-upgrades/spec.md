# Feature Specification: Dependency Upgrades

**Feature Branch**: `spec-074-dependency-upgrades`

**Created**: 2026-12-07

**Status**: Archived

**Input**: Upgrade all outdated third-party packages in the repository to their latest compatible versions while preserving all existing user-visible behavior, security boundaries, markdown round-trip fidelity, build outputs, and release packaging workflows.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Unchanged editing and markdown round-trip fidelity (Priority: P1)

A writer opens existing markdown documents, edits them in both formatted and source views, uses lists, task lists, tables, frontmatter, search, and formatting controls, and saves their work. After the dependency upgrades, every editing workflow behaves identically to before, and loading, editing, and saving markdown preserves document structure and formatting without silent corruption.

**Why this priority**: Editing and preserving user documents is the core purpose of the application. Upgrading the underlying editor and markdown processing components carries the highest risk of subtle formatting regressions (such as list spacing, feature configuration, or syntax handling) that could alter or corrupt a writer's files.

**Independent Test**: Open representative markdown documents containing headings, tight and loose lists, task lists, tables, code blocks, and frontmatter; edit in both formatted and source views; switch between views; save; and verify that the saved output matches expectations and that all automated markdown round-trip and editor end-to-end tests pass.

**Acceptance Scenarios**:

1. **Given** a document containing both tight lists and loose lists, **When** the writer opens, edits, and saves it in formatted view, **Then** tight lists remain tight, loose lists remain loose, and no unintended blank lines are added or removed.
2. **Given** a document containing task lists, tables, code blocks, frontmatter, and inline formatting, **When** the writer edits in formatted view, toggles to source view and back, and saves, **Then** the saved markdown preserves all constructs without mangling or data loss.
3. **Given** an open document with unsaved edits, **When** the writer uses find and replace, undo and redo, spellcheck, or keyboard shortcuts, **Then** each action works as before without focus loss, unexpected dialogs, or typing lag.

---

### User Story 2 - Unchanged file explorer, tabs, and security boundaries (Priority: P1)

A user opens a folder, navigates and expands directories in the file tree, resizes layout panels, opens multiple files in tabs, renames or deletes files with confirmation, and saves documents inside or outside the workspace. After the dependency upgrades, the explorer tree, tabbed workspace, window shell, process isolation, path containment, and atomic save protections behave identically to before.

**Why this priority**: File tree rendering, desktop shell hosting, and filesystem safety are foundational. Upgrading the tree component or desktop shell must not break navigation, layout persistence, path-containment enforcement, or unsaved-work protection.

**Independent Test**: Run the full path-containment, atomic-save, dirty-state, and tab-management unit tests alongside the explorer, tabs, layout, and file-operation end-to-end suites against the built application.

**Acceptance Scenarios**:

1. **Given** an opened workspace folder with nested subdirectories and markdown files, **When** the user expands folders, selects files, searches the explorer, or resizes the sidebar, **Then** the file tree renders and responds identically to before and layout state persists across restarts.
2. **Given** multiple open tabs with unsaved changes, **When** the user switches tabs, closes a dirty tab, or attempts to quit, **Then** undo history, cursor position, and scroll position are preserved per tab, and closing or quitting with unsaved work still prompts for confirmation.
3. **Given** adversarial or escaping file paths and interrupted save conditions, **When** automated security and persistence tests run, **Then** all path-containment, process-isolation, and atomic-write invariants hold without relaxation.

---

### User Story 3 - Healthy build, static checks, automated tests, and release readiness (Priority: P2)

A maintainer builds the application and documentation site, runs formatting, linting, static type checking, maintainability checks, unit tests, and end-to-end tests, and prepares release packages. After the dependency upgrades, all dependencies are on their latest compatible versions, obsolete local workarounds for upstream bugs are cleaned up or updated, and every verification and packaging workflow succeeds cleanly.

**Why this priority**: Keeping dependencies current reduces security exposure and maintenance drift, but only if the build, test, lint, and packaging pipelines remain reliable and reproducible across supported environments.

**Independent Test**: Execute the full verification pipeline (formatting check, linter, type checker, maintainability check, unit test suite, application build, documentation build, and end-to-end test suite) and validate release packaging and notarization scripts on the target platform.

**Acceptance Scenarios**:

1. **Given** the upgraded dependency set, **When** a maintainer runs the full static verification suite (linting, type checking, formatting, maintainability) and unit test suite, **Then** all checks pass with zero errors and no weakened or skipped tests.
2. **Given** the upgraded dependency set, **When** a maintainer builds the desktop application and documentation site and runs the full end-to-end test suite, **Then** both builds succeed and all end-to-end suites pass without regressions.
3. **Given** a dependency whose latest major version conflicts with the supported runtime version range or with required peer dependencies, **When** the upgrade is planned and applied, **Then** that dependency is pinned to the highest compatible version, the constraint and reason are documented in the upgrade plan and research record, and no broken or unsupported dependency graph is left behind.

---

### Edge Cases

- A dependency's latest major release targets a newer runtime version than the application's declared supported runtime range; it must stay on the highest compatible version for the supported runtime rather than silently drifting out of sync.
- A major upgrade to a core compiler, linter, bundler, or test runner has peer-dependency conflicts with other required packages; any incompatible upgrade must be explicitly evaluated and either reconciled cleanly or deferred with documented evidence.
- Upstream fixes in upgraded dependencies overlap with or change the contract of local workarounds (for example, how list spacing attributes are represented or how editor feature configurations are combined); local code must be updated or retired so existing behavior is preserved.
- Upgraded static analysis or compiler tools surface stricter diagnostics on existing code; those diagnostics must be resolved cleanly without disabling strict type safety or introducing unsafe casts at trust boundaries.
- Upgrading packaging or notarization dependencies changes script options or defaults; release and packaging scripts and their regression tests must be updated and verified.
- Upgrading the desktop shell or browser test runner changes window lifecycle or sandbox execution behavior; end-to-end tests must continue to pass in isolated test environments without loosening assertions.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: Every outdated direct dependency in the project MUST be upgraded to its latest version that is compatible with the declared runtime version range and the rest of the dependency graph.
- **FR-002**: Any dependency that cannot be upgraded to its latest major version due to a runtime version constraint or a hard peer-dependency incompatibility MUST be held at its highest compatible version, with the exact constraint and rationale recorded in the feature's research and plan artifacts.
- **FR-003**: Existing user-visible editing behavior MUST be preserved across all upgrades, including formatted editing, source view switching, tight and loose list handling, task lists, tables, frontmatter, search and replace, spellcheck, keyboard shortcuts, and markdown round-trip fidelity.
- **FR-004**: Local workarounds whose upstream assumptions change or that are superseded by fixes in upgraded dependencies MUST be updated or removed so that they do not break or conflict with the upgraded packages.
- **FR-005**: Existing file explorer, tab management, split-panel layout, window state persistence, and file operation behaviors MUST be preserved without regression.
- **FR-006**: All security and data-safety invariants MUST remain intact: strict process isolation between interface and host, main-process path containment against the workspace root, fixed named inter-process operations, atomic file saves, and confirmation before discarding unsaved edits or deleting files.
- **FR-007**: All build, static-analysis, test, and documentation-site configurations MUST be updated as needed for breaking changes in upgraded tooling without weakening strict type checking, lint enforcement, or test assertions.
- **FR-008**: Release packaging and notarization scripts MUST remain compatible with upgraded packaging dependencies and pass their existing regression tests.
- **FR-009**: No existing test MUST be deleted, weakened, or skipped to accommodate a dependency upgrade.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: All eligible outdated dependencies are upgraded to their latest compatible versions, and any intentionally held major versions are explicitly documented with verifiable compatibility evidence.
- **SC-002**: Static verification (formatting, linting, strict type checking across all project targets, and maintainability checks) passes with zero errors.
- **SC-003**: The full unit test suite passes with zero failures, including all path-containment, atomic-save, dirty-state, markdown round-trip, and packaging regression tests.
- **SC-004**: Both the desktop application build and the documentation site build complete cleanly without errors.
- **SC-005**: The full end-to-end test suite passes against the built desktop application with zero regressions.
- **SC-006**: No security boundary, fixed named inter-process operations, path-validation rule, or unsaved-work protection is weakened or bypassed.
- **SC-007**: No obsolete or broken local workaround remains after upgrading dependencies.

## Clarifications

### Session 2026-12-07

- Q: Should the declared supported runtime version range remain fixed, or be raised to the latest current runtime major so runtime type definitions can also upgrade? -> A: Raise the declared supported runtime version range across project configuration, continuous integration workflows, and test containers as an explicit project-level decision, while preserving compatibility with the desktop shell's bundled runtime.

## Assumptions

- This effort is a maintenance and compatibility upgrade; no new end-user features or visual redesigns are in scope.
- The declared runtime version range was raised by explicit project-level decision (see Clarifications above).
- The technology stack choices recorded in the project constitution remain fixed; upgrades stay within the existing stack rather than replacing libraries.
- Platform-specific packaging steps that require another operating system or external signing credentials remain verified through regression tests and CI, with any local platform verification gap reported explicitly.
