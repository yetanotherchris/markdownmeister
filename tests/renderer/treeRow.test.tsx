import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import type { NodeApi } from 'react-arborist'
import { TreeRow } from '../../src/renderer/explorer/Tree'
import type { TreeNode } from '../../src/renderer/state/workspace'

function makeNode(overrides: Partial<TreeNode> = {}): NodeApi<TreeNode> {
  const data: TreeNode = {
    id: 'notes/a.md',
    name: 'a.md',
    kind: 'file',
    ...overrides
  }
  return {
    id: data.id,
    data,
    level: 1,
    isSelected: false,
    isOpen: false,
    select: vi.fn(),
    toggle: vi.fn(),
    handleClick: vi.fn()
  } as unknown as NodeApi<TreeNode>
}

let root: Root | null = null
let container: HTMLDivElement | null = null

beforeEach(() => {
  container = document.createElement('div')
  document.body.appendChild(container)
  root = createRoot(container)
})

afterEach(() => {
  if (root) {
    act(() => root!.unmount())
    root = null
  }
  container?.remove()
  container = null
})

describe('TreeRow attrs spreading and handler composition', () => {
  it('spreads attrs (including drag pointer listeners) onto the treeitem container', () => {
    const onMouseDown = vi.fn()
    const node = makeNode()

    act(() => {
      root!.render(
        <TreeRow
          node={node}
          innerRef={vi.fn()}
          attrs={
            {
              style: { top: 28 },
              className: 'custom-row',
              tabIndex: -1,
              'aria-describedby': 'dnd-desc',
              onMouseDown
            } as React.HTMLAttributes<HTMLDivElement>
          }
          onKeyboardMenu={vi.fn()}
          onRenameKey={vi.fn()}
          onDeleteKey={vi.fn()}
          onOpenNewTab={vi.fn()}
          onFileOpen={vi.fn()}
        >
          <span>a.md</span>
        </TreeRow>
      )
    })

    const row = container!.querySelector<HTMLDivElement>('[role="treeitem"]')
    expect(row).not.toBeNull()
    expect(row!.getAttribute('aria-describedby')).toBe('dnd-desc')
    expect(row!.className).toBe('custom-row')

    act(() => {
      row!.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }))
    })
    expect(onMouseDown).toHaveBeenCalledTimes(1)
  })

  it('forwards attrs.onKeyDown and short-circuits F2/Delete when attrs.onKeyDown prevents default', () => {
    const onRenameKey = vi.fn()
    const onDeleteKey = vi.fn()
    const attrsOnKeyDown = vi.fn((e: React.KeyboardEvent<HTMLDivElement>) => {
      if (e.key === 'F2') e.preventDefault()
    })
    const node = makeNode()

    act(() => {
      root!.render(
        <TreeRow
          node={node}
          innerRef={vi.fn()}
          attrs={{
            style: {},
            tabIndex: -1,
            onKeyDown: attrsOnKeyDown
          }}
          onKeyboardMenu={vi.fn()}
          onRenameKey={onRenameKey}
          onDeleteKey={onDeleteKey}
          onOpenNewTab={vi.fn()}
          onFileOpen={vi.fn()}
        >
          <span>a.md</span>
        </TreeRow>
      )
    })

    const row = container!.querySelector<HTMLDivElement>('[role="treeitem"]')!

    act(() => {
      row.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'F2', bubbles: true, cancelable: true })
      )
    })
    expect(attrsOnKeyDown).toHaveBeenCalledTimes(1)
    expect(onRenameKey).not.toHaveBeenCalled()

    act(() => {
      row.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Delete', bubbles: true, cancelable: true })
      )
    })
    expect(attrsOnKeyDown).toHaveBeenCalledTimes(2)
    expect(onDeleteKey).toHaveBeenCalledWith(node.data)
  })
})
