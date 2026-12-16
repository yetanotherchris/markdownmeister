import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import * as fs from 'fs'
import * as os from 'os'
import * as path from 'path'
import type { BrowserWindow, IpcMainInvokeEvent } from 'electron'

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

function handlerFor(channel: string): (event: unknown, payload?: unknown) => unknown {
  const call = [...mocks.handle.mock.calls].reverse().find(([name]) => name === channel)
  if (!call) throw new Error(`channel ${channel} was never registered`)
  return call[1] as (event: unknown, payload?: unknown) => unknown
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

    const result = handlerFor('file:readOpened')(eventFor(window), {
      canonicalPath: file
    }) as { ok: boolean; value: { content: string; path: string | null; canonicalPath?: string } }

    expect(result.ok).toBe(true)
    expect(result.value.content).toBe('# After')
    expect(result.value.path).toBeNull()
    expect(result.value.canonicalPath).toBe(file)
  })

  it('rejects an unauthorized renderer', () => {
    const file = allow(path.join(root, 'note.md'))
    const result = handlerFor('file:readOpened')(eventFor(window, false), {
      canonicalPath: file
    }) as { ok: boolean; code: string; message: string }

    expect(result).toEqual({ ok: false, code: 'IO', message: 'Unauthorized renderer' })
  })

  it('rejects a path that was never opened and scrubs absolute paths', () => {
    const secret = path.join(root, 'secret.md')
    fs.writeFileSync(secret, 'secret')

    const result = handlerFor('file:readOpened')(eventFor(window), {
      canonicalPath: secret
    }) as { ok: boolean; code: string; message: string }

    expect(result.ok).toBe(false)
    expect(result.code).toBe('OUTSIDE_WORKSPACE')
    expect(result.message).toBe('Path is not an opened file')
    expect(result.message).not.toContain(root)
  })

  it('rejects a .. traversal resolving to an unopened file', () => {
    allow(path.join(root, 'note.md'))
    const secret = path.join(root, 'secret.md')
    fs.writeFileSync(secret, 'secret')

    const result = handlerFor('file:readOpened')(eventFor(window), {
      canonicalPath: path.join(root, 'note.md', '..', 'secret.md')
    }) as { ok: boolean; code: string; message: string }

    expect(result.ok).toBe(false)
    expect(result.code).toBe('OUTSIDE_WORKSPACE')
    expect(result.message).not.toContain(root)
  })

  it('rejects a symlink or junction pointing to an unopened file', () => {
    const targetDir = path.join(root, 'secret-dir')
    const secret = path.join(targetDir, 'secret.md')
    fs.mkdirSync(targetDir)
    fs.writeFileSync(secret, 'secret')
    const fileLink = path.join(root, 'link.md')
    let linked = fileLink
    try {
      fs.symlinkSync(secret, fileLink, 'file')
    } catch {
      linked = path.join(root, 'linkdir')
      fs.symlinkSync(targetDir, linked, 'junction')
    }
    allow(path.join(root, 'note.md'))

    const result = handlerFor('file:readOpened')(eventFor(window), {
      canonicalPath: linked
    }) as { ok: boolean; code: string; message: string }

    expect(result.ok).toBe(false)
    expect(result.code).toBe('OUTSIDE_WORKSPACE')
    expect(result.message).not.toContain(root)
  })

  it('returns NOT_FOUND when an allowlisted file was removed', () => {
    const file = allow(path.join(root, 'gone.md'))
    fs.rmSync(file)

    const result = handlerFor('file:readOpened')(eventFor(window), {
      canonicalPath: file
    }) as { ok: boolean; code: string; message: string }

    expect(result.ok).toBe(false)
    expect(result.code).toBe('NOT_FOUND')
    expect(result.message).not.toContain(root)
  })
})
