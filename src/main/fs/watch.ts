import * as fs from 'fs'
import { watch as chokidarWatch, FSWatcher } from 'chokidar'
import { isMarkdown } from './read'
import { canonicalPath } from './identity'
import type { WatchEvent, DocumentChangeEvent } from '../../shared/ipc-contract'

function isRegularFileOnDisk(filePath: string): boolean {
  try {
    const stat = fs.lstatSync(filePath)
    return !stat.isSymbolicLink() && stat.isFile()
  } catch {
    return false
  }
}

function resolveWatchKind(
  eventType: 'add' | 'change' | 'unlink',
  filePath: string,
  isDir: boolean
): 'added' | 'changed' | 'removed' {
  if (eventType === 'add') return 'added'
  if (eventType === 'unlink') {
    return !isDir && isRegularFileOnDisk(filePath) ? 'changed' : 'removed'
  }
  return 'changed'
}

function safeCanonicalPath(filePath: string): string {
  try {
    return canonicalPath(filePath)
  } catch {
    return filePath
  }
}

interface ChangeCallback {
  onWorkspaceChanged(e: WatchEvent): void
  onDocumentChanged(e: DocumentChangeEvent): void
}

export class WorkspaceWatcher {
  private watcher: FSWatcher | null = null
  private watchedDirs = new Set<string>()
  private suppressedPaths = new Map<string, number>()
  private callback: ChangeCallback | null = null

  start(root: string, cb: ChangeCallback): void {
    if (this.watcher) {
      this.stop()
    }

    this.callback = cb
    this.watchedDirs.add(root)

    // Only the root is scanned at startup. Deeper directories are added via
    // addPath() when the tree expands them or a document in them is opened,
    // so opening a large folder does not trigger a full-tree scan.
    this.watcher = chokidarWatch(root, {
      ignoreInitial: true,
      depth: 0,
      followSymlinks: false,
      ignored: ['**/node_modules/**', '**/.git/**', '**/.*']
    })

    const debounced = new Map<string, ReturnType<typeof setTimeout>>()

    const emit = (eventType: 'add' | 'change' | 'unlink', filePath: string, isDir: boolean) => {
      const debounceKey = `${eventType}:${filePath}`
      if (debounced.has(debounceKey)) {
        clearTimeout(debounced.get(debounceKey))
      }

      debounced.set(
        debounceKey,
        setTimeout(() => {
          debounced.delete(debounceKey)

          if (this.isSuppressed(filePath)) {
            return
          }

          const rel = filePath
            .slice(root.length)
            .replace(/^[/\\]/, '')
            .split('\\')
            .join('/')

          if (!isDir && !isMarkdown(filePath)) {
            return
          }

          const kind = resolveWatchKind(eventType, filePath, isDir)

          const cbRef = this.callback
          if (cbRef) {
            cbRef.onWorkspaceChanged({ path: rel, kind, isDirectory: isDir })

            if (!isDir && (kind === 'changed' || kind === 'removed')) {
              cbRef.onDocumentChanged({
                path: rel,
                canonicalPath: safeCanonicalPath(filePath),
                kind
              })
            }
          }
        }, 100)
      )
    }

    this.watcher.on('add', (p: string) => emit('add', p, false))
    this.watcher.on('change', (p: string) => emit('change', p, false))
    this.watcher.on('unlink', (p: string) => emit('unlink', p, false))
    this.watcher.on('addDir', (p: string) => emit('add', p, true))
    this.watcher.on('unlinkDir', (p: string) => emit('unlink', p, true))
  }

  suppress(path: string): void {
    this.suppressedPaths.set(path, Date.now())
  }

  addPath(absolutePath: string): void {
    if (this.watchedDirs.has(absolutePath)) return
    this.watchedDirs.add(absolutePath)
    if (this.watcher) {
      this.watcher.add(absolutePath)
    }
  }

  private isSuppressed(filePath: string): boolean {
    const now = Date.now()
    const norm = (p: string): string => (process.platform === 'win32' ? p.toLowerCase() : p)
    const key = norm(filePath)
    for (const [suppressedRaw, timestamp] of this.suppressedPaths.entries()) {
      if (now - timestamp > 2000) {
        this.suppressedPaths.delete(suppressedRaw)
        continue
      }
      const suppressed = norm(suppressedRaw)
      if (
        key === suppressed ||
        key.startsWith(suppressed + '/') ||
        key.startsWith(suppressed + '\\')
      ) {
        this.suppressedPaths.set(suppressedRaw, now)
        return true
      }
    }
    return false
  }

  stop(): void {
    if (this.watcher) {
      this.watcher.close()
      this.watcher = null
    }
    this.watchedDirs.clear()
    this.suppressedPaths.clear()
    this.callback = null
  }
}
