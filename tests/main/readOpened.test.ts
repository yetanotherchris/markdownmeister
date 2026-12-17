import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import * as fs from 'fs'
import * as os from 'os'
import * as path from 'path'
import type { BrowserWindow, IpcMainInvokeEvent } from 'electron'
import type { OpenedFile, Result } from '../../src/shared/ipc-contract'

const mocks = vi.hoisted(() => ({
  handle: vi.fn(),
  showOpenDialog: vi.fn(),
  showSaveDialog: vi.fn()
}))

vi.mock('electron', () => ({
  app: { getPath: () => os.tmpdir(), getVersion: () => '0.0.0', isPackaged: false },
  ipcMain: { handle: mocks.handle },
  dialog: {
    showOpenDialog: mocks.showOpenDialog,
    showSaveDialog: mocks.showSaveDialog
  },
  shell: { showItemInFolder: vi.fn(), openPath: vi.fn(async () => '') }
}))

import { registerFileHandlers } from '../../src/main/ipc/handlers/files'
import * as readModule from '../../src/main/fs/read'
import { ctx, openFileFromPath } from '../../src/main/ipc/handlers/context'

const APPROVED_URL = 'file:///app/index.html'

function fakeWindow(): BrowserWindow {
  return { webContents: {} } as unknown as BrowserWindow
}

function eventFor(window: BrowserWindow, authorized = true): IpcMainInvokeEvent {
  return {
    sender: authorized ? window.webContents : {},
    senderFrame: { url: APPROVED_URL }
  } as unknown as IpcMainInvokeEvent
}

function invokeReadOpened(event: IpcMainInvokeEvent, payload?: unknown): Result<OpenedFile> {
  const call = [...mocks.handle.mock.calls].reverse().find(([name]) => name === 'file:readOpened')
  if (!call) throw new Error('channel file:readOpened was never registered')
  return (call[1] as (e: unknown, p?: unknown) => Result<OpenedFile>)(event, payload)
}

let window: BrowserWindow
let root: string

beforeEach(() => {
  mocks.handle.mockClear()
  ctx.approvedRendererUrl = APPROVED_URL
  ctx.workspaceRoot = null
  ctx.workspaceState = null
  ctx.openedPaths.clear()
  ctx.openedFileWatcher.stop()
  window = fakeWindow()
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'mm-read-opened-'))
  registerFileHandlers(window, ctx)
})

afterEach(() => {
  ctx.approvedRendererUrl = null
  ctx.workspaceRoot = null
  ctx.workspaceState = null
  ctx.openedPaths.clear()
  ctx.openedFileWatcher.stop()
  fs.rmSync(root, { recursive: true, force: true })
  vi.restoreAllMocks()
})

function allow(file: string, content = 'original'): string {
  fs.mkdirSync(path.dirname(file), { recursive: true })
  fs.writeFileSync(file, content)
  return openFileFromPath(file).canonicalPath!
}

describe('file:readOpened', () => {
  it('re-reads an allowlisted file after external modification', () => {
    const file = allow(path.join(root, 'note.md'), '# Before')
    fs.writeFileSync(file, '# After')

    const result = invokeReadOpened(eventFor(window), { canonicalPath: file })

    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.value.content).toBe('# After')
      expect(result.value.path).toBeNull()
      expect(result.value.canonicalPath).toBe(file)
    }
  })

  it('rejects an unauthorized renderer', () => {
    const file = allow(path.join(root, 'note.md'))
    const result = invokeReadOpened(eventFor(window, false), { canonicalPath: file })

    expect(result).toEqual({ ok: false, code: 'IO', message: 'Unauthorized renderer' })
  })

  it.each([null, undefined, {}, { canonicalPath: 123 }, { canonicalPath: 'a.md', extra: true }])(
    'rejects malformed payload %j',
    (payload) => {
      const result = invokeReadOpened(eventFor(window), payload)
      expect(result.ok).toBe(false)
      if (!result.ok) expect(result.code).toBe('IO')
    }
  )

  it('rejects a path that was never opened and scrubs absolute paths', () => {
    const secret = path.join(root, 'secret.md')
    fs.writeFileSync(secret, 'secret')

    const result = invokeReadOpened(eventFor(window), { canonicalPath: secret })

    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.code).toBe('OUTSIDE_WORKSPACE')
      expect(result.message).toBe('Path is not an opened file')
      expect(result.message).not.toContain(root)
    }
  })

  it('rejects a non-existent unopened path without disclosing existence', () => {
    const missing = path.join(root, 'missing.md')
    const result = invokeReadOpened(eventFor(window), { canonicalPath: missing })

    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.code).toBe('OUTSIDE_WORKSPACE')
      expect(result.message).not.toContain(root)
    }
  })

  it('rejects a .. traversal resolving to an unopened file', () => {
    allow(path.join(root, 'note.md'))
    const secret = path.join(root, 'secret.md')
    fs.writeFileSync(secret, 'secret')

    const result = invokeReadOpened(eventFor(window), {
      canonicalPath: path.join(root, 'note.md', '..', 'secret.md')
    })

    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.code).toBe('OUTSIDE_WORKSPACE')
      expect(result.message).not.toContain(root)
    }
  })

  it('rejects a symlink or junction pointing to an unopened file', () => {
    const targetDir = path.join(root, 'secret-dir')
    const secret = path.join(targetDir, 'secret.md')
    fs.mkdirSync(targetDir)
    fs.writeFileSync(secret, 'secret')
    const fileLink = path.join(root, 'link.md')
    let targetPath = fileLink
    try {
      fs.symlinkSync(secret, fileLink, 'file')
    } catch {
      const linkedDir = path.join(root, 'linkdir')
      fs.symlinkSync(targetDir, linkedDir, 'junction')
      targetPath = path.join(linkedDir, 'secret.md')
    }
    allow(path.join(root, 'note.md'))

    const result = invokeReadOpened(eventFor(window), { canonicalPath: targetPath })

    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.code).toBe('OUTSIDE_WORKSPACE')
      expect(result.message).not.toContain(root)
    }
  })

  it('rejects a symlink after it is retargeted away from the opened file', () => {
    const opened = path.join(root, 'note.md')
    const secret = path.join(root, 'secret.md')
    const link = path.join(root, 'link.md')
    fs.writeFileSync(secret, 'secret')
    allow(opened)
    try {
      fs.symlinkSync(opened, link, 'file')
    } catch {
      return
    }
    fs.rmSync(link)
    fs.symlinkSync(secret, link, 'file')

    const result = invokeReadOpened(eventFor(window), { canonicalPath: link })

    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.code).toBe('OUTSIDE_WORKSPACE')
  })

  it('rejects a directory that replaced an opened file', () => {
    const file = allow(path.join(root, 'note.md'))
    fs.rmSync(file)
    fs.mkdirSync(file)

    const result = invokeReadOpened(eventFor(window), { canonicalPath: file })

    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.code).toBe('IO')
      expect(result.message).not.toContain(root)
    }
  })

  it('returns NOT_FOUND when an allowlisted file was removed', () => {
    const file = allow(path.join(root, 'gone.md'))
    fs.rmSync(file)

    const result = invokeReadOpened(eventFor(window), { canonicalPath: file })

    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.code).toBe('NOT_FOUND')
      expect(result.message).not.toContain(root)
    }
  })

  it('reads the validated handle when the directory entry is swapped during read', () => {
    const file = allow(path.join(root, 'note.md'), '# Original')
    const kept = `${file}.kept`
    const substitute = path.join(root, 'substitute.md')
    fs.writeFileSync(substitute, '# Secret')
    const sizeBefore = ctx.openedPaths.size

    vi.spyOn(readModule.openedReadHandleOps, 'readSync').mockImplementation(
      (fd, buffer, offset, length, position) => {
        if (fs.existsSync(file) && !fs.existsSync(kept)) {
          fs.renameSync(file, kept)
          fs.renameSync(substitute, file)
        }
        return fs.readSync(fd, buffer, offset, length, position)
      }
    )

    const result = invokeReadOpened(eventFor(window), { canonicalPath: file })

    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.value.content).toBe('# Original')
    }
    expect(ctx.openedPaths.size).toBe(sizeBefore)
  })
})
