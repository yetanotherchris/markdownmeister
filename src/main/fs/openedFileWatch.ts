import * as fs from 'fs'
import { watch as chokidarWatch, FSWatcher } from 'chokidar'
import type { DocumentChangeEvent } from '../../shared/ipc-contract'

const DEBOUNCE_MS = 100
const SUPPRESS_WINDOW_MS = 2000

function normalizeWatchKey(filePath: string): string {
  return process.platform === 'win32' ? filePath.toLowerCase() : filePath
}

function isRegularFileOnDisk(filePath: string): boolean {
  try {
    const stat = fs.lstatSync(filePath)
    return !stat.isSymbolicLink() && stat.isFile()
  } catch {
    return false
  }
}

/**
 * Watches opened files outside the active workspace for external changes.
 * Watched paths live for the window lifetime (matching `ctx.openedPaths`) and
 * are released in `stop()` when the window closes.
 */
export class OpenedFileWatcher {
  private watcher: FSWatcher | null = null
  private watchedPaths = new Map<string, string>()
  private suppressedPaths = new Map<string, number>()
  private debounced = new Map<string, ReturnType<typeof setTimeout>>()
  private onChange: ((e: DocumentChangeEvent) => void) | null = null
  private shouldSkip: ((canonicalPath: string) => boolean) | null = null

  start(
    onChange: (e: DocumentChangeEvent) => void,
    shouldSkip?: (canonicalPath: string) => boolean
  ): void {
    this.onChange = onChange
    this.shouldSkip = shouldSkip ?? null
    for (const canonicalPath of this.watchedPaths.values()) {
      this.ensureWatching(canonicalPath)
    }
  }

  watch(canonicalPath: string): void {
    const key = normalizeWatchKey(canonicalPath)
    if (this.watchedPaths.has(key)) return
    this.watchedPaths.set(key, canonicalPath)
    if (this.onChange) {
      this.ensureWatching(canonicalPath)
    }
  }

  private ensureWatching(canonicalPath: string): void {
    if (!this.watcher) {
      this.watcher = chokidarWatch(canonicalPath, {
        ignoreInitial: true,
        followSymlinks: false
      })
      this.watcher.on('add', (p: string) => this.emit('add', p))
      this.watcher.on('change', (p: string) => this.emit('change', p))
      this.watcher.on('unlink', (p: string) => this.emit('unlink', p))
      this.watcher.on('error', () => {
        // Ignore transient OS watcher errors (for example ENOENT/EPERM on deleted targets).
      })
    } else {
      this.watcher.add(canonicalPath)
    }
  }

  suppress(filePath: string): void {
    this.suppressedPaths.set(normalizeWatchKey(filePath), Date.now())
  }

  stop(): void {
    for (const timer of this.debounced.values()) {
      clearTimeout(timer)
    }
    this.debounced.clear()
    if (this.watcher) {
      void this.watcher.close()
      this.watcher = null
    }
    this.watchedPaths.clear()
    this.suppressedPaths.clear()
    this.onChange = null
    this.shouldSkip = null
  }

  private emit(eventType: 'add' | 'change' | 'unlink', filePath: string): void {
    const debounceKey = normalizeWatchKey(filePath)
    const existing = this.debounced.get(debounceKey)
    if (existing) {
      clearTimeout(existing)
    }

    this.debounced.set(
      debounceKey,
      setTimeout(() => {
        this.debounced.delete(debounceKey)

        if (this.isSuppressed(filePath)) {
          return
        }

        const tracked = this.watchedPaths.get(debounceKey)
        if (!tracked) {
          return
        }

        if (this.shouldSkip?.(tracked)) {
          return
        }

        const kind: 'changed' | 'removed' =
          eventType === 'unlink' && !isRegularFileOnDisk(tracked) ? 'removed' : 'changed'

        this.onChange?.({ path: null, canonicalPath: tracked, kind })
      }, DEBOUNCE_MS)
    )
  }

  private isSuppressed(filePath: string): boolean {
    const now = Date.now()
    const key = normalizeWatchKey(filePath)
    for (const [suppressed, timestamp] of this.suppressedPaths.entries()) {
      if (now - timestamp > SUPPRESS_WINDOW_MS) {
        this.suppressedPaths.delete(suppressed)
        continue
      }
      if (
        key === suppressed ||
        key.startsWith(suppressed + '/') ||
        key.startsWith(suppressed + '\\')
      ) {
        this.suppressedPaths.set(suppressed, now)
        return true
      }
    }
    return false
  }
}
