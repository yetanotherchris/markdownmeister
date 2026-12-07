import { describe, it, expect, beforeEach } from 'vitest'
import { Crepe, CrepeFeature } from '@milkdown/crepe'
import {
  reconfigureEditor,
  reconfigureAll,
  isReconfigureSuppressed
} from '../../src/renderer/editor/markdownSyntaxRuntime'
import { InstancePool } from '../../src/renderer/editor/instancePool'
import {
  DEFAULT_MARKDOWN_SYNTAX_OPTIONS,
  type MarkdownSyntaxOptions
} from '../../src/renderer/editor/markdownSyntaxOptions'
import { resetOpenPerformanceCounters } from '../../src/renderer/editor/openPerformance'

/**
 * Spec 033 (contract C1): the reconfigure skip guard. A stub whose
 * `editor.action` throws if the skip path attempts a swap. The e2e suite covers
 * the complete reconfiguration path.
 */

const ALL_OFF: MarkdownSyntaxOptions = {
  hardBreaks: false,
  strikethrough: false,
  tables: false,
  taskLists: false,
  math: false,
  autolink: false
}

/** An editor whose action always throws: any attempted parser/serializer swap
 *  or replaceAll fails loudly, so a silent return proves the skip fired. */
function throwingEditor(): Crepe {
  return {
    getMarkdown: () => {
      throw new Error('getMarkdown must not be called on the skip path')
    },
    editor: {
      action: () => {
        throw new Error('editor.action must not run on the skip path')
      }
    }
  } as unknown as Crepe
}

describe('reconfigureEditor skip guard (spec 033, contract C1)', () => {
  beforeEach(() => {
    resetOpenPerformanceCounters()
  })

  it('a freshly mounted editor with default options skips entirely (no parse #2)', () => {
    const editor = throwingEditor()
    expect(() =>
      reconfigureEditor(editor, { ...DEFAULT_MARKDOWN_SYNTAX_OPTIONS }, { sourceMarkdown: '# x\n' })
    ).not.toThrow()
  })

  it('a freshly mounted editor with non-default options attempts the swap', () => {
    const editor = throwingEditor()
    // suppressEmission:false keeps the module-level suppression window clean
    // for the next assertion.
    expect(() =>
      reconfigureEditor(
        editor,
        { ...ALL_OFF },
        { sourceMarkdown: '# x\n', suppressEmission: false }
      )
    ).toThrow(/editor\.action/)
  })

  it('the gate-options update runs even when the skip fires', () => {
    // setMarkdownSyntaxGateOptions is module-global state with no direct
    // getter; its observable effect is covered by the input-rule suites. Here
    // we only assert the skip itself is silent about suppression, the skip
    // path must not touch the emission-suppression window either.
    const editor = throwingEditor()
    reconfigureEditor(editor, { ...DEFAULT_MARKDOWN_SYNTAX_OPTIONS })
    expect(isReconfigureSuppressed()).toBe(false)
  })
})

describe('reconfigureAll baseline preservation', () => {
  async function createMinimalCrepe(
    markdown: string
  ): Promise<{ crepe: Crepe; root: HTMLElement }> {
    const root = document.createElement('div')
    document.body.appendChild(root)
    const crepe = new Crepe({
      root,
      defaultValue: markdown,
      features: {
        [CrepeFeature.Toolbar]: false,
        [CrepeFeature.BlockEdit]: false,
        [CrepeFeature.TopBar]: false,
        [CrepeFeature.CodeMirror]: false,
        [CrepeFeature.ImageBlock]: false,
        [CrepeFeature.LinkTooltip]: false,
        [CrepeFeature.Placeholder]: false,
        [CrepeFeature.Cursor]: false,
        [CrepeFeature.ListItem]: false,
        [CrepeFeature.Latex]: false
      }
    })
    await crepe.create()
    return { crepe, root }
  }

  it('updates baselineDoc for clean docs and leaves dirty and null-baseline docs unchanged', async () => {
    const clean = await createMinimalCrepe('Hello ~~clean~~ world')
    const dirty = await createMinimalCrepe('Hello ~~dirty~~ world')
    const nullBaseline = await createMinimalCrepe('Hello ~~saved~~ world')

    try {
      const pool = new InstancePool()
      pool.register('clean', clean.crepe)
      pool.register('dirty', dirty.crepe)
      pool.register('null-baseline', nullBaseline.crepe)

      const cleanDocBefore = pool.getLiveDoc('clean')
      const staleDirtyBaseline = { stale: true }
      pool.setBaselineDoc('clean', cleanDocBefore)
      pool.setBaselineDoc('dirty', staleDirtyBaseline)
      // null-baseline stays at initial null (same as after clearBaselineDoc).

      reconfigureAll(pool, { ...DEFAULT_MARKDOWN_SYNTAX_OPTIONS, strikethrough: false })

      const cleanDocAfter = pool.getLiveDoc('clean')
      expect(cleanDocAfter).not.toBe(cleanDocBefore)
      expect(pool.getBaselineDoc('clean')).toBe(cleanDocAfter)
      expect(pool.getBaselineDoc('dirty')).toBe(staleDirtyBaseline)
      expect(pool.getBaselineDoc('null-baseline')).toBeNull()
    } finally {
      await clean.crepe.destroy()
      await dirty.crepe.destroy()
      await nullBaseline.crepe.destroy()
      clean.root.remove()
      dirty.root.remove()
      nullBaseline.root.remove()
    }
  })
})
