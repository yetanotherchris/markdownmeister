import { isWithinOrEqual } from './workspace'
import { splitFrontmatter, joinFrontmatter } from '../domain/frontmatter'
import { sameFile } from '../domain/fileIdentity'
import type { SourceSeed, VisualRestorePlan } from '../domain/caretSync'
import type { OpenedFile } from '../../shared/ipc-contract'

export function markdownSame(a: string, b: string): boolean {
  const normalize = (s: string) => s.replace(/\r\n/g, '\n')
  const A = normalize(a)
  const B = normalize(b)
  return A === B || A === `${B}\n` || B === `${A}\n`
}

export function editorMatchesContent(live: string, content: string): boolean {
  const L = live.replace(/\r\n/g, '\n')
  const C = content.replace(/\r\n/g, '\n')
  return L === C || L === `${C}\n`
}

export interface DocumentState {
  id: string

  panelId: string
  path: string | null

  canonicalPath?: string
  title: string
  baseline: string

  editorBaseline: string
  content: string

  frontmatter: string
  dirty: boolean
  diskBytes: string | null
  editorState: 'live' | 'evicted'
  cursorOffset: number
  scrollTop: number

  sourceSelectionAnchor: number
  sourceSelectionHead: number
  sourceScrollTop: number
  lastActiveAt: number
  externalState: 'clean' | 'changedOnDisk' | 'deletedOnDisk'
  contentVersion: number
  /** Monotonic user-edit revision used to reject stale save completions. */
  revision?: number

  view: 'formatted' | 'source'

  /** Snapshot of the source context as the source view opened, compared on
   *  the return path to distinguish an untouched caret from a moved one. */
  sourceSeed?: SourceSeed

  /** A mapped visual caret restore awaiting application. Set when leaving
   *  the source view and consumed once by the visual editor. */
  cursorSync?: VisualRestorePlan

  pendingReplacement?: DocumentState
}

export interface EditingSession {
  documents: DocumentState[]
  activeId: string | null
  untitledCounter: number
}

export function createEmpty(counter: number): DocumentState {
  const id = `untitled-${counter}`
  return {
    id,
    panelId: id,
    path: null,
    title: `Untitled-${counter}`,
    baseline: '',
    editorBaseline: '',
    content: '',
    frontmatter: '',
    dirty: false,
    diskBytes: null,
    editorState: 'live',
    cursorOffset: 0,
    scrollTop: 0,
    sourceSelectionAnchor: 0,
    sourceSelectionHead: 0,
    sourceScrollTop: 0,
    lastActiveAt: Date.now(),
    externalState: 'clean',
    contentVersion: 0,
    revision: 0,
    view: 'formatted',
    sourceSeed: { anchor: 0, head: 0, reveal: false, textLength: 0 }
  }
}

export function openFile(opened: {
  path: string | null
  name: string
  content: string
  mtimeMs: number
  size: number
  canonicalPath?: string
  view?: 'formatted' | 'source'
}): DocumentState {
  const path = opened.path
  const id = path || `file-${Date.now()}`
  const { frontmatter, body } = splitFrontmatter(opened.content)
  return {
    id,
    panelId: id,
    path,
    canonicalPath: opened.canonicalPath,
    title: opened.name,
    baseline: opened.content,
    editorBaseline: body,
    content: body,
    frontmatter,
    dirty: false,
    diskBytes: null,
    editorState: 'live',
    cursorOffset: 0,
    scrollTop: 0,
    sourceSelectionAnchor: 0,
    sourceSelectionHead: 0,
    sourceScrollTop: 0,
    lastActiveAt: Date.now(),
    externalState: 'clean',
    contentVersion: 0,
    revision: 0,
    view: opened.view ?? 'formatted',
    sourceSeed: { anchor: 0, head: 0, reveal: false, textLength: opened.content.length }
  }
}

interface OpenExistingPayload {
  value: OpenedFile & { view?: 'formatted' | 'source' }
  mode?: 'replace' | 'new'
}

export type DocumentsAction =
  | {
      type: 'OPEN_NEW'
    }
  | { type: 'OPEN_EXISTING'; payload: OpenExistingPayload }
  | { type: 'COMMIT_STAGED_REPLACEMENT'; payload: { outgoingId: string; incomingId: string } }
  | { type: 'CANCEL_STAGED_REPLACEMENT'; payload: { outgoingId: string; incomingId?: string } }
  | { type: 'ACTIVATE'; payload: { id: string } }
  | { type: 'UPDATE_CONTENT'; payload: { id: string; content: string } }
  | { type: 'CAPTURE_BASELINE'; payload: { id: string; baseline: string } }
  | {
      type: 'SAVE_SUCCESS'
      payload: {
        id: string
        path: string | null
        content: string
        revision?: number
        canonicalPath?: string
        name?: string
      }
    }
  | { type: 'SAVE_FAILED'; payload: { id: string } }
  | { type: 'CLOSE'; payload: { id: string } }
  | { type: 'EVICT'; payload: { id: string } }
  | { type: 'REACTIVATE'; payload: { id: string; cursorOffset: number; scrollTop: number } }
  | {
      type: 'CAPTURE_EDITOR_STATE'
      payload: { id: string; cursorOffset: number; scrollTop: number }
    }
  | {
      type: 'CAPTURE_SOURCE_CONTEXT'
      payload: { id: string; selectionAnchor: number; selectionHead: number; scrollTop: number }
    }
  | { type: 'RELOAD'; payload: { id: string; content: string } }
  | { type: 'UPDATE_PATH'; payload: { id: string; path: string } }
  | { type: 'REROUTE_PATHS'; payload: { fromPath: string; toPath: string } }
  | {
      type: 'EXTERNAL_CHANGE'
      payload: { path: string | null; canonicalPath?: string; kind: 'changed' | 'removed' }
    }
  | { type: 'SET_VIEW'; payload: { id: string; view: 'formatted' | 'source' } }
  | { type: 'REFRESH_FROM_SOURCE'; payload: { id: string; content: string } }
  | {
      type: 'SEED_SOURCE_CONTEXT'
      payload: { id: string; scrollTop: number; seed: SourceSeed }
    }
  | { type: 'PRIME_VISUAL_CARET'; payload: { id: string; blockIndex: number; blockCount: number } }
  | { type: 'CLEAR_VISUAL_CARET'; payload: { id: string } }

export function handleOpenNew(state: EditingSession): EditingSession {
  const counter = state.untitledCounter + 1
  const doc = createEmpty(counter)
  return {
    ...state,
    untitledCounter: counter,
    documents: [...state.documents, doc],
    activeId: doc.id
  }
}

/** An identity match binds the tab to the route it was just reached through.
 *  A missing identity is backfilled, and a different workspace-relative path
 *  replaces the stored one so the next save resolves under the current root.
 *  Content and the remaining edit state are untouched. */
function adoptIncomingRoute(d: DocumentState, value: OpenedFile): DocumentState {
  const next =
    d.canonicalPath || !value.canonicalPath ? d : { ...d, canonicalPath: value.canonicalPath }
  if (next.path === value.path) return next
  return { ...next, path: value.path, title: value.name }
}

function allocateDocumentId(state: EditingSession, preferred: string): string {
  const taken = new Set<string>()
  for (const doc of state.documents) {
    taken.add(doc.id)
    if (doc.pendingReplacement) taken.add(doc.pendingReplacement.id)
  }
  if (!taken.has(preferred)) return preferred
  let suffix = taken.size
  let id = `file-${Date.now()}`
  while (taken.has(id)) {
    suffix += 1
    id = `file-${Date.now()}-${suffix}`
  }
  return id
}

export function handleOpenExisting(state: EditingSession, p: OpenExistingPayload): EditingSession {
  const value = p.value
  const existing = state.documents.find((d) => sameFile(d, value))
  if (existing) {
    if (value.view && existing.view !== value.view) {
      return {
        ...state,
        activeId: existing.id,
        documents: state.documents.map((d) => {
          if (d.id !== existing.id) return d
          const next: DocumentState = adoptIncomingRoute(
            {
              ...d,
              view: value.view!,
              editorState: d.editorState === 'evicted' ? 'live' : d.editorState
            },
            value
          )
          if (value.view === 'source') {
            // The view flipped without a switch-time seed, so the stored
            // context is what the source view opens with and the comparison
            // on return starts from it. A primed restore is stale across a
            // fresh entry and dies here.
            next.cursorSync = undefined
            next.sourceSeed = storedSeed(d)
          }
          return next
        })
      }
    }
    return {
      ...state,
      activeId: existing.id,
      documents: state.documents.map((d) => {
        if (d.id !== existing.id) return d
        return adoptIncomingRoute(
          d.editorState === 'evicted' ? { ...d, editorState: 'live' } : d,
          value
        )
      })
    }
  }
  const opened = openFile(value)
  const id = allocateDocumentId(state, opened.id)
  const doc = id === opened.id ? opened : { ...opened, id, panelId: id }
  if (p.mode === 'replace') {
    const active = state.documents.find((d) => d.id === state.activeId)
    if (active && !active.dirty) {
      return {
        ...state,
        documents: state.documents.map((d) =>
          d.id === active.id ? { ...d, pendingReplacement: { ...doc, panelId: d.panelId } } : d
        )
      }
    }
  }
  return {
    ...state,
    documents: [...state.documents, doc],
    activeId: doc.id
  }
}

export function handleCommitStagedReplacement(
  state: EditingSession,
  payload: { outgoingId: string; incomingId: string }
): EditingSession {
  const outgoing = state.documents.find((d) => d.id === payload.outgoingId)
  const incoming = outgoing?.pendingReplacement
  if (!outgoing || !incoming || incoming.id !== payload.incomingId || outgoing.dirty) return state
  return {
    ...state,
    documents: state.documents.map((d) => (d.id === outgoing.id ? incoming : d)),
    activeId: state.activeId === outgoing.id ? incoming.id : state.activeId
  }
}

export function handleCancelStagedReplacement(
  state: EditingSession,
  payload: { outgoingId: string; incomingId?: string }
): EditingSession {
  return {
    ...state,
    documents: state.documents.map((d) => {
      if (d.id !== payload.outgoingId || !d.pendingReplacement) return d
      if (payload.incomingId && d.pendingReplacement.id !== payload.incomingId) return d
      return { ...d, pendingReplacement: undefined }
    })
  }
}

export function handleActivateDoc(state: EditingSession, id: string): EditingSession {
  const target = state.documents.find((d) => d.id === id)
  if (target) {
    return {
      ...state,
      activeId: id,
      documents: state.documents.map((d) => (d.id === id ? { ...d, lastActiveAt: Date.now() } : d))
    }
  }
  return state
}

export function handleUpdateContent(
  state: EditingSession,
  payload: { id: string; content: string }
): EditingSession {
  const { id, content } = payload
  return {
    ...state,
    documents: state.documents.map((d) =>
      d.id === id
        ? d.view === 'source'
          ? // Spec 021 FR-007: the source textarea holds the FULL file, so every
            (() => {
              const { frontmatter, body } = splitFrontmatter(content)
              return {
                ...d,
                frontmatter,
                content: body,
                dirty: joinFrontmatter(frontmatter, body) !== d.baseline,
                revision: (d.revision ?? 0) + 1,
                lastActiveAt: Date.now()
              }
            })()
          : {
              ...d,
              content,
              dirty: !markdownSame(content, d.editorBaseline),
              revision: (d.revision ?? 0) + 1,
              lastActiveAt: Date.now()
            }
        : d
    )
  }
}

export function handleCaptureBaseline(
  state: EditingSession,
  payload: { id: string; baseline: string }
): EditingSession {
  const { id, baseline } = payload
  return {
    ...state,
    documents: state.documents.map((d) => {
      if (d.id === id) return { ...d, editorBaseline: baseline }
      if (d.pendingReplacement?.id === id) {
        return { ...d, pendingReplacement: { ...d.pendingReplacement, editorBaseline: baseline } }
      }
      return d
    })
  }
}

export function handleSaveSuccess(
  state: EditingSession,
  payload: {
    id: string
    path: string | null
    content: string
    canonicalPath?: string
    name?: string
  }
): EditingSession {
  const { id, path, content, canonicalPath, name } = payload
  const frontmatter = state.documents.find((d) => d.id === id)?.frontmatter ?? ''
  const body = content.startsWith(frontmatter) ? content.slice(frontmatter.length) : content
  return {
    ...state,
    documents: state.documents.map((d) => {
      if (d.id !== id) return d
      const nextPath = path === null ? null : path || d.path
      const nextCanonical = canonicalPath !== undefined ? canonicalPath : d.canonicalPath
      const title = name ? name : nextPath ? nextPath.split('/').pop() || d.title : d.title
      return {
        ...d,
        path: nextPath,
        canonicalPath: nextCanonical,
        title,
        baseline: content,
        editorBaseline: body,
        dirty: joinFrontmatter(d.frontmatter, d.content) !== content,
        externalState: 'clean'
      }
    })
  }
}

export function handleSaveFailed(state: EditingSession): EditingSession {
  return state
}

export function handleCloseDoc(state: EditingSession, id: string): EditingSession {
  const filtered = state.documents.filter((d) => d.id !== id)
  let activeId = state.activeId
  if (state.activeId === id) {
    const idx = state.documents.findIndex((d) => d.id === id)
    if (filtered.length > 0) {
      activeId = filtered[Math.min(idx, filtered.length - 1)].id
    } else {
      activeId = null
    }
  }
  return { ...state, documents: filtered, activeId }
}

export function handleEvict(state: EditingSession, id: string): EditingSession {
  return {
    ...state,
    documents: state.documents.map((d) =>
      d.id === id
        ? {
            ...d,
            editorState: 'evicted',
            // A primed restore is stale across eviction, and the seed must not
            // reveal on a remount that was not preceded by a switch.
            cursorSync: undefined,
            sourceSeed: storedSeed(d)
          }
        : d
    )
  }
}

export function handleReactivate(
  state: EditingSession,
  payload: { id: string; cursorOffset: number; scrollTop: number }
): EditingSession {
  const { id, cursorOffset, scrollTop } = payload
  return {
    ...state,
    documents: state.documents.map((d) =>
      d.id === id ? { ...d, editorState: 'live', cursorOffset, scrollTop } : d
    )
  }
}

export function handleCaptureEditorState(
  state: EditingSession,
  payload: { id: string; cursorOffset: number; scrollTop: number }
): EditingSession {
  const { id, cursorOffset, scrollTop } = payload
  return {
    ...state,
    documents: state.documents.map((d) =>
      d.id === id ? { ...d, cursorOffset, scrollTop, lastActiveAt: Date.now() } : d
    )
  }
}

export function handleCaptureSourceContext(
  state: EditingSession,
  payload: { id: string; selectionAnchor: number; selectionHead: number; scrollTop: number }
): EditingSession {
  const { id, selectionAnchor, selectionHead, scrollTop } = payload
  return {
    ...state,
    documents: state.documents.map((d) =>
      d.id === id
        ? {
            ...d,
            sourceSelectionAnchor: selectionAnchor,
            sourceSelectionHead: selectionHead,
            sourceScrollTop: Math.max(0, scrollTop)
          }
        : d
    )
  }
}

export function handleReload(
  state: EditingSession,
  payload: { id: string; content: string }
): EditingSession {
  const { id, content } = payload
  const { frontmatter, body } = splitFrontmatter(content)
  return {
    ...state,
    documents: state.documents.map((d) =>
      d.id === id
        ? {
            ...d,
            frontmatter,
            content: body,
            baseline: content,
            editorBaseline: body,
            dirty: false,
            externalState: 'clean',
            cursorOffset: 0,
            scrollTop: 0,
            sourceSelectionAnchor: 0,
            sourceSelectionHead: 0,
            sourceScrollTop: 0,
            contentVersion: d.contentVersion + 1,
            revision: (d.revision ?? 0) + 1,
            cursorSync: undefined,
            sourceSeed: {
              anchor: 0,
              head: 0,
              reveal: false,
              textLength: frontmatter.length + body.length
            }
          }
        : d
    )
  }
}

export function handleUpdatePath(
  state: EditingSession,
  payload: { id: string; path: string }
): EditingSession {
  const { id, path } = payload
  return {
    ...state,
    documents: state.documents.map((d) =>
      d.id === id
        ? { ...d, path, canonicalPath: undefined, title: path.split('/').pop() || d.title }
        : d
    )
  }
}

export function handleReroutePaths(
  state: EditingSession,
  payload: { fromPath: string; toPath: string }
): EditingSession {
  const { fromPath, toPath } = payload
  return {
    ...state,
    documents: state.documents.map((d) => {
      if (!d.path) return d
      if (!isWithinOrEqual(d.path, fromPath)) return d
      const suffix = d.path.slice(fromPath.length)
      const newPath = toPath + suffix
      // A rename or move invalidates the old absolute identity. An unchanged
      // path keeps it because the old identity still names the file.
      return {
        ...d,
        path: newPath,
        canonicalPath: newPath === d.path ? d.canonicalPath : undefined,
        title: newPath.split('/').pop() || d.title
      }
    })
  }
}

export function handleExternalChange(
  state: EditingSession,
  payload: { path: string | null; canonicalPath?: string; kind: 'changed' | 'removed' }
): EditingSession {
  const { kind } = payload
  return {
    ...state,
    documents: state.documents.map((d) =>
      sameFile(d, payload)
        ? {
            ...d,
            externalState: kind === 'removed' ? 'deletedOnDisk' : 'changedOnDisk'
          }
        : d
    )
  }
}

export function handleSetView(
  state: EditingSession,
  payload: { id: string; view: 'formatted' | 'source' }
): EditingSession {
  const { id, view } = payload
  const target = state.documents.find((d) => d.id === id)
  if (!target || target.view === view) return state
  return {
    ...state,
    documents: state.documents.map((d) => (d.id === id ? { ...d, view } : d))
  }
}

export function handleSeedSourceContext(
  state: EditingSession,
  payload: { id: string; scrollTop: number; seed: SourceSeed }
): EditingSession {
  const { id, scrollTop, seed } = payload
  return {
    ...state,
    documents: state.documents.map((d) =>
      d.id === id
        ? {
            ...d,
            sourceSelectionAnchor: seed.anchor,
            sourceSelectionHead: seed.head,
            sourceScrollTop: Math.max(0, scrollTop),
            sourceSeed: seed
          }
        : d
    )
  }
}

export function handlePrimeVisualCaret(
  state: EditingSession,
  payload: { id: string; blockIndex: number; blockCount: number }
): EditingSession {
  const { id, blockIndex, blockCount } = payload
  return {
    ...state,
    documents: state.documents.map((d) =>
      d.id === id ? { ...d, cursorSync: { blockIndex, blockCount } } : d
    )
  }
}

export function handleClearVisualCaret(state: EditingSession, id: string): EditingSession {
  return {
    ...state,
    documents: state.documents.map((d) =>
      d.id === id && d.cursorSync !== undefined ? { ...d, cursorSync: undefined } : d
    )
  }
}

/** The seed for a source entry that had no mapping: the source view opens at
 *  the stored context, so the return-path comparison starts from it. */
function storedSeed(d: DocumentState): SourceSeed {
  return {
    anchor: d.sourceSelectionAnchor,
    head: d.sourceSelectionHead,
    reveal: false,
    textLength: d.frontmatter.length + d.content.length
  }
}

export function handleRefreshFromSource(
  state: EditingSession,
  payload: { id: string; content: string }
): EditingSession {
  const { id, content } = payload
  const { frontmatter, body } = splitFrontmatter(content)
  return {
    ...state,
    documents: state.documents.map((d) =>
      d.id === id
        ? {
            ...d,
            frontmatter,
            content: body,
            editorBaseline: body,
            // The stored caret offset and scroll survive the refresh so
            // returning from a source edit restores position (clamped by
            // applyCursorState) instead of resetting to the top.
            contentVersion: d.contentVersion + 1
          }
        : d
    )
  }
}

export function documentsReducer(state: EditingSession, action: DocumentsAction): EditingSession {
  switch (action.type) {
    case 'OPEN_NEW':
      return handleOpenNew(state)
    case 'OPEN_EXISTING':
      return handleOpenExisting(state, action.payload)
    case 'COMMIT_STAGED_REPLACEMENT':
      return handleCommitStagedReplacement(state, action.payload)
    case 'CANCEL_STAGED_REPLACEMENT':
      return handleCancelStagedReplacement(state, action.payload)
    case 'ACTIVATE':
      return handleActivateDoc(state, action.payload.id)
    case 'UPDATE_CONTENT':
      return handleUpdateContent(state, action.payload)
    case 'CAPTURE_BASELINE':
      return handleCaptureBaseline(state, action.payload)
    case 'SAVE_SUCCESS':
      if (action.payload.revision !== undefined) {
        const document = state.documents.find((d) => d.id === action.payload.id)
        if (document && document.revision !== action.payload.revision) return state
      }
      return handleSaveSuccess(state, action.payload)
    case 'SAVE_FAILED':
      return handleSaveFailed(state)
    case 'CLOSE':
      return handleCloseDoc(state, action.payload.id)
    case 'EVICT':
      return handleEvict(state, action.payload.id)
    case 'REACTIVATE':
      return handleReactivate(state, action.payload)
    case 'CAPTURE_EDITOR_STATE':
      return handleCaptureEditorState(state, action.payload)
    case 'CAPTURE_SOURCE_CONTEXT':
      return handleCaptureSourceContext(state, action.payload)
    case 'RELOAD':
      return handleReload(state, action.payload)
    case 'UPDATE_PATH':
      return handleUpdatePath(state, action.payload)
    case 'REROUTE_PATHS':
      return handleReroutePaths(state, action.payload)
    case 'EXTERNAL_CHANGE':
      return handleExternalChange(state, action.payload)
    case 'SET_VIEW':
      return handleSetView(state, action.payload)
    case 'REFRESH_FROM_SOURCE':
      return handleRefreshFromSource(state, action.payload)
    case 'SEED_SOURCE_CONTEXT':
      return handleSeedSourceContext(state, action.payload)
    case 'PRIME_VISUAL_CARET':
      return handlePrimeVisualCaret(state, action.payload)
    case 'CLEAR_VISUAL_CARET':
      return handleClearVisualCaret(state, action.payload.id)
    default:
      return state
  }
}

export function getActiveDocument(state: EditingSession): DocumentState | null {
  return state.documents.find((d) => d.id === state.activeId) || null
}

export function hasDirtyDocuments(state: EditingSession): boolean {
  return state.documents.some((d) => d.dirty)
}

export function getDirtyDocuments(state: EditingSession): DocumentState[] {
  return state.documents.filter((d) => d.dirty)
}

export type CloseDecision = 'prompt' | 'close'

export function planClose(state: EditingSession, id: string): CloseDecision {
  const doc = state.documents.find((d) => d.id === id)
  if (!doc) return 'close'
  return doc.dirty ? 'prompt' : 'close'
}

export type QuitDecision = 'prompt' | 'quit'

export function planQuit(state: EditingSession): QuitDecision {
  return hasDirtyDocuments(state) ? 'prompt' : 'quit'
}
