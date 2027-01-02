/**
 * Vim mode's key-by-area matrix: every key in the one key table against the
 * sidebar, the transcript, the canvas (tab strip, file viewer, diff viewer)
 * and the preview page.
 *
 * A generated test expands VIM_KEY_TABLE against all
 * six areas and fails when a key has no defined result in an area, when a
 * key's result differs from the declared matrix, or when any printable key
 * types outside a text field. Each cell drives the real dispatcher, the real
 * key gate, the real area handlers (sidebar row walker, transcript scroll
 * hook, canvas tab strip, file preview, diff view, preview frame replay) and
 * the real find bars, and reads the observed result back from the DOM and
 * the registered canvas-tab, session and preview targets.
 */
import '@testing-library/jest-dom'
import { afterEach, beforeEach, describe, expect, it, mock } from 'bun:test'
import { useEffect, useRef, useState } from 'react'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

mock.module('lucide-react', () => new Proxy({}, { get: () => () => null }))

import { useAutoFollowScroll } from '@/hooks/useAutoFollowScroll'
import { _resetKeyboardForTests } from '@/lib/keyboard/dispatcher'
import { FRAME_KEYS_NS, useFrameKeys } from '@/lib/keyboard/frames'
import { installVimModeBindings } from '@/lib/keyboard/vim-bindings'
import { setVimCanvasTabActions } from '@/lib/keyboard/vim-canvas-tabs'
import { useVimFindTarget, vimFindTargetFor } from '@/lib/keyboard/vim-find-target'
import { hideVimWriteHint, vimWriteHintElement } from '@/lib/keyboard/vim-hint'
import { VIM_KEY_TABLE, type VimKeyEntry, vimKeyLabel } from '@/lib/keyboard/vim-key-table'
import { pendingVimPrefix, pendingVimPrefixPath, resetVimPrefix } from '@/lib/keyboard/vim-prefix'
import { setSpaceLeaderAfterMove } from '@/lib/keyboard/vim-region-focus'
import { setVimPreviewTarget } from '@/lib/keyboard/vim-preview'
import { setVimSessionActions } from '@/lib/keyboard/vim-sessions'
import { isOverlayOpen } from '@/stores/overlay-state'
import { useDisplayPrefsStore } from '@/stores/useDisplayPrefsStore'
import { useLayoutStore } from '@/stores/useLayoutStore'
import { useUIStore } from '@/stores/useUIStore'
import { walkSidebarRows } from '@/components/Sidebar/rowKeys'
import { DockTabBar } from '@/components/WorkspacePanel/DockTabBar'
import type { DockTab } from '@/components/WorkspacePanel/dock-tabs'
import { DiffTabView } from '@/components/WorkspacePanel/DiffTabView'
import { FilePreviewContent } from '@/components/FileViewerPanel'
import { TranscriptFind } from '@/components/TranscriptFind'
import { ViewerFind } from '@/components/viewers/ViewerFind'
import { queryKeys } from '@/queries/keys'
import type { WorkspaceFileInfo } from '@/api/types'

type AreaId = 'sidebar' | 'transcript' | 'canvas-tabs' | 'canvas-viewer' | 'canvas-diff' | 'preview-page'

const AREAS: readonly { id: AreaId; name: string }[] = [
  { id: 'sidebar', name: 'sidebar' },
  { id: 'transcript', name: 'transcript' },
  { id: 'canvas-tabs', name: 'canvas tabs' },
  { id: 'canvas-viewer', name: 'canvas file viewer' },
  { id: 'canvas-diff', name: 'canvas diff viewer' },
  { id: 'preview-page', name: 'preview page' },
]

/**
 * The result each key has in each area: one declared observation per cell.
 * A cell is never left out silently: the completeness test requires every
 * table entry in every area and nothing else. A key that must do nothing
 * still states its unchanged result with ``stay``.
 */
type Effect =
  | readonly ['prefix', string]
  | readonly ['leader-group', string]
  | readonly ['native-space']
  | readonly ['composer']
  | readonly ['palette']
  | readonly ['shortcuts']
  | readonly ['reload-window']
  | readonly ['preview-reload']
  | readonly ['preview-scroll', number]
  | readonly ['preview-edge', 'top' | 'bottom']
  | readonly ['canvas-tab-step', number]
  | readonly ['canvas-tab-open', number]
  | readonly ['session-step', number]
  | readonly ['find-open', string]
  | readonly ['find-step', string]
  | readonly ['area', string]
  | readonly ['sidebar-focus', string]
  | readonly ['transcript-top', number]
  | readonly ['viewer-top', number]
  | readonly ['diff-top', number]
  | readonly ['tab', string]
  | readonly ['stay']

const EFFECT_KINDS = new Set<Effect[0]>([
  'prefix', 'leader-group', 'native-space', 'composer', 'palette', 'shortcuts', 'reload-window', 'preview-reload',
  'preview-scroll', 'preview-edge', 'canvas-tab-step', 'canvas-tab-open', 'session-step', 'find-open',
  'find-step', 'area', 'sidebar-focus', 'transcript-top', 'viewer-top', 'diff-top', 'tab', 'stay',
])

const MATRIX: Record<AreaId, Record<string, Effect>> = {
  sidebar: {
    'prefix-g': ['prefix', 'g'],
    'move-first': ['sidebar-focus', 'Workspace'],
    'move-last': ['sidebar-focus', 'Two'],
    'tab-next': ['canvas-tab-step', 1],
    'tab-prev': ['canvas-tab-step', -1],
    'tab-1': ['canvas-tab-open', 1],
    'tab-2': ['canvas-tab-open', 2],
    'tab-3': ['canvas-tab-open', 3],
    'tab-4': ['canvas-tab-open', 4],
    'tab-5': ['canvas-tab-open', 5],
    'tab-6': ['canvas-tab-open', 6],
    'tab-7': ['canvas-tab-open', 7],
    'tab-8': ['canvas-tab-open', 8],
    'tab-9': ['canvas-tab-open', 9],
    'move-left': ['sidebar-focus', 'Workspace'],
    'move-down': ['sidebar-focus', 'Two'],
    'move-up': ['sidebar-focus', 'Workspace'],
    // The l cell starts on the open workspace heading, where Right enters its first session.
    'move-right': ['sidebar-focus', 'One'],
    'session-prev': ['session-step', -1],
    'session-next': ['session-step', 1],
    'prefix-w': ['leader-group', 'w'],
    'window-left': ['stay'],
    'window-down': ['stay'],
    'window-up': ['stay'],
    'window-right': ['area', 'transcript'],
    leader: ['native-space'],
    find: ['stay'],
    'find-next': ['stay'],
    'find-previous': ['stay'],
    'reload-preview': ['preview-reload'],
    'reload-window': ['reload-window'],
    'command-palette': ['palette'],
    shortcuts: ['shortcuts'],
    write: ['composer'],
    'write-from-anywhere': ['composer'],
  },
  transcript: {
    'prefix-g': ['prefix', 'g'],
    'move-first': ['transcript-top', 0],
    'move-last': ['transcript-top', 900],
    'tab-next': ['canvas-tab-step', 1],
    'tab-prev': ['canvas-tab-step', -1],
    'tab-1': ['canvas-tab-open', 1],
    'tab-2': ['canvas-tab-open', 2],
    'tab-3': ['canvas-tab-open', 3],
    'tab-4': ['canvas-tab-open', 4],
    'tab-5': ['canvas-tab-open', 5],
    'tab-6': ['canvas-tab-open', 6],
    'tab-7': ['canvas-tab-open', 7],
    'tab-8': ['canvas-tab-open', 8],
    'tab-9': ['canvas-tab-open', 9],
    'move-left': ['stay'],
    'move-down': ['transcript-top', 360],
    'move-up': ['transcript-top', 240],
    'move-right': ['stay'],
    'session-prev': ['session-step', -1],
    'session-next': ['session-step', 1],
    'prefix-w': ['leader-group', 'w'],
    'window-left': ['area', 'sidebar'],
    'window-down': ['area', 'composer'],
    'window-up': ['stay'],
    'window-right': ['area', 'dock'],
    leader: ['prefix', ' '],
    find: ['find-open', 'Find in session'],
    'find-next': ['find-step', '2 of 3'],
    'find-previous': ['find-step', '3 of 3'],
    'reload-preview': ['preview-reload'],
    'reload-window': ['reload-window'],
    'command-palette': ['palette'],
    shortcuts: ['shortcuts'],
    write: ['composer'],
    'write-from-anywhere': ['composer'],
  },
  'canvas-tabs': {
    'prefix-g': ['prefix', 'g'],
    'move-first': ['tab', 'review'],
    'move-last': ['tab', 'result'],
    'tab-next': ['canvas-tab-step', 1],
    'tab-prev': ['canvas-tab-step', -1],
    'tab-1': ['canvas-tab-open', 1],
    'tab-2': ['canvas-tab-open', 2],
    'tab-3': ['canvas-tab-open', 3],
    'tab-4': ['canvas-tab-open', 4],
    'tab-5': ['canvas-tab-open', 5],
    'tab-6': ['canvas-tab-open', 6],
    'tab-7': ['canvas-tab-open', 7],
    'tab-8': ['canvas-tab-open', 8],
    'tab-9': ['canvas-tab-open', 9],
    'move-left': ['tab', 'review'],
    'move-down': ['stay'],
    'move-up': ['stay'],
    'move-right': ['tab', 'result'],
    'session-prev': ['session-step', -1],
    'session-next': ['session-step', 1],
    'prefix-w': ['leader-group', 'w'],
    'window-left': ['area', 'transcript'],
    'window-down': ['stay'],
    'window-up': ['stay'],
    'window-right': ['stay'],
    leader: ['native-space'],
    find: ['find-open', 'Find in file'],
    'find-next': ['find-step', '2 of 3'],
    'find-previous': ['find-step', '3 of 3'],
    'reload-preview': ['preview-reload'],
    'reload-window': ['reload-window'],
    'command-palette': ['palette'],
    shortcuts: ['shortcuts'],
    write: ['composer'],
    'write-from-anywhere': ['composer'],
  },
  'canvas-viewer': {
    'prefix-g': ['prefix', 'g'],
    'move-first': ['viewer-top', 0],
    'move-last': ['viewer-top', 900],
    'tab-next': ['canvas-tab-step', 1],
    'tab-prev': ['canvas-tab-step', -1],
    'tab-1': ['canvas-tab-open', 1],
    'tab-2': ['canvas-tab-open', 2],
    'tab-3': ['canvas-tab-open', 3],
    'tab-4': ['canvas-tab-open', 4],
    'tab-5': ['canvas-tab-open', 5],
    'tab-6': ['canvas-tab-open', 6],
    'tab-7': ['canvas-tab-open', 7],
    'tab-8': ['canvas-tab-open', 8],
    'tab-9': ['canvas-tab-open', 9],
    'move-left': ['stay'],
    'move-down': ['viewer-top', 360],
    'move-up': ['viewer-top', 240],
    'move-right': ['stay'],
    'session-prev': ['session-step', -1],
    'session-next': ['session-step', 1],
    'prefix-w': ['leader-group', 'w'],
    'window-left': ['area', 'transcript'],
    'window-down': ['stay'],
    'window-up': ['stay'],
    'window-right': ['stay'],
    leader: ['prefix', ' '],
    find: ['find-open', 'Find in file'],
    'find-next': ['find-step', '2 of 3'],
    'find-previous': ['find-step', '3 of 3'],
    'reload-preview': ['preview-reload'],
    'reload-window': ['reload-window'],
    'command-palette': ['palette'],
    shortcuts: ['shortcuts'],
    write: ['composer'],
    'write-from-anywhere': ['composer'],
  },
  'canvas-diff': {
    'prefix-g': ['prefix', 'g'],
    'move-first': ['diff-top', 0],
    'move-last': ['diff-top', 900],
    'tab-next': ['canvas-tab-step', 1],
    'tab-prev': ['canvas-tab-step', -1],
    'tab-1': ['canvas-tab-open', 1],
    'tab-2': ['canvas-tab-open', 2],
    'tab-3': ['canvas-tab-open', 3],
    'tab-4': ['canvas-tab-open', 4],
    'tab-5': ['canvas-tab-open', 5],
    'tab-6': ['canvas-tab-open', 6],
    'tab-7': ['canvas-tab-open', 7],
    'tab-8': ['canvas-tab-open', 8],
    'tab-9': ['canvas-tab-open', 9],
    'move-left': ['stay'],
    'move-down': ['diff-top', 360],
    'move-up': ['diff-top', 240],
    'move-right': ['stay'],
    'session-prev': ['session-step', -1],
    'session-next': ['session-step', 1],
    'prefix-w': ['leader-group', 'w'],
    'window-left': ['area', 'transcript'],
    'window-down': ['stay'],
    'window-up': ['stay'],
    'window-right': ['stay'],
    leader: ['prefix', ' '],
    find: ['find-open', 'Find in diff'],
    'find-next': ['find-step', '2 of 3'],
    'find-previous': ['find-step', '3 of 3'],
    'reload-preview': ['preview-reload'],
    'reload-window': ['reload-window'],
    'command-palette': ['palette'],
    shortcuts: ['shortcuts'],
    write: ['composer'],
    'write-from-anywhere': ['composer'],
  },
  'preview-page': {
    'prefix-g': ['prefix', 'g'],
    'move-first': ['preview-edge', 'top'],
    'move-last': ['preview-edge', 'bottom'],
    'tab-next': ['canvas-tab-step', 1],
    'tab-prev': ['canvas-tab-step', -1],
    'tab-1': ['canvas-tab-open', 1],
    'tab-2': ['canvas-tab-open', 2],
    'tab-3': ['canvas-tab-open', 3],
    'tab-4': ['canvas-tab-open', 4],
    'tab-5': ['canvas-tab-open', 5],
    'tab-6': ['canvas-tab-open', 6],
    'tab-7': ['canvas-tab-open', 7],
    'tab-8': ['canvas-tab-open', 8],
    'tab-9': ['canvas-tab-open', 9],
    'move-left': ['stay'],
    'move-down': ['preview-scroll', 3],
    'move-up': ['preview-scroll', -3],
    'move-right': ['stay'],
    'session-prev': ['session-step', -1],
    'session-next': ['session-step', 1],
    'prefix-w': ['leader-group', 'w'],
    'window-left': ['area', 'transcript'],
    'window-down': ['stay'],
    'window-up': ['stay'],
    'window-right': ['stay'],
    leader: ['prefix', ' '],
    find: ['stay'],
    'find-next': ['stay'],
    'find-previous': ['stay'],
    'reload-preview': ['preview-reload'],
    // A preview page must not reload the app window and wipe a live turn.
    'reload-window': ['stay'],
    'command-palette': ['palette'],
    shortcuts: ['shortcuts'],
    write: ['composer'],
    'write-from-anywhere': ['composer'],
  },
}

const VIEWER_TEXT = Array.from({ length: 100 }, (_, i) => {
  if (i === 9 || i === 19 || i === 29) return `const needle${i} = ${i}`
  return `const value${i} = ${i}`
}).join('\n')
const VIEWER_FILE: WorkspaceFileInfo = {
  path: 'src/big.ts',
  name: 'big.ts',
  size: VIEWER_TEXT.length,
  mtime: 1,
  mime: 'text/plain',
}

const DIFF_TEXT = [
  'diff --git a/a.ts b/a.ts',
  '--- a/a.ts',
  '+++ b/a.ts',
  '@@ -0,0 +1,100 @@',
  ...Array.from({ length: 100 }, (_, i) => {
    if (i === 9 || i === 19 || i === 29) return `+const needle${i} = ${i}`
    return `+const value${i} = ${i}`
  }),
].join('\n')

const TABS: DockTab[] = [
  { id: 'review', type: 'review', title: 'Changes' },
  { id: 'plan', type: 'plan', title: 'Plan' },
  { id: 'result', type: 'result', title: 'Result' },
]
const FIND_LINES = ['alpha needle', 'beta needle', 'gamma needle']

const counters = {
  reloads: 0,
  composer: 0,
  previewReloads: 0,
  previewScrolls: [] as number[],
  previewEdges: [] as string[],
  tabSteps: [] as number[],
  tabOpens: [] as number[],
  sessionSteps: [] as number[],
}

function resetCounters() {
  counters.reloads = 0
  counters.composer = 0
  counters.previewReloads = 0
  counters.previewScrolls = []
  counters.previewEdges = []
  counters.tabSteps = []
  counters.tabOpens = []
  counters.sessionSteps = []
}

function installPreviewTarget() {
  setVimPreviewTarget({
    scrollByLines: (lines) => { counters.previewScrolls.push(lines) },
    scrollToEdge: (edge) => { counters.previewEdges.push(edge) },
    reload: () => { counters.previewReloads += 1 },
  })
}

let dispose: (() => void) | null = null
const originalFetch = globalThis.fetch
const realReload = window.location.reload

function keyInit(key: string): KeyboardEventInit {
  const code = key === ' ' ? 'Space' : /^[A-Za-z]$/.test(key) ? `Key${key.toUpperCase()}` : /^[0-9]$/.test(key) ? `Digit${key}` : undefined
  return { key, code, shiftKey: /^[A-Z]$/.test(key) }
}

function pressEvent(target: EventTarget, key: string): KeyboardEvent {
  const event = new KeyboardEvent('keydown', { ...keyInit(key), bubbles: true, cancelable: true })
  target.dispatchEvent(event)
  return event
}

function sidebarRow(name: string): HTMLElement {
  const row = Array.from(document.querySelectorAll<HTMLElement>('[data-sidebar-session], [data-sidebar-workspace]'))
    .find((el) => el.textContent?.trim() === name)
  if (!row) throw new Error(`sidebar row ${name} is not rendered`)
  return row
}

const transcriptEl = () => document.querySelector<HTMLElement>('[data-focus-region="transcript"]')!
const composerEl = () => document.querySelector<HTMLTextAreaElement>('textarea[aria-label="Message input"]')!
const activeTabButton = () => document.querySelector<HTMLElement>('[data-dock-tab] button[aria-current="true"]')!
const viewerEl = () => document.querySelector<HTMLElement>('[data-scroll-capture="true"]')
const diffEl = () => document.querySelector<HTMLElement>('[data-scroll-view]')
const previewFrame = () => document.querySelector<HTMLIFrameElement>('iframe[title="Preview page"]')!
const activeTabId = () => document.querySelector('[data-dock-tab] button[aria-current="true"]')?.closest('[data-dock-tab]')?.getAttribute('data-dock-tab') ?? null
const focusedTabId = () => (document.activeElement as Element | null)?.closest('[data-dock-tab]')?.getAttribute('data-dock-tab') ?? null
const regionOf = (el: Element | null) => el?.closest('[data-focus-region]')?.getAttribute('data-focus-region') ?? null
const sidebarFocusedText = () => {
  const row = (document.activeElement as Element | null)?.closest('[data-sidebar-session], [data-sidebar-workspace]')
  return row?.textContent?.trim() ?? null
}
const findBar = () => document.querySelector<HTMLElement>('[data-find-bar]')
const findStatus = () => findBar()?.querySelector<HTMLElement>('[role="status"]')?.textContent ?? null
const findLabel = () => findBar()?.querySelector<HTMLInputElement>('input')?.getAttribute('aria-label') ?? null
const boxRows = () =>
  Array.from(document.querySelectorAll<HTMLElement>('[data-vim-next-keys] [data-vim-next-key]'))
    .map((row) => row.getAttribute('data-vim-next-key') ?? '')

function layOut(el: HTMLElement, top = 300) {
  el.style.lineHeight = '20px'
  Object.defineProperty(el, 'scrollHeight', { value: 1000, configurable: true, writable: true })
  Object.defineProperty(el, 'clientHeight', { value: 100, configurable: true, writable: true })
  el.scrollTop = top
}

function SidebarFixture() {
  return (
    <div data-focus-region="sidebar" onKeyDown={walkSidebarRows}>
      <div data-sidebar-workspace-group="">
        <button data-sidebar-workspace="" tabIndex={0}>Workspace</button>
        <button data-sidebar-session="" tabIndex={0}>One</button>
        <button data-sidebar-session="" tabIndex={0}>Two</button>
      </div>
    </div>
  )
}

function TranscriptFixture() {
  const hook = useAutoFollowScroll({ totalLen: 1, isEmpty: false })
  const [open, setOpen] = useState(false)
  useVimFindTarget('transcript', 'transcript', () => setOpen(true))
  return (
    <>
      <div
        ref={hook.scrollRef}
        data-focus-region="transcript"
        data-region-self=""
        tabIndex={-1}
        aria-label="Transcript"
        className="oa-chat-scroll"
        style={{ lineHeight: '20px' }}
      >
        <div ref={hook.contentRef}>
          <p>The pool rotates keys.</p>
          <p>A pinned session never rotates: the POOL waits.</p>
          <p>Pool table.</p>
        </div>
      </div>
      {open && <TranscriptFind onClose={() => setOpen(false)} />}
    </>
  )
}

function ComposerRegion() {
  const ref = useRef<HTMLTextAreaElement>(null)
  useEffect(() => {
    const onRequest = () => {
      counters.composer += 1
      ref.current?.focus()
    }
    window.addEventListener('focus-chat-input', onRequest)
    return () => window.removeEventListener('focus-chat-input', onRequest)
  }, [])
  return (
    <div data-focus-region="composer">
      <textarea ref={ref} aria-label="Message input" />
    </div>
  )
}

function CanvasTabsFixture() {
  const [active, setActive] = useState('plan')
  const [findOpen, setFindOpen] = useState(false)
  useVimFindTarget('viewer', 'dock', () => setFindOpen(true))
  return (
    <div data-dock-canvas="">
      <DockTabBar
        tabs={TABS}
        activeTabId={active}
        workspace="/w"
        terminalMetas={[]}
        mobile={false}
        os="linux"
        registerTabRef={() => {}}
        onActivate={(id) => setActive(id)}
        onClose={() => {}}
        maximized={null}
        onToggleMaximized={() => {}}
      />
      <div data-scroll-capture="true" tabIndex={-1}>
        {FIND_LINES.map((line) => <p key={line}>{line}</p>)}
      </div>
      {findOpen && (
        <ViewerFind texts={FIND_LINES} root={() => null} onReveal={() => {}} onClose={() => setFindOpen(false)} returnFocus={() => {}} label="Find in file" />
      )}
    </div>
  )
}

function CanvasViewerFixture() {
  return <FilePreviewContent workspace="/w" file={VIEWER_FILE} />
}

function CanvasDiffFixture() {
  const [client] = useState(() => {
    const next = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity }, mutations: { retry: false } } })
    next.setQueryData(queryKeys.coding.changes('/w'), { workspace: '/w', is_git_repo: true, files: [] })
    return next
  })
  return (
    <QueryClientProvider client={client}>
      <DiffTabView workspace="/w" path="a.ts" />
    </QueryClientProvider>
  )
}

function PreviewPageFixture() {
  const ref = useRef<HTMLIFrameElement>(null)
  useFrameKeys(ref)
  return <iframe ref={ref} title="Preview page" tabIndex={-1} />
}

function MatrixShell({ area }: { area: AreaId }) {
  return (
    <>
      <SidebarFixture />
      <main id="main">
        <TranscriptFixture />
        <ComposerRegion />
      </main>
      <div data-focus-region="dock" data-dock-canvas="">
        {area === 'canvas-tabs' ? <CanvasTabsFixture />
          : area === 'canvas-viewer' ? <CanvasViewerFixture />
          : area === 'canvas-diff' ? <CanvasDiffFixture />
          : area === 'preview-page' ? <PreviewPageFixture />
          : <div data-dock-spacer="" tabIndex={-1} />}
      </div>
    </>
  )
}

async function mount(area: AreaId) {
  if (area === 'canvas-viewer') {
    globalThis.fetch = mock(async () => new Response(VIEWER_TEXT)) as unknown as typeof fetch
  }
  if (area === 'canvas-diff') {
    globalThis.fetch = mock(async () => new Response(
      JSON.stringify({ workspace: '/w', is_git_repo: true, diff: DIFF_TEXT }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    )) as unknown as typeof fetch
  }
  render(<MatrixShell area={area} />)
  // The desktop window at 1440 x 900: sidebar, chat over message box, canvas.
  const boxes = { sidebar: [9, 9, 275, 891], transcript: [285, 9, 953, 760], composer: [285, 760, 953, 891], dock: [963, 9, 1431, 891] } as const
  for (const [name, [left, top, right, bottom]] of Object.entries(boxes)) {
    const region = document.querySelector<HTMLElement>(`[data-focus-region="${name}"]`)!
    region.getBoundingClientRect = () => new DOMRect(left, top, right - left, bottom - top)
  }
  if (area === 'canvas-viewer') {
    // The viewer registers its find in an effect that can run after its rows are in the DOM.
    await waitFor(() => expect(vimFindTargetFor('dock')).not.toBeNull())
    expect(viewerEl()).not.toBeNull()
  }
  if (area === 'canvas-diff') {
    await waitFor(() => expect(diffEl()?.textContent ?? '').toContain('value9'))
  }
  // A viewer offers ``/`` from an effect that can land after its rows are drawn.
  if (area === 'canvas-viewer' || area === 'canvas-diff') {
    await waitFor(() => expect(vimFindTargetFor('dock')).not.toBeNull())
  }
  const transcript = transcriptEl()
  layOut(transcript)
  if (area === 'canvas-viewer') layOut(viewerEl()!)
  if (area === 'canvas-diff') layOut(diffEl()!)
  if (area === 'preview-page') installPreviewTarget()
}

function startTarget(area: AreaId, entry: VimKeyEntry): HTMLElement {
  if (area === 'sidebar') return sidebarRow(entry.id === 'move-right' ? 'Workspace' : 'One')
  if (area === 'transcript') return transcriptEl()
  if (area === 'canvas-tabs') return activeTabButton()
  if (area === 'canvas-viewer') return viewerEl()!
  if (area === 'canvas-diff') return diffEl()!
  return previewFrame()
}

function forwardFromPreview(key: string) {
  const frame = previewFrame()
  const init = keyInit(key)
  act(() => {
    window.dispatchEvent(new MessageEvent('message', {
      data: {
        ns: FRAME_KEYS_NS,
        v: 1,
        type: 'key',
        key,
        code: init.code ?? '',
        metaKey: init.metaKey === true,
        ctrlKey: init.ctrlKey === true,
        shiftKey: init.shiftKey === true,
        altKey: init.altKey === true,
      },
      source: frame.contentWindow,
    }))
  })
}

function snapshot() {
  return {
    focus: document.activeElement,
    region: regionOf(document.activeElement),
    sidebarFocus: sidebarFocusedText(),
    transcriptTop: transcriptEl()!.scrollTop,
    viewerTop: viewerEl()?.scrollTop ?? null,
    diffTop: diffEl()?.scrollTop ?? null,
    activeTab: activeTabId(),
    focusedTab: focusedTabId(),
    pending: pendingVimPrefix(),
    pendingPath: pendingVimPrefixPath(),
    hint: vimWriteHintElement() !== null,
    box: boxRows(),
    palette: isOverlayOpen(useUIStore.getState(), 'palette'),
    shortcuts: isOverlayOpen(useUIStore.getState(), 'shortcutsHelp'),
    composer: counters.composer,
    reloads: counters.reloads,
    previewReloads: counters.previewReloads,
    previewScrolls: counters.previewScrolls.length,
    previewEdges: counters.previewEdges.length,
    tabSteps: counters.tabSteps.length,
    tabOpens: counters.tabOpens.length,
    sessionSteps: counters.sessionSteps.length,
    findBar: findBar() !== null,
    findLabel: findLabel(),
    findStatus: findStatus(),
  }
}

/** The next-keys box each waiting prefix shows with a canvas tab open, in order. */
const BOX_KEYS: Record<string, string[]> = {
  ' ': ['r', 'R', '/', ':', '?', 'g', 'w'],
  ' w': ['h', 'j', 'k', 'l'],
  g: ['1-9', 'g', 'i', 't', 'T'],
}

const findLabelFor: Partial<Record<AreaId, string>> = {
  transcript: 'Find in session',
  'canvas-tabs': 'Find in file',
  'canvas-viewer': 'Find in file',
  'canvas-diff': 'Find in diff',
}

/** Open the area's real find bar and search a term with three matches, then return focus to the area. */
function prepareFind(area: AreaId, target: HTMLElement) {
  act(() => { target.focus() })
  act(() => { pressEvent(target, '/') })
  const label = findLabelFor[area]!
  const input = screen.getByRole('searchbox', { name: label })
  fireEvent.change(input, { target: { value: area === 'transcript' ? 'pool' : 'needle' } })
  expect(findStatus()).toBe('1 of 3')
  act(() => { target.focus() })
  resetVimPrefix()
  hideVimWriteHint()
}

async function drive(area: AreaId, entry: VimKeyEntry): Promise<Effect> {
  await mount(area)
  if (findLabelFor[area] && (entry.id === 'find-next' || entry.id === 'find-previous')) {
    prepareFind(area, startTarget(area, entry))
  }
  if (area !== 'preview-page' && entry.id === 'reload-preview') installPreviewTarget()
  const target = startTarget(area, entry)
  act(() => { target.focus() })
  const before = snapshot()
  expect(before.pending).toBeNull()
  expect(before.hint).toBe(false)

  const typed: string[] = []
  const recordTyping = (event: Event) => { typed.push(event.type) }
  const typingTypes = ['keypress', 'beforeinput', 'input', 'textInput'] as const
  for (const type of typingTypes) document.addEventListener(type, recordTyping, true)
  const pressed: KeyboardEvent[] = []
  let forwarding: string | null = null
  const recordReplay = (event: KeyboardEvent) => {
    if (event.target === previewFrame() && event.key === forwarding) pressed.push(event)
  }
  if (area === 'preview-page') window.addEventListener('keydown', recordReplay)
  const keys = entry.leader ? [' ', ...entry.keys] : entry.keys
  try {
    if (entry.leader) setSpaceLeaderAfterMove(true)
    for (const key of keys) {
      if (area === 'preview-page') {
        forwarding = key
        forwardFromPreview(key)
        forwarding = null
      } else {
        let event!: KeyboardEvent
        act(() => { event = pressEvent(target, key) })
        pressed.push(event)
      }
    }
    expect(pressed).toHaveLength(keys.length)
    expect(typed).toEqual([])
    expect(composerEl().value).toBe('')

    const after = snapshot()
    const effect = observe(area, entry, before, after, pressed)
    if (effect[0] === 'prefix') {
      const pending = pendingVimPrefix()
      expect(pending).toBe(effect[1])
      expect(after.box).toEqual(BOX_KEYS[pending!])
    } else if (effect[0] === 'leader-group') {
      expect(pendingVimPrefix()).toBe(' ')
      expect(after.pendingPath).toEqual(effect[1].split(' '))
      expect(after.box).toEqual(BOX_KEYS[` ${effect[1]}`])
    } else {
      expect(pendingVimPrefix()).toBeNull()
      expect(after.box).toEqual([])
      if (effect[0] === 'stay') {
        expect(after.focus).toBe(before.focus)
        expect(after.region).toBe(before.region)
        expect(after.transcriptTop).toBe(before.transcriptTop)
        expect(after.viewerTop).toBe(before.viewerTop)
        expect(after.diffTop).toBe(before.diffTop)
        expect(after.activeTab).toBe(before.activeTab)
        expect(after.findStatus).toBe(before.findStatus)
        expect(after.palette).toBe(before.palette)
        expect(after.shortcuts).toBe(before.shortcuts)
        expect(after.reloads).toBe(before.reloads)
        expect(after.previewReloads).toBe(before.previewReloads)
      }
    }
    expect(vimWriteHintElement()).toBeNull()
    if (effect[0] === 'native-space') {
      expect(pressed.every((event) => event.defaultPrevented === false)).toBe(true)
    } else {
      expect(pressed.every((event) => event.defaultPrevented === true)).toBe(true)
    }
    return effect
  } finally {
    for (const type of typingTypes) document.removeEventListener(type, recordTyping, true)
    if (area === 'preview-page') window.removeEventListener('keydown', recordReplay)
  }
}

function observe(area: AreaId, entry: VimKeyEntry, before: ReturnType<typeof snapshot>, after: ReturnType<typeof snapshot>, pressed: KeyboardEvent[]): Effect {
  const pending = pendingVimPrefix()
  if (pending !== null) {
    const path = pendingVimPrefixPath()
    return path.length > 0 ? ['leader-group', path.join(' ')] : ['prefix', pending]
  }
  if (after.composer > before.composer) {
    expect(document.activeElement).toBe(composerEl())
    return ['composer']
  }
  if (after.palette && !before.palette) return ['palette']
  if (after.shortcuts && !before.shortcuts) return ['shortcuts']
  if (after.reloads > before.reloads) return ['reload-window']
  if (after.previewReloads > before.previewReloads) return ['preview-reload']
  if (after.previewScrolls > before.previewScrolls) return ['preview-scroll', counters.previewScrolls.at(-1)!]
  if (after.previewEdges > before.previewEdges) return ['preview-edge', counters.previewEdges.at(-1) as 'top' | 'bottom']
  if (after.tabSteps > before.tabSteps) return ['canvas-tab-step', counters.tabSteps.at(-1)!]
  if (after.tabOpens > before.tabOpens) return ['canvas-tab-open', counters.tabOpens.at(-1)!]
  if (after.sessionSteps > before.sessionSteps) return ['session-step', counters.sessionSteps.at(-1)!]
  if (after.findBar && !before.findBar) {
    const input = document.activeElement
    expect(input).toBe(findBar()?.querySelector('input'))
    return ['find-open', after.findLabel ?? '']
  }
  if (after.findStatus !== before.findStatus) return ['find-step', after.findStatus ?? '']
  if (after.region !== before.region) return ['area', after.region ?? 'none']
  if (after.sidebarFocus !== before.sidebarFocus) return ['sidebar-focus', after.sidebarFocus ?? '']
  if (after.transcriptTop !== before.transcriptTop) return ['transcript-top', after.transcriptTop]
  if (after.viewerTop !== before.viewerTop) return ['viewer-top', after.viewerTop!]
  if (after.diffTop !== before.diffTop) return ['diff-top', after.diffTop!]
  if (after.activeTab !== before.activeTab) {
    expect(after.focusedTab).toBe(after.activeTab)
    return ['tab', after.activeTab ?? '']
  }
  if (pressed.length === 1 && entry.keys.length === 1 && pressed[0]!.key === ' ' && pressed[0]!.defaultPrevented === false) {
    return ['native-space']
  }
  return ['stay']
}

// The printable keys a keyboard can produce: ASCII 32–126 plus non-Latin letters and emoji.
const PRINTABLE_ASCII = Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i))
const PRINTABLE_EXTRA = ['é', 'ñ', 'п', '中', '😀', '👍🏽']
const PRINTABLE_KEYS = [...PRINTABLE_ASCII, ...PRINTABLE_EXTRA]
const SINGLE_TABLE_KEYS = new Set(VIM_KEY_TABLE.filter((entry) => entry.keys.length === 1 && !entry.leader).map((entry) => entry.keys[0]))

beforeEach(() => {
  _resetKeyboardForTests()
  resetVimPrefix()
  hideVimWriteHint()
  setSpaceLeaderAfterMove(false)
  setVimPreviewTarget(null)
  setVimCanvasTabActions(null)
  setVimSessionActions(null)
  useUIStore.getState().closeAll()
  useLayoutStore.setState({ dockMaximized: false })
  useDisplayPrefsStore.setState({ vimMode: true, vimLeader: ' ' })
  resetCounters()
  Object.defineProperty(window.location, 'reload', {
    configurable: true,
    writable: true,
    value: () => { counters.reloads += 1 },
  })
  setVimCanvasTabActions({
    stepTabs: (delta) => { counters.tabSteps.push(delta) },
    openTab: (slot) => { counters.tabOpens.push(slot) },
  })
  setVimSessionActions({
    stepSessions: (delta) => { counters.sessionSteps.push(delta) },
  })
  dispose = installVimModeBindings()
})

afterEach(() => {
  dispose?.()
  dispose = null
  _resetKeyboardForTests()
  resetVimPrefix()
  hideVimWriteHint()
  setSpaceLeaderAfterMove(false)
  setVimPreviewTarget(null)
  setVimCanvasTabActions(null)
  setVimSessionActions(null)
  useUIStore.getState().closeAll()
  useLayoutStore.setState({ dockMaximized: false })
  useDisplayPrefsStore.setState({ vimMode: false, vimLeader: ' ' })
  cleanup()
  globalThis.fetch = originalFetch
  Object.defineProperty(window.location, 'reload', {
    configurable: true,
    writable: true,
    value: realReload,
  })
  document.body.innerHTML = ''
})

describe('Vim mode — the key-by-area matrix covers the whole table', () => {
  it('declares one result for every key in every area, and no unknown key or area', () => {
    expect(Object.keys(MATRIX).sort()).toEqual(AREAS.map((area) => area.id).sort())
    const tableIds = VIM_KEY_TABLE.map((entry) => entry.id).sort()
    for (const area of AREAS) {
      expect([area.id, Object.keys(MATRIX[area.id]).sort()]).toEqual([area.id, tableIds])
      for (const entry of VIM_KEY_TABLE) {
        const effect = MATRIX[area.id][entry.id]
        expect([area.id, entry.id, effect !== undefined]).toEqual([area.id, entry.id, true])
        expect([area.id, entry.id, effect!.length > 0]).toEqual([area.id, entry.id, true])
        expect([area.id, entry.id, EFFECT_KINDS.has(effect![0])]).toEqual([area.id, entry.id, true])
      }
    }
  })
})

for (const area of AREAS) {
  describe(`Vim mode — every key in the ${area.name}`, () => {
    for (const entry of VIM_KEY_TABLE) {
      it(`${entry.keys.map(vimKeyLabel).join(' ')} ${entry.label}`, async () => {
        const expected = MATRIX[area.id][entry.id]
        expect(expected).toBeDefined()
        const observed = await drive(area.id, entry)
        expect(observed).toEqual(expected)
      })
    }

    it('types nothing for any printable key outside a text field', async () => {
      await mount(area.id)
      const target = startTarget(area.id, { id: 'printable', keys: ['x'], label: '', group: 'Writing', handler: () => {} })
      const typed: string[] = []
      const recordTyping = (event: Event) => { typed.push(event.type) }
      const typingTypes = ['keypress', 'beforeinput', 'input', 'textInput'] as const
      for (const type of typingTypes) document.addEventListener(type, recordTyping, true)
      const replayed: KeyboardEvent[] = []
      let forwarding: string | null = null
      const recordReplay = (event: KeyboardEvent) => {
        if (event.target === previewFrame() && event.key === forwarding) replayed.push(event)
      }
      if (area.id === 'preview-page') window.addEventListener('keydown', recordReplay)
      try {
        for (const key of PRINTABLE_KEYS) {
          resetVimPrefix()
          hideVimWriteHint()
          useUIStore.getState().closeAll()
          act(() => { target.focus() })
          typed.length = 0
          replayed.length = 0
          let event: KeyboardEvent
          if (area.id === 'preview-page') {
            forwarding = key
            forwardFromPreview(key)
            forwarding = null
            expect(replayed).toHaveLength(1)
            event = replayed[0]!
          } else {
            event = pressEvent(target, key)
          }
          expect(typed).toEqual([])
          expect(composerEl().value).toBe('')
          const nativeSpace = key === ' ' && (area.id === 'sidebar' || area.id === 'canvas-tabs')
          if (nativeSpace) {
            expect([area.id, key, event.defaultPrevented]).toEqual([area.id, key, false])
            expect(vimWriteHintElement()).toBeNull()
            expect(pendingVimPrefix()).toBeNull()
            continue
          }
          expect([area.id, key, event.defaultPrevented]).toEqual([area.id, key, true])
          const bound = SINGLE_TABLE_KEYS.has(key)
          if (bound) {
            expect([area.id, key, vimWriteHintElement()]).toEqual([area.id, key, null])
          } else {
            const hint = vimWriteHintElement()
            expect([area.id, key, hint?.textContent]).toEqual([area.id, key, 'Press i to write'])
          }
          if (findBar()) {
            act(() => {
              findBar()?.querySelector<HTMLButtonElement>('button[aria-label="Close find"]')?.click()
            })
          }
        }
      } finally {
        for (const type of typingTypes) document.removeEventListener(type, recordTyping, true)
        if (area.id === 'preview-page') window.removeEventListener('keydown', recordReplay)
      }
    })
  })
}
