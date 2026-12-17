import * as fs from 'fs'
import * as path from 'path'
import { resolveDirectory, resolveFile, resolveWithinRoot } from './paths'
import { canonicalPath } from './identity'
import type { DirEntry, OpenedFile, EntryInfo } from '../../shared/ipc-contract'

const MARKDOWN_EXTENSIONS = new Set(['.md', '.markdown'])

export function isMarkdown(filename: string): boolean {
  const ext = path.extname(filename).toLowerCase()
  return MARKDOWN_EXTENSIONS.has(ext)
}

export function readDir(root: string, relativePath: string): DirEntry[] {
  const { resolved } = resolveDirectory(root, relativePath)

  const entries = fs.readdirSync(resolved, { withFileTypes: true })

  const result: DirEntry[] = []

  for (const entry of entries) {
    if (entry.isDirectory()) {
      result.push({
        path: path.posix.join(relativePath || '.', entry.name),
        name: entry.name,
        kind: 'directory'
      })
    } else if (entry.isFile() && isMarkdown(entry.name)) {
      result.push({
        path: path.posix.join(relativePath || '.', entry.name),
        name: entry.name,
        kind: 'file'
      })
    }
  }

  result.sort((a, b) => {
    if (a.kind !== b.kind) return a.kind === 'directory' ? -1 : 1
    return a.name.localeCompare(b.name)
  })

  return result
}

export function readFile(root: string, relativePath: string): OpenedFile {
  const { resolved, relative } = resolveFile(root, relativePath)

  const buffer = fs.readFileSync(resolved)
  const stat = fs.statSync(resolved)

  try {
    const decoder = new TextDecoder('utf-8', { fatal: true })
    decoder.decode(buffer)
  } catch {
    throw Object.assign(new Error('File is not valid UTF-8 text'), { code: 'NOT_TEXT' })
  }

  const content = buffer.toString('utf-8')
  const name = path.basename(relative)

  return {
    path: relative,
    name,
    content,
    mtimeMs: stat.mtimeMs,
    size: stat.size,
    canonicalPath: canonicalPath(resolved)
  }
}

export const openedReadHandleOps = {
  readSync(fd: number, buffer: Buffer, offset: number, length: number, position: number): number {
    return fs.readSync(fd, buffer, offset, length, position)
  }
}

function sameFileStat(opened: fs.Stats, named: fs.Stats): boolean {
  if (opened.ino !== named.ino) return false
  return opened.dev === 0 || named.dev === 0 || opened.dev === named.dev
}

function readHandleBytes(fd: number, size: number): Buffer {
  const data = Buffer.alloc(size)
  let offset = 0
  while (offset < size) {
    const read = openedReadHandleOps.readSync(fd, data, offset, size - offset, offset)
    if (read === 0) break
    offset += read
  }
  return data.subarray(0, offset)
}

/**
 * Re-read an absolute path the caller has already authorized. Reads through
 * the validated handle so a symlink or directory entry swapped in before the
 * read cannot expose an unapproved file.
 */
export function readOpenedFile(absolutePath: string): OpenedFile {
  let fd: number
  try {
    fd = fs.openSync(absolutePath, 'r')
  } catch (e: unknown) {
    const errno = e instanceof Error ? (e as NodeJS.ErrnoException).code : undefined
    if (errno === 'ENOENT') {
      throw Object.assign(new Error('File or directory not found'), { code: 'NOT_FOUND' })
    }
    if (errno === 'EISDIR') {
      throw Object.assign(new Error('Target is not a file'), { code: 'IO' })
    }
    throw e
  }

  try {
    const opened = fs.fstatSync(fd)
    if (!opened.isFile()) {
      throw Object.assign(new Error('Target is not a file'), { code: 'IO' })
    }
    const real = canonicalPath(absolutePath)
    if (real !== absolutePath) {
      throw Object.assign(new Error('Path is not an opened file'), { code: 'OUTSIDE_WORKSPACE' })
    }
    const named = fs.lstatSync(absolutePath)
    if (named.isSymbolicLink() || !sameFileStat(named, opened)) {
      throw Object.assign(new Error('Path is not an opened file'), { code: 'OUTSIDE_WORKSPACE' })
    }

    const buffer = readHandleBytes(fd, opened.size)
    try {
      new TextDecoder('utf-8', { fatal: true }).decode(buffer)
    } catch {
      throw Object.assign(new Error('File is not valid UTF-8 text'), { code: 'NOT_TEXT' })
    }

    return {
      path: null,
      name: path.basename(absolutePath),
      content: buffer.toString('utf-8'),
      mtimeMs: opened.mtimeMs,
      size: opened.size,
      canonicalPath: absolutePath
    }
  } finally {
    fs.closeSync(fd)
  }
}

export function describeEntry(root: string, relativePath: string): EntryInfo {
  const { resolved } = resolveWithinRoot(root, relativePath)
  const stat = fs.statSync(resolved)

  if (!stat.isDirectory()) {
    return { kind: 'file', isEmpty: false, hasHiddenFiles: false }
  }

  const scan = (
    dirPath: string,
    state: { any: boolean; hidden: boolean; error: boolean }
  ): boolean => {
    let entries: fs.Dirent[]
    try {
      entries = fs.readdirSync(dirPath, { withFileTypes: true })
    } catch {
      state.error = true
      return false
    }
    for (const entry of entries) {
      state.any = true
      if (entry.isDirectory()) {
        if (scan(path.join(dirPath, entry.name), state)) return true
      } else if (!(entry.isFile() && isMarkdown(entry.name))) {
        // Anything the tree does not show: non-markdown files, symlinks,
        // sockets, hidden dotfiles.
        state.hidden = true
        return true
      }
    }
    return false
  }

  const state = { any: false, hidden: false, error: false }
  scan(resolved, state)
  return {
    kind: 'directory',
    isEmpty: !state.any && !state.error,
    hasHiddenFiles: state.hidden
  }
}
