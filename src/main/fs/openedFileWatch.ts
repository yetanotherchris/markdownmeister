import * as fs from 'fs'
import { watch as chokidarWatch, FSWatcher } from 'chokidar'
import type { DocumentChangeEvent } from '../../shared/ipc-contract'

function normalizeWatchKey(filePath: string): string {
  return process.platform === 'win32' ? filePath.toLowerCase() : filePath
}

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
    } else {
      this.watcher.add(canonicalPath)
    }
  }

  suppress(filePath: string): void {
    this.suppressedPaths.set(filePath, Date.now())
  }

  stop(): void {
    for (const timer of this.debounced.values()) {
      clearTimeout(timer)
    }
    this.debounced.clear()
    if (this.watcher) {
      this.watcher.close()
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
          eventType === 'unlink' && !fs.existsSync(tracked) ? 'removed' : 'changed'

        this.onChange?.({ path: null, canonicalPath: tracked, kind })
      }, 100)
    )
  }

  private isSuppressed(filePath: string): boolean {
    const now = Date.now()
    const key = normalizeWatchKey(filePath)
    for (const [suppressedRaw, timestamp] of this.suppressedPaths.entries()) {
      if (now - timestamp > 2000) {
        this.suppressedPaths.delete(suppressedRaw)
        continue
      }
      if (key === normalizeWatchKey(suppressedRaw)) {
        this.suppressedPaths.set(suppressedRaw, now)
        return true
      }
    }
    return false
  }
}
