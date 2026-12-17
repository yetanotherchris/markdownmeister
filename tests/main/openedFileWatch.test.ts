import { describe, it, expect, vi } from 'vitest'
import * as fs from 'fs'
import * as os from 'os'
import * as path from 'path'
import { OpenedFileWatcher } from '../../src/main/fs/openedFileWatch'
import { canonicalPath } from '../../src/main/fs/identity'
import type { DocumentChangeEvent } from '../../src/shared/ipc-contract'

function createTempDir(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'mm-opened-watch-'))
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

describe('OpenedFileWatcher', () => {
  it('reports external modifications to a watched file', async () => {
    const dir = createTempDir()
    const file = path.join(dir, 'standalone.md')
    fs.writeFileSync(file, '# Initial')
    const canonical = canonicalPath(file)
    const watcher = new OpenedFileWatcher()
    const events: DocumentChangeEvent[] = []

    try {
      watcher.start((e) => events.push(e))
      watcher.watch(canonical)
      await delay(300)

      fs.writeFileSync(file, '# Updated externally')

      await vi.waitFor(
        () => {
          expect(
            events.some(
              (e) => e.path === null && e.canonicalPath === canonical && e.kind === 'changed'
            )
          ).toBe(true)
        },
        { timeout: 3000 }
      )
    } finally {
      watcher.stop()
      fs.rmSync(dir, { recursive: true, force: true })
    }
  })

  it('reports external deletion of a watched file', async () => {
    const dir = createTempDir()
    const file = path.join(dir, 'removed.md')
    fs.writeFileSync(file, '# Soon gone')
    const canonical = canonicalPath(file)
    const watcher = new OpenedFileWatcher()
    const events: DocumentChangeEvent[] = []

    try {
      watcher.start((e) => events.push(e))
      watcher.watch(canonical)
      await delay(300)

      fs.rmSync(file)

      await vi.waitFor(
        () => {
          expect(
            events.some(
              (e) => e.path === null && e.canonicalPath === canonical && e.kind === 'removed'
            )
          ).toBe(true)
        },
        { timeout: 3000 }
      )
    } finally {
      watcher.stop()
      fs.rmSync(dir, { recursive: true, force: true })
    }
  })

  it('treats atomic replacement (temp file renamed over target) as changed, not removed', async () => {
    const dir = createTempDir()
    const file = path.join(dir, 'atomic.md')
    const tmp = path.join(dir, 'atomic.md.tmp')
    fs.writeFileSync(file, '# Original')
    const canonical = canonicalPath(file)
    const watcher = new OpenedFileWatcher()
    const events: DocumentChangeEvent[] = []

    try {
      watcher.start((e) => events.push(e))
      watcher.watch(canonical)
      await delay(300)

      fs.writeFileSync(tmp, '# Replaced atomically')
      fs.renameSync(tmp, file)

      await vi.waitFor(
        () => {
          expect(events.some((e) => e.canonicalPath === canonical && e.kind === 'changed')).toBe(
            true
          )
        },
        { timeout: 3000 }
      )
      expect(events.some((e) => e.canonicalPath === canonical && e.kind === 'removed')).toBe(false)
    } finally {
      watcher.stop()
      fs.rmSync(dir, { recursive: true, force: true })
    }
  })

  it('suppresses self-writes and directory-prefix mutations', async () => {
    const dir = createTempDir()
    const sub = path.join(dir, 'sub')
    fs.mkdirSync(sub)
    const file = path.join(sub, 'self.md')
    fs.writeFileSync(file, '# Before')
    const canonical = canonicalPath(file)
    const watcher = new OpenedFileWatcher()
    const events: DocumentChangeEvent[] = []

    try {
      watcher.start((e) => events.push(e))
      watcher.watch(canonical)
      await delay(300)

      watcher.suppress(canonical)
      fs.writeFileSync(file, '# Self saved')
      await delay(400)

      watcher.suppress(canonicalPath(sub))
      fs.rmSync(file)
      await delay(400)

      expect(events).toHaveLength(0)
    } finally {
      watcher.stop()
      fs.rmSync(dir, { recursive: true, force: true })
    }
  })

  it('attaches files queued via watch() before start() is called', async () => {
    const dir = createTempDir()
    const file = path.join(dir, 'queued.md')
    fs.writeFileSync(file, '# Queued')
    const canonical = canonicalPath(file)
    const watcher = new OpenedFileWatcher()
    const events: DocumentChangeEvent[] = []

    try {
      watcher.watch(canonical)
      watcher.start((e) => events.push(e))
      await delay(300)

      fs.writeFileSync(file, '# Queued updated')

      await vi.waitFor(
        () => {
          expect(events.some((e) => e.canonicalPath === canonical && e.kind === 'changed')).toBe(
            true
          )
        },
        { timeout: 3000 }
      )
    } finally {
      watcher.stop()
      fs.rmSync(dir, { recursive: true, force: true })
    }
  })

  it('skips emitting when shouldSkip returns true', async () => {
    const dir = createTempDir()
    const file = path.join(dir, 'in-workspace.md')
    fs.writeFileSync(file, '# Before')
    const canonical = canonicalPath(file)
    const watcher = new OpenedFileWatcher()
    const events: DocumentChangeEvent[] = []

    try {
      watcher.start(
        (e) => events.push(e),
        () => true
      )
      watcher.watch(canonical)
      await delay(300)

      fs.writeFileSync(file, '# After')
      await delay(400)

      expect(events).toHaveLength(0)
    } finally {
      watcher.stop()
      fs.rmSync(dir, { recursive: true, force: true })
    }
  })
})
