/**
 * Vim mode in the dock viewers: the real file preview (source and rendered
 * markdown) and the real diff tab scroll three text lines on j/k and jump
 * to the ends on g g and G through the key gate, pressed into the focused
 * viewer. With the mode off the viewer keeps its own keys.
 */
import { afterEach, beforeEach, describe, expect, it, mock } from 'bun:test'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

mock.module('lucide-react', () => new Proxy({}, { get: () => () => null }))

import { FilePreviewContent } from '@/components/FileViewerPanel'
import { DiffTabView } from '@/components/WorkspacePanel/DiffTabView'
import { installVimModeBindings } from '@/lib/keyboard/vim-bindings'
import { vimFindTargetFor } from '@/lib/keyboard/vim-find-target'
import { queryKeys } from '@/queries/keys'
import { useDisplayPrefsStore } from '@/stores/useDisplayPrefsStore'
import type { WorkspaceFileInfo } from '@/api/types'

const originalFetch = globalThis.fetch
let dispose: (() => void) | null = null

beforeEach(() => {
  useDisplayPrefsStore.setState({ vimMode: true, diffLayout: 'unified' })
  dispose = installVimModeBindings()
})

afterEach(() => {
  dispose?.()
  dispose = null
  useDisplayPrefsStore.setState({ vimMode: false })
  cleanup()
  globalThis.fetch = originalFetch
})

function layOut(el: HTMLElement, { line = 20, height = 1000, viewport = 200, top = 100 } = {}) {
  el.style.lineHeight = `${line}px`
  Object.defineProperty(el, 'scrollHeight', { value: height, configurable: true, writable: true })
  Object.defineProperty(el, 'clientHeight', { value: viewport, configurable: true, writable: true })
  el.scrollTop = top
}

function press(target: EventTarget, key: string, init: KeyboardEventInit = {}) {
  return act(() => {
    const event = new KeyboardEvent('keydown', { key, shiftKey: /^[A-Z]$/.test(key), bubbles: true, cancelable: true, ...init })
    target.dispatchEvent(event)
    return event
  })
}

async function renderFile(file: WorkspaceFileInfo, content: string, mode?: 'rendered' | 'source') {
  globalThis.fetch = mock(async () => new Response(content)) as unknown as typeof fetch
  const view = render(
    <div data-focus-region="dock">
      <FilePreviewContent workspace="/w" file={file} view={mode} />
    </div>,
  )
  await waitFor(() => expect(view.container.querySelector('[data-scroll-capture]')).not.toBeNull())
  return view.container.querySelector<HTMLElement>('[data-scroll-capture]')!
}

describe('Vim mode in the file preview', () => {
  it('scrolls the source viewer on j and k and jumps with g g and G', async () => {
    const text = Array.from({ length: 80 }, (_, i) => `const value${i} = ${i}`).join('\n')
    const file: WorkspaceFileInfo = { path: 'src/big.ts', name: 'big.ts', size: text.length, mtime: 1, mime: 'text/plain' }
    const scroller = await renderFile(file, text)
    layOut(scroller)
    scroller.focus()

    await press(scroller, 'j')
    expect(scroller.scrollTop).toBe(160)
    await press(scroller, 'k')
    expect(scroller.scrollTop).toBe(100)
    await press(scroller, 'g')
    await press(scroller, 'g')
    expect(scroller.scrollTop).toBe(0)
    await press(scroller, 'G')
    expect(scroller.scrollTop).toBe(800)
    // Both ends clamp.
    await press(scroller, 'j')
    expect(scroller.scrollTop).toBe(800)
    await press(scroller, 'g')
    await press(scroller, 'g')
    await press(scroller, 'k')
    expect(scroller.scrollTop).toBe(0)
  })

  it('scrolls a rendered markdown viewer too', async () => {
    const text = `# Heading\n\n${Array.from({ length: 20 }, (_, i) => `Paragraph ${i}.`).join('\n\n')}`
    const file: WorkspaceFileInfo = { path: 'README.md', name: 'README.md', size: text.length, mtime: 1, mime: 'text/markdown' }
    const scroller = await renderFile(file, text, 'rendered')
    layOut(scroller)
    scroller.focus()

    await press(scroller, 'j')
    expect(scroller.scrollTop).toBe(160)
    await press(scroller, 'k')
    expect(scroller.scrollTop).toBe(100)
  })

  it('scrolls a delimited file\'s table on j and k and jumps with g g and G', async () => {
    const text = `a,b\n${Array.from({ length: 80 }, (_, i) => `row${i},${i}`).join('\n')}`
    const file: WorkspaceFileInfo = { path: 'data/big.csv', name: 'big.csv', size: text.length, mtime: 1, mime: 'text/csv' }
    const scroller = await renderFile(file, text, 'rendered')
    expect(scroller.querySelector('[role="table"]')).not.toBeNull()
    layOut(scroller)
    scroller.focus()

    await press(scroller, 'j')
    expect(scroller.scrollTop).toBe(160)
    await press(scroller, 'k')
    expect(scroller.scrollTop).toBe(100)
    await press(scroller, 'g')
    await press(scroller, 'g')
    expect(scroller.scrollTop).toBe(0)
    await press(scroller, 'G')
    expect(scroller.scrollTop).toBe(800)
  })

  it('leaves the viewer keys to the browser with Vim mode off', async () => {
    dispose?.()
    dispose = null
    useDisplayPrefsStore.setState({ vimMode: false })
    const text = Array.from({ length: 80 }, (_, i) => `const value${i} = ${i}`).join('\n')
    const file: WorkspaceFileInfo = { path: 'src/big.ts', name: 'big.ts', size: text.length, mtime: 1, mime: 'text/plain' }
    const scroller = await renderFile(file, text)
    layOut(scroller)
    scroller.focus()

    const event = await press(scroller, 'ArrowDown')
    expect(event.defaultPrevented).toBe(false)
    expect(scroller.scrollTop).toBe(100)
  })

  it('leaves the viewer keys to the browser in a phone layout even when Vim mode is stored on', async () => {
    dispose?.()
    dispose = null
    const realMatchMedia = window.matchMedia
    window.matchMedia = ((query: string) => ({
      matches: query === '(pointer: fine)' || query.includes('max-width'),
      media: query,
      addEventListener() {},
      removeEventListener() {},
    })) as unknown as typeof window.matchMedia
    try {
      dispose = installVimModeBindings()
      const text = Array.from({ length: 80 }, (_, i) => `const value${i} = ${i}`).join('\n')
      const file: WorkspaceFileInfo = { path: 'src/big.ts', name: 'big.ts', size: text.length, mtime: 1, mime: 'text/plain' }
      const scroller = await renderFile(file, text)
      layOut(scroller)
      scroller.focus()

      const event = await press(scroller, 'ArrowDown')
      expect(event.defaultPrevented).toBe(false)
      expect(scroller.scrollTop).toBe(100)
    } finally {
      window.matchMedia = realMatchMedia
    }
  })
})

describe('Vim mode in a table\'s find', () => {
  it('opens on /, gives the table the keys on Enter and on close', async () => {
    const text = 'a,b\nink,1\nink,2\n'
    const file: WorkspaceFileInfo = { path: 'data/f.csv', name: 'f.csv', size: text.length, mtime: 1, mime: 'text/csv' }
    const scroller = await renderFile(file, text, 'rendered')
    expect(scroller.querySelector('[role="table"]')).not.toBeNull()
    // The find target registers in an effect, which can trail the first paint.
    await waitFor(() => expect(vimFindTargetFor('dock')).not.toBeNull())
    scroller.focus()

    await press(scroller, '/')
    const box = await screen.findByRole('searchbox', { name: 'Find in file' })
    await waitFor(() => expect(document.activeElement).toBe(box))
    fireEvent.change(box, { target: { value: 'ink' } })
    await press(box, 'Enter')
    expect(document.activeElement).toBe(scroller)

    await press(scroller, 'n')
    expect(screen.getByRole('status').textContent).toBe('2 of 2')

    box.focus()
    await press(box, 'Escape')
    expect(screen.queryByRole('searchbox', { name: 'Find in file' })).toBeNull()
    expect(document.activeElement).toBe(scroller)
  })
})

describe('Vim mode\'s G in a table that measures its rows as they are drawn', () => {
  const frames = () => act(() => new Promise<void>((done) => setTimeout(done, 150)))

  it('follows the end as it moves, until the next key', async () => {
    const text = `a,b\n${Array.from({ length: 80 }, (_, i) => `row${i},${i}`).join('\n')}`
    const file: WorkspaceFileInfo = { path: 'data/big.csv', name: 'big.csv', size: text.length, mtime: 1, mime: 'text/csv' }
    const scroller = await renderFile(file, text, 'rendered')
    layOut(scroller)
    scroller.focus()

    await press(scroller, 'G')
    Object.defineProperty(scroller, 'scrollHeight', { value: 1040, configurable: true, writable: true })
    await frames()
    expect(scroller.scrollTop).toBe(840)

    await press(scroller, 'G')
    await press(scroller, 'g')
    await press(scroller, 'g')
    await frames()
    expect(scroller.scrollTop).toBe(0)
  })
})

describe('Vim mode in the diff viewer', () => {
  it('scrolls the diff viewer on j and k and jumps with g g and G', async () => {
    const diff = ['diff --git a/a.ts b/a.ts', '--- a/a.ts', '+++ b/a.ts', '@@ -1,2 +1,2 @@', '-old', '+new'].join('\n')
    globalThis.fetch = mock(async () => new Response(
      JSON.stringify({ workspace: '/w', is_git_repo: true, diff }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    )) as unknown as typeof fetch
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    client.setQueryData(queryKeys.coding.changes('/w'), { workspace: '/w', is_git_repo: true, files: [] })
    const { container } = render(
      <div data-focus-region="dock">
        <QueryClientProvider client={client}>
          <DiffTabView workspace="/w" path="a.ts" />
        </QueryClientProvider>
      </div>,
    )
    await waitFor(() => expect(container.textContent).toContain('new'))
    const scroller = container.querySelector<HTMLElement>('[data-scroll-view]')!
    layOut(scroller)
    scroller.focus()

    await press(scroller, 'j')
    expect(scroller.scrollTop).toBe(160)
    await press(scroller, 'k')
    expect(scroller.scrollTop).toBe(100)
    await press(scroller, 'g')
    await press(scroller, 'g')
    expect(scroller.scrollTop).toBe(0)
    await press(scroller, 'G')
    expect(scroller.scrollTop).toBe(800)
    await press(scroller, 'j')
    expect(scroller.scrollTop).toBe(800)
  })
})
