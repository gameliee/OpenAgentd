/**
 * Vim mode's find, focus, overlay and reload keys, and its last unused
 * Escape: one test per key against the real find bars, the real composer,
 * the real overlay store and the real keyboard layers.
 *
 * / opens find in the area in front, n and N step
 * its matches, i and gi put the cursor in the composer, : opens the command
 * palette, ? opens the keyboard shortcuts sheet, r reloads the preview page,
 * R does what the palette's Reload window does, and Esc moves focus out of
 * the composer with the draft kept only after every earlier Esc job; after
 * Enter in chat or file find n and N step, and closing find returns focus to
 * the area searched.
 */
import '@testing-library/jest-dom'
import { afterEach, beforeEach, describe, expect, it, mock } from 'bun:test'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ComponentProps, RefObject } from 'react'
import { useRef, useState } from 'react'

import { mockPlatform } from '@/__tests__/helpers/comp-am/platform'
import type { TerminalSearch } from '@/components/Terminal/terminal-search'

mock.module('@/hooks/use-mobile', () => ({ useIsMobile: () => false, MOBILE_QUERY: '(max-width: 767px)' }))
mockPlatform(() => ({ isTauri: false, os: 'macos', isMacOverlay: false }))

const { InputComposer } = await import('@/components/InputComposer')
const { KeyboardShortcutsSheet } = await import('@/components/KeyboardShortcutsSheet')
const { TerminalFindBar } = await import('@/components/Terminal/TerminalFindBar')
const { TextPreview } = await import('@/components/viewers/TextPreview')
const { TranscriptFind } = await import('@/components/TranscriptFind')
const { ViewerFind } = await import('@/components/viewers/ViewerFind')
const { reloadWindowCommand } = await import('@/components/AgentChatView/useAgentCommands')
const { _resetKeyboardForTests } = await import('@/lib/keyboard/dispatcher')
const { FRAME_KEYS_NS, useFrameKeys } = await import('@/lib/keyboard/frames')
const { pushLayer, removeLayer } = await import('@/lib/keyboard/layers')
const { useVimFindTarget } = await import('@/lib/keyboard/vim-find-target')
const { installVimModeBindings } = await import('@/lib/keyboard/vim-bindings')
const { setVimPreviewTarget } = await import('@/lib/keyboard/vim-preview')
const { reloadWindow } = await import('@/lib/page/reload')
const { useDisplayPrefsStore } = await import('@/stores/useDisplayPrefsStore')
const { useLayoutStore } = await import('@/stores/useLayoutStore')
const { useUIStore } = await import('@/stores/useUIStore')

let dispose: (() => void) | null = null
let reloads = 0
const realReload = window.location.reload

function actPress(target: EventTarget, key: string, init: KeyboardEventInit = {}) {
  let event!: KeyboardEvent
  act(() => {
    event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init })
    target.dispatchEvent(event)
  })
  return event
}

function renderMode(on = true) {
  dispose?.()
  dispose = null
  act(() => { useDisplayPrefsStore.getState().setVimMode(on) })
  if (on) dispose = installVimModeBindings()
}

function focusComposerListener() {
  const input = screen.getByLabelText('Message input')
  let calls = 0
  const handler = () => {
    calls += 1
    input.focus()
  }
  window.addEventListener('focus-chat-input', handler)
  return {
    calls: () => calls,
    dispose: () => window.removeEventListener('focus-chat-input', handler),
  }
}

/** The transcript region and the real find bar, registered the way AgentChatView registers it. */
function TranscriptArea() {
  const [open, setOpen] = useState(false)
  useVimFindTarget('transcript', 'transcript', () => setOpen(true))
  return (
    <main id="main">
      <div
        data-focus-region="transcript"
        data-region-self=""
        tabIndex={-1}
        aria-label="Transcript"
        className="oa-chat-scroll"
        style={{ lineHeight: '20px' }}
      >
        <p>The pool rotates keys.</p>
        <p>A pinned session never rotates: the POOL waits.</p>
        <p>Pool table.</p>
      </div>
      {open && <TranscriptFind onClose={() => setOpen(false)} />}
    </main>
  )
}

const VIEWER_TEXTS = ['alpha needle', 'beta needle', 'gamma needle']

/** The dock viewer region and the real ViewerFind, registered the way TextPreview/DiffPreview register it. */
function ViewerArea() {
  const [open, setOpen] = useState(false)
  const viewer = useRef<HTMLDivElement>(null)
  useVimFindTarget('viewer', 'dock', () => setOpen(true))
  return (
    <div data-focus-region="dock">
      <div ref={viewer} data-scroll-capture="" tabIndex={-1}>
        {VIEWER_TEXTS.map((text) => <p key={text}>{text}</p>)}
      </div>
      {open && (
        <ViewerFind
          texts={VIEWER_TEXTS}
          root={() => null}
          onReveal={() => {}}
          onClose={() => setOpen(false)}
          returnFocus={() => viewer.current?.focus()}
          label="Find in file"
        />
      )}
    </div>
  )
}

type ResultListener = (event: { resultIndex: number; resultCount: number }) => void

function fakeSearch() {
  let listener: ResultListener | null = null
  const calls: Array<{ kind: 'next' | 'prev' | 'clear'; term?: string; incremental?: boolean }> = []
  const search: TerminalSearch = {
    findNext: (term, options) => {
      calls.push({ kind: 'next', term, incremental: Boolean(options?.incremental) })
      return true
    },
    findPrevious: (term, options) => {
      calls.push({ kind: 'prev', term, incremental: Boolean(options?.incremental) })
      return true
    },
    clearDecorations: () => { calls.push({ kind: 'clear' }) },
    onDidChangeResults: (cb) => {
      listener = cb
      return { dispose: () => { listener = null } }
    },
  }
  return { search, calls, emit: (resultIndex: number, resultCount: number) => act(() => listener?.({ resultIndex, resultCount })) }
}

/** The terminal's dock area and real TerminalFindBar, registered the way TerminalView registers it. */
function TerminalArea({ fake }: { fake: ReturnType<typeof fakeSearch> }) {
  const [open, setOpen] = useState(false)
  useVimFindTarget('terminal', 'dock', () => setOpen(true))
  return (
    <div data-focus-region="dock">
      <div data-terminal-frame="" tabIndex={-1}>
        terminal frame
      </div>
      <textarea aria-label="Terminal input" />
      {open && <TerminalFindBar search={fake.search} theme="dark" onClose={() => setOpen(false)} />}
    </div>
  )
}

const FILE_REFS = [
  { path: 'src/api.ts', name: 'api.ts', type: 'file' as const },
  { path: 'src/index.ts', name: 'index.ts', type: 'file' as const },
]

/** The real composer inside the real #main and composer focus regions. */
function ComposerArea(props: Partial<ComponentProps<typeof InputComposer>> = {}) {
  return (
    <main id="main">
      <div data-focus-region="transcript" data-region-self="" tabIndex={-1} aria-label="Transcript">
        Final turn
      </div>
      <div data-focus-region="composer">
        <InputComposer onSubmit={() => {}} {...props} />
      </div>
    </main>
  )
}

function transcriptRegion(): HTMLElement {
  return screen.getByLabelText('Transcript')
}

function nextFrame() {
  return act(async () => {
    await new Promise<void>((resolve) => {
      requestAnimationFrame(() => resolve())
    })
  })
}

beforeEach(() => {
  _resetKeyboardForTests()
  useDisplayPrefsStore.setState({ vimMode: false })
  useUIStore.getState().closeAll()
  useLayoutStore.setState({ dockMaximized: false })
  reloads = 0
  Object.defineProperty(window.location, 'reload', {
    configurable: true,
    writable: true,
    value: () => { reloads += 1 },
  })
})

afterEach(() => {
  dispose?.()
  dispose = null
  cleanup()
  _resetKeyboardForTests()
  setVimPreviewTarget(null)
  useDisplayPrefsStore.setState({ vimMode: false })
  useUIStore.getState().closeAll()
  useLayoutStore.setState({ dockMaximized: false })
  Object.defineProperty(window.location, 'reload', {
    configurable: true,
    writable: true,
    value: realReload,
  })
  document.body.innerHTML = ''
})

describe('Vim mode — / opens find in the area in front', () => {
  it('opens the transcript find bar and focuses its field', () => {
    render(<TranscriptArea />)
    renderMode()
    transcriptRegion().focus()
    actPress(transcriptRegion(), '/')
    const input = screen.getByRole('searchbox', { name: 'Find in session' })
    expect(input).toBeInTheDocument()
    expect(document.activeElement).toBe(input)
  })

  it('opens the viewer find bar for the dock viewer in front', () => {
    const { container } = render(<ViewerArea />)
    renderMode()
    const viewer = container.querySelector<HTMLElement>('[data-scroll-capture]')!
    viewer.focus()
    actPress(viewer, '/')
    const input = screen.getByRole('searchbox', { name: 'Find in file' })
    expect(input).toBeInTheDocument()
    expect(document.activeElement).toBe(input)
  })

  it('opens the terminal find bar where the terminal applies and keeps / for the shell input', () => {
    const fake = fakeSearch()
    const { container } = render(<TerminalArea fake={fake} />)
    renderMode()
    const frame = container.querySelector<HTMLElement>('[data-terminal-frame]')!
    frame.focus()
    actPress(frame, '/')
    const input = screen.getByRole('searchbox', { name: 'Find in terminal' })
    expect(input).toBeInTheDocument()
    expect(document.activeElement).toBe(input)
    // Close the bar, then a real terminal field keeps every key for the shell.
    fireEvent.click(screen.getByRole('button', { name: 'Close find' }))
    expect(screen.queryByRole('searchbox', { name: 'Find in terminal' })).toBeNull()
    const shell = screen.getByLabelText('Terminal input')
    shell.focus()
    const kept = actPress(shell, '/')
    expect(kept.defaultPrevented).toBe(false)
    expect(screen.queryByRole('searchbox', { name: 'Find in terminal' })).toBeNull()
  })

  it('opens nothing in an area without find, such as the sidebar', () => {
    render(
      <>
        <TranscriptArea />
        <div data-focus-region="sidebar"><button type="button">Session</button></div>
      </>,
    )
    renderMode()
    const row = screen.getByRole('button', { name: 'Session' })
    row.focus()
    actPress(row, '/')
    expect(screen.queryByRole('searchbox')).toBeNull()
  })
})

describe('Vim mode — n and N step the open find bar', () => {
  it('n moves to the next match in the transcript and in the viewer find bar', () => {
    const first = render(<TranscriptArea />)
    renderMode()
    transcriptRegion().focus()
    actPress(transcriptRegion(), '/')
    const input = screen.getByRole('searchbox', { name: 'Find in session' })
    fireEvent.change(input, { target: { value: 'pool' } })
    expect(screen.getByRole('status').textContent).toBe('1 of 3')
    // A field keeps typing n; the gate does not step while it is focused.
    const typedInField = actPress(input, 'n')
    expect(typedInField.defaultPrevented).toBe(false)
    expect(screen.getByRole('status').textContent).toBe('1 of 3')
    transcriptRegion().focus()
    actPress(transcriptRegion(), 'n')
    expect(screen.getByRole('status').textContent).toBe('2 of 3')
    actPress(transcriptRegion(), 'n')
    expect(screen.getByRole('status').textContent).toBe('3 of 3')
    actPress(transcriptRegion(), 'n')
    expect(screen.getByRole('status').textContent).toBe('1 of 3')
    first.unmount()

    const second = render(<ViewerArea />)
    const viewer = second.container.querySelector<HTMLElement>('[data-scroll-capture]')!
    viewer.focus()
    actPress(viewer, '/')
    const viewerInput = screen.getByRole('searchbox', { name: 'Find in file' })
    fireEvent.change(viewerInput, { target: { value: 'needle' } })
    expect(screen.getByRole('status').textContent).toBe('1 of 3')
    viewer.focus()
    actPress(viewer, 'n')
    expect(screen.getByRole('status').textContent).toBe('2 of 3')
  })

  it('N moves to the previous match, wrapping back, in the transcript and the terminal find bar', () => {
    const first = render(<TranscriptArea />)
    renderMode()
    transcriptRegion().focus()
    actPress(transcriptRegion(), '/')
    const input = screen.getByRole('searchbox', { name: 'Find in session' })
    fireEvent.change(input, { target: { value: 'pool' } })
    expect(screen.getByRole('status').textContent).toBe('1 of 3')
    transcriptRegion().focus()
    actPress(transcriptRegion(), 'N', { shiftKey: true })
    expect(screen.getByRole('status').textContent).toBe('3 of 3')
    actPress(transcriptRegion(), 'N', { shiftKey: true })
    expect(screen.getByRole('status').textContent).toBe('2 of 3')
    first.unmount()

    const fake = fakeSearch()
    const second = render(<TerminalArea fake={fake} />)
    const frame = second.container.querySelector<HTMLElement>('[data-terminal-frame]')!
    frame.focus()
    actPress(frame, '/')
    const terminalInput = screen.getByRole('searchbox', { name: 'Find in terminal' })
    fireEvent.change(terminalInput, { target: { value: 'needle' } })
    const before = fake.calls.length
    frame.focus()
    actPress(frame, 'N', { shiftKey: true })
    expect(fake.calls.length).toBeGreaterThan(before)
    expect(fake.calls.at(-1)).toMatchObject({ kind: 'prev', term: 'needle' })
  })
})

describe('Vim mode — Enter leaves the find field', () => {
  function searchChat(query: string) {
    transcriptRegion().focus()
    actPress(transcriptRegion(), '/')
    const input = screen.getByRole('searchbox', { name: 'Find in session' })
    fireEvent.change(input, { target: { value: query } })
    actPress(input, 'Enter')
    return input
  }

  it('keeps the current match in chat find so n and N step from it, and / returns to the field', () => {
    render(<TranscriptArea />)
    renderMode()
    const input = searchChat('pool')
    expect(document.activeElement).toBe(transcriptRegion())
    expect(screen.getByRole('status').textContent).toBe('1 of 3')
    actPress(transcriptRegion(), 'n')
    expect(screen.getByRole('status').textContent).toBe('2 of 3')
    actPress(transcriptRegion(), 'N', { shiftKey: true })
    expect(screen.getByRole('status').textContent).toBe('1 of 3')
    actPress(transcriptRegion(), '/')
    expect(document.activeElement).toBe(input)
  })

  it('does the same in file find', () => {
    const { container } = render(<ViewerArea />)
    renderMode()
    const viewer = container.querySelector<HTMLElement>('[data-scroll-capture]')!
    viewer.focus()
    actPress(viewer, '/')
    const input = screen.getByRole('searchbox', { name: 'Find in file' })
    fireEvent.change(input, { target: { value: 'needle' } })
    actPress(input, 'Enter')
    expect(document.activeElement).toBe(viewer)
    actPress(viewer, 'n')
    expect(screen.getByRole('status').textContent).toBe('2 of 3')
  })

  it('stays in the field when nothing matches, and when Enter only commits composed text', () => {
    render(<TranscriptArea />)
    renderMode()
    const input = searchChat('absent')
    expect(document.activeElement).toBe(input)
    fireEvent.change(input, { target: { value: 'pool' } })
    actPress(input, 'Enter', { isComposing: true })
    expect(document.activeElement).toBe(input)
    expect(screen.getByRole('status').textContent).toBe('1 of 3')
  })

  it('keeps Enter stepping inside the field with Vim mode off', () => {
    render(<TranscriptFind onClose={() => {}} />, { wrapper: ({ children }) => <div id="main"><div className="oa-chat-scroll">pool pool</div>{children}</div> })
    renderMode(false)
    const input = screen.getByRole('searchbox', { name: 'Find in session' })
    fireEvent.change(input, { target: { value: 'pool' } })
    actPress(input, 'Enter')
    expect(screen.getByRole('status').textContent).toBe('2 of 2')
    expect(document.activeElement).toBe(input)
  })

  it('closes chat find on Esc from the transcript and leaves focus there', () => {
    render(<TranscriptArea />)
    renderMode()
    searchChat('pool')
    actPress(transcriptRegion(), 'Escape')
    expect(screen.queryByRole('searchbox')).toBeNull()
    expect(document.activeElement).toBe(transcriptRegion())
  })

  it('closes chat find on Esc from the message box area', () => {
    function ChatColumn() {
      const [open, setOpen] = useState(false)
      useVimFindTarget('transcript', 'transcript', () => setOpen(true))
      return (
        <main id="main">
          <div data-focus-region="transcript" data-region-self="" tabIndex={-1} aria-label="Transcript" className="oa-chat-scroll">
            <p>The pool rotates keys.</p>
          </div>
          {open && <TranscriptFind onClose={() => setOpen(false)} />}
          <div data-focus-region="composer" tabIndex={-1} aria-label="Message box area" />
        </main>
      )
    }
    render(<ChatColumn />)
    renderMode()
    searchChat('pool')
    const area = screen.getByLabelText('Message box area')
    act(() => area.focus())
    const event = actPress(area, 'Escape')
    expect(event.defaultPrevented).toBe(true)
    expect(screen.queryByRole('searchbox')).toBeNull()
  })

  it('closes chat find on the first Esc while a run can be stopped, without starting to stop it', () => {
    let stops = 0
    function RunningChat() {
      const [open, setOpen] = useState(false)
      useVimFindTarget('transcript', 'transcript', () => setOpen(true))
      return (
        <main id="main">
          <div data-focus-region="transcript" data-region-self="" tabIndex={-1} aria-label="Transcript" className="oa-chat-scroll">
            <p>The pool rotates keys.</p>
          </div>
          {open && <TranscriptFind onClose={() => setOpen(false)} />}
          <InputComposer onSubmit={() => {}} isStreaming onStop={() => { stops += 1 }} />
        </main>
      )
    }
    render(<RunningChat />)
    renderMode()
    searchChat('pool')
    actPress(transcriptRegion(), 'Escape')
    expect(screen.queryByRole('searchbox')).toBeNull()
    actPress(transcriptRegion(), 'Escape')
    expect(stops).toBe(0)
  })

  it('closes file find on Esc from the file and leaves focus there', () => {
    const { container } = render(<ViewerArea />)
    renderMode()
    const viewer = container.querySelector<HTMLElement>('[data-scroll-capture]')!
    viewer.focus()
    actPress(viewer, '/')
    const input = screen.getByRole('searchbox', { name: 'Find in file' })
    fireEvent.change(input, { target: { value: 'needle' } })
    actPress(input, 'Enter')
    actPress(viewer, 'Escape')
    expect(screen.queryByRole('searchbox')).toBeNull()
    expect(document.activeElement).toBe(viewer)
  })
})

describe('Vim mode — i and gi put the cursor in the composer', () => {
  it('i restores a maximized dock first and focuses the composer on the next frame', async () => {
    render(<ComposerArea />)
    const focus = focusComposerListener()
    try {
      renderMode()
      useLayoutStore.getState().setDockMaximized(true)
      const transcript = transcriptRegion()
      transcript.focus()
      actPress(transcript, 'i')
      const input = screen.getByLabelText('Message input')
      expect(useLayoutStore.getState().dockMaximized).toBe(false)
      // The chat column is still inert until React commits the restored dock.
      expect(focus.calls()).toBe(0)
      expect(document.activeElement).not.toBe(input)
      await nextFrame()
      expect(document.activeElement).toBe(input)
      expect(focus.calls()).toBe(1)
    } finally {
      focus.dispose()
    }
  })

  it('i focuses the composer immediately when the dock is not maximized', () => {
    render(<ComposerArea />)
    const focus = focusComposerListener()
    try {
      renderMode()
      transcriptRegion().focus()
      actPress(transcriptRegion(), 'i')
      expect(document.activeElement).toBe(screen.getByLabelText('Message input'))
      expect(focus.calls()).toBe(1)
    } finally {
      focus.dispose()
    }
  })

  it('gi completes the g level and focuses the composer on the next frame from a maximized dock', async () => {
    render(<ComposerArea />)
    const focus = focusComposerListener()
    try {
      renderMode()
      useLayoutStore.getState().setDockMaximized(true)
      const transcript = transcriptRegion()
      transcript.focus()
      actPress(transcript, 'g')
      expect(screen.getByRole('status', { name: 'Next keys' })).toBeInTheDocument()
      expect(document.activeElement).not.toBe(screen.getByLabelText('Message input'))
      actPress(transcript, 'i')
      expect(useLayoutStore.getState().dockMaximized).toBe(false)
      expect(focus.calls()).toBe(0)
      await nextFrame()
      const input = screen.getByLabelText('Message input')
      expect(document.activeElement).toBe(input)
      expect(focus.calls()).toBe(1)
      expect(screen.queryByRole('status', { name: 'Next keys' })).toBeNull()
    } finally {
      focus.dispose()
    }
  })
})

describe('Vim mode — overlay keys', () => {
  it(': opens the command palette overlay state and toggles it again', () => {
    render(<TranscriptArea />)
    renderMode()
    const transcript = transcriptRegion()
    transcript.focus()
    const opened = actPress(transcript, ':')
    expect(opened.defaultPrevented).toBe(true)
    expect(useUIStore.getState().uiOverlay.kind).toBe('palette')
    actPress(transcript, ':')
    expect(useUIStore.getState().uiOverlay.kind).toBe('none')
  })

  it('? opens the keyboard shortcuts sheet with the new Vim keys listed', async () => {
    render(
      <>
        <TranscriptArea />
        <KeyboardShortcutsSheet />
      </>,
    )
    renderMode()
    const transcript = transcriptRegion()
    transcript.focus()
    actPress(transcript, '?')
    expect(useUIStore.getState().uiOverlay.kind).toBe('shortcutsHelp')
    const sheet = await screen.findByRole('dialog', { name: 'Keyboard shortcuts' })
    expect(sheet.textContent).toContain('Vim keybindings')
    for (const label of [
      'Find in the area in front',
      'Next match',
      'Previous match',
      'Command palette',
      'Keyboard shortcuts',
      'Reload the window',
      'Write a message',
    ]) {
      expect(sheet.textContent).toContain(label)
    }
  })
})

describe('Vim mode — reload keys', () => {
  it('r reloads the preview target, and stays typing in fields or with the mode off', () => {
    let previewReloads = 0
    setVimPreviewTarget({ scrollByLines: () => {}, scrollToEdge: () => {}, reload: () => { previewReloads += 1 } })
    render(
      <>
        <TranscriptArea />
        <textarea aria-label="Field" />
      </>,
    )
    const transcript = transcriptRegion()
    const field = screen.getByLabelText('Field')
    renderMode()
    transcript.focus()
    const event = actPress(transcript, 'r')
    expect(event.defaultPrevented).toBe(true)
    expect(previewReloads).toBe(1)
    // A field keeps r for typing.
    const typed = actPress(field, 'r')
    expect(typed.defaultPrevented).toBe(false)
    expect(previewReloads).toBe(1)
    // With the mode off a bare r does not reload the preview.
    renderMode(false)
    transcript.focus()
    actPress(transcript, 'r')
    expect(previewReloads).toBe(1)
  })

  it('R does what the palette Reload window command does, only while the mode is on outside fields and layers', () => {
    render(
      <>
        <TranscriptArea />
        <textarea aria-label="Field" />
      </>,
    )
    const transcript = transcriptRegion()
    const field = screen.getByLabelText('Field')
    renderMode()
    transcript.focus()
    const event = actPress(transcript, 'R', { shiftKey: true })
    expect(event.defaultPrevented).toBe(true)
    expect(reloads).toBe(1)
    // The palette's Reload window command calls the same reload action.
    reloadWindowCommand().action()
    expect(reloads).toBe(2)
    reloadWindow()
    expect(reloads).toBe(3)
    // A field keeps capital R for typing.
    actPress(field, 'R', { shiftKey: true })
    expect(reloads).toBe(3)
    // Cmd or Ctrl R stays the browser's own reload and is not swallowed.
    const cmdR = actPress(transcript, 'R', { shiftKey: true, metaKey: true })
    expect(cmdR.defaultPrevented).toBe(false)
    expect(reloads).toBe(3)
    const ctrlR = actPress(transcript, 'r', { ctrlKey: true })
    expect(ctrlR.defaultPrevented).toBe(false)
    expect(reloads).toBe(3)
    // Behind a blocking layer the gate does not run R.
    const layer = pushLayer({ kind: 'dialog', close: () => {} })
    actPress(transcript, 'R', { shiftKey: true })
    expect(reloads).toBe(3)
    removeLayer(layer)
    // With the mode off R does not reload.
    renderMode(false)
    transcript.focus()
    actPress(transcript, 'R', { shiftKey: true })
    expect(reloads).toBe(3)
  })

  it('ignores R replayed from a focused preview page while R from the host still reloads', async () => {
    function PreviewFrame({ frameRef }: { frameRef: RefObject<HTMLIFrameElement | null> }) {
      useFrameKeys(frameRef)
      return <iframe ref={frameRef} title="Preview page" />
    }
    const frameRef: RefObject<HTMLIFrameElement | null> = { current: null }
    render(
      <>
        <TranscriptArea />
        <div data-focus-region="dock"><PreviewFrame frameRef={frameRef} /></div>
      </>,
    )
    const frame = frameRef.current!
    renderMode()
    frame.focus()
    expect(document.activeElement).toBe(frame)
    await act(async () => {
      window.dispatchEvent(new MessageEvent('message', {
        data: { ns: FRAME_KEYS_NS, v: 1, type: 'key', key: 'R', shiftKey: true },
        source: frame.contentWindow,
      }))
    })
    expect(reloads).toBe(0)
    // Once focus is back in the app, R reloads the window as usual.
    transcriptRegion().focus()
    actPress(transcriptRegion(), 'R', { shiftKey: true })
    expect(reloads).toBe(1)
  })
})


describe('Vim mode — the real file viewer registers / only when its find bar can show', () => {
  const realFetch = globalThis.fetch
  afterEach(() => {
    globalThis.fetch = realFetch
  })

  it('does not open find for rendered markdown and opens it in the source view', async () => {
    globalThis.fetch = mock(async () => new Response('# Heading\n\nNeedle in the source\n')) as typeof fetch
    const markdown = { path: 'README.md', name: 'README.md', size: 32, mtime: 1, mime: 'text/markdown' }
    const view = render(
      <div data-focus-region="dock" tabIndex={-1}>
        <TextPreview workspace="demo" file={markdown} view="rendered" />
      </div>,
    )
    const dock = view.container.querySelector<HTMLElement>('[data-focus-region="dock"]')!
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Heading' })).toBeInTheDocument())
    renderMode()
    dock.focus()
    actPress(dock, '/')
    expect(screen.queryByRole('searchbox', { name: 'Find in file' })).toBeNull()

    view.rerender(
      <div data-focus-region="dock" tabIndex={-1}>
        <TextPreview workspace="demo" file={markdown} view="source" />
      </div>,
    )
    await waitFor(() => expect(view.container.querySelector('[data-scroll-capture="true"]')).not.toBeNull())
    // `/` in the rendered view must not leave find open for the source view.
    expect(screen.queryByRole('searchbox', { name: 'Find in file' })).toBeNull()
    dock.focus()
    actPress(dock, '/')
    expect(screen.getByRole('searchbox', { name: 'Find in file' })).toBeInTheDocument()
  })

  it('does not arm find while content loads or the file is deleted or too large', async () => {
    let release = () => {}
    let firstFetch = true
    globalThis.fetch = mock(() => {
      if (!firstFetch) return Promise.resolve(new Response('const loaded = true\n'))
      firstFetch = false
      return new Promise<Response>((resolve) => {
        release = () => resolve(new Response('const loaded = true\n'))
      })
    }) as typeof fetch
    const base = { path: 'big.ts', name: 'big.ts', mtime: 1, mime: 'text/plain' }
    const view = render(
      <div data-focus-region="dock" tabIndex={-1}>
        <TextPreview workspace="demo" file={{ ...base, size: 10 }} />
      </div>,
    )
    const dock = view.container.querySelector<HTMLElement>('[data-focus-region="dock"]')!
    renderMode()
    dock.focus()
    actPress(dock, '/')
    expect(screen.queryByRole('searchbox', { name: 'Find in file' })).toBeNull()
    release()
    await waitFor(() => expect(view.container.querySelector('[data-scroll-capture="true"]')).not.toBeNull())
    expect(screen.queryByRole('searchbox', { name: 'Find in file' })).toBeNull()

    view.rerender(
      <div data-focus-region="dock" tabIndex={-1}>
        <TextPreview workspace="demo" file={{ ...base, size: 9_000_000 }} />
      </div>,
    )
    dock.focus()
    actPress(dock, '/')
    expect(screen.queryByRole('searchbox', { name: 'Find in file' })).toBeNull()
    view.rerender(
      <div data-focus-region="dock" tabIndex={-1}>
        <TextPreview workspace="demo" file={{ ...base, size: 10 }} />
      </div>,
    )
    await waitFor(() => expect(view.container.querySelector('[data-scroll-capture="true"]')).not.toBeNull())
    expect(screen.queryByRole('searchbox', { name: 'Find in file' })).toBeNull()

    view.rerender(
      <div data-focus-region="dock" tabIndex={-1}>
        <TextPreview workspace="demo" file={{ ...base, size: 10, deleted: true }} />
      </div>,
    )
    dock.focus()
    actPress(dock, '/')
    expect(screen.queryByRole('searchbox', { name: 'Find in file' })).toBeNull()
    view.rerender(
      <div data-focus-region="dock" tabIndex={-1}>
        <TextPreview workspace="demo" file={{ ...base, size: 10 }} />
      </div>,
    )
    await waitFor(() => expect(view.container.querySelector('[data-scroll-capture="true"]')).not.toBeNull())
    expect(screen.queryByRole('searchbox', { name: 'Find in file' })).toBeNull()

    dock.focus()
    actPress(dock, '/')
    expect(screen.getByRole('searchbox', { name: 'Find in file' })).toBeInTheDocument()
  })
})

describe('Vim mode — Esc leaves the composer only after its earlier jobs', () => {
  it('closes an open suggestion menu first and keeps focus and the draft', async () => {
    const user = userEvent.setup()
    render(<ComposerArea fileRefs={FILE_REFS} />)
    renderMode()
    const input = screen.getByLabelText('Message input') as HTMLTextAreaElement
    await user.click(input)
    await user.type(input, 'draft @sr')
    expect(screen.getByRole('listbox', { name: 'Reference workspace file' })).toBeInTheDocument()
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('listbox', { name: 'Reference workspace file' })).toBeNull()
    expect(document.activeElement).toBe(input)
    expect(input.value).toBe('draft @sr')
  })

  it('arms and then stops a running turn before it can leave the composer', () => {
    let stopped = 0
    render(<ComposerArea isStreaming onStop={() => { stopped += 1 }} />)
    renderMode()
    const input = screen.getByLabelText('Message input') as HTMLTextAreaElement
    fireEvent.change(input, { target: { value: 'in flight draft' } })
    input.focus()
    actPress(input, 'Escape')
    expect(stopped).toBe(0)
    expect(screen.getByText('esc again to stop')).toBeInTheDocument()
    expect(document.activeElement).toBe(input)
    expect(input.value).toBe('in flight draft')
    actPress(input, 'Escape')
    expect(stopped).toBe(1)
    expect(document.activeElement).toBe(input)
    expect(input.value).toBe('in flight draft')
  })

  it('closes the top layer first and keeps focus and the draft', () => {
    const { rerender } = render(<ComposerArea />)
    renderMode()
    const input = screen.getByLabelText('Message input') as HTMLTextAreaElement
    fireEvent.change(input, { target: { value: 'layer draft' } })
    input.focus()
    let closed = 0
    const layer = pushLayer({ kind: 'transient', close: () => { closed += 1 } })
    actPress(input, 'Escape')
    expect(closed).toBe(1)
    expect(document.activeElement).toBe(input)
    expect(input.value).toBe('layer draft')
    removeLayer(layer)

    let dialogClosed = 0
    const dialog = pushLayer({ kind: 'dialog', close: () => { dialogClosed += 1 } })
    actPress(input, 'Escape')
    expect(dialogClosed).toBe(1)
    expect(document.activeElement).toBe(input)
    expect(input.value).toBe('layer draft')
    removeLayer(dialog)
    rerender(<ComposerArea />)
  })

  it('moves focus out of the composer to the transcript with the draft kept on the last unused Esc', () => {
    render(<ComposerArea />)
    renderMode()
    const input = screen.getByLabelText('Message input') as HTMLTextAreaElement
    fireEvent.change(input, { target: { value: 'keep this draft' } })
    input.focus()
    const event = actPress(input, 'Escape')
    expect(event.defaultPrevented).toBe(true)
    expect(document.activeElement).toBe(transcriptRegion())
    expect(input.value).toBe('keep this draft')
  })

  it('enters another visible area when no transcript is shown, keeping the draft', () => {
    render(
      <>
        <aside data-focus-region="sidebar"><button>Search</button></aside>
        <main id="main">
          <div data-focus-region="composer"><InputComposer onSubmit={() => {}} /></div>
        </main>
      </>,
    )
    renderMode()
    const input = screen.getByLabelText('Message input') as HTMLTextAreaElement
    fireEvent.change(input, { target: { value: 'keep this draft' } })
    input.focus()
    const event = actPress(input, 'Escape')
    expect(event.defaultPrevented).toBe(true)
    expect(document.activeElement?.textContent).toBe('Search')
    expect(input.value).toBe('keep this draft')
  })

  it('skips an inert transcript and enters the dock, keeping the draft', () => {
    render(
      <>
        <main id="main" inert aria-hidden="true">
          <div data-focus-region="transcript" data-region-self="" tabIndex={-1} aria-label="Transcript">
            Hidden transcript
          </div>
        </main>
        <div data-focus-region="dock"><button>Open tab</button></div>
        <div data-focus-region="composer"><InputComposer onSubmit={() => {}} /></div>
      </>,
    )
    renderMode()
    const input = screen.getByLabelText('Message input') as HTMLTextAreaElement
    fireEvent.change(input, { target: { value: 'keep this draft' } })
    input.focus()
    const event = actPress(input, 'Escape')
    expect(event.defaultPrevented).toBe(true)
    expect(document.activeElement?.textContent).toBe('Open tab')
    expect(input.value).toBe('keep this draft')
  })

  it('leaves focus in the composer on Esc when there is no other visible area', () => {
    render(
      <main id="main">
        <div data-focus-region="composer"><InputComposer onSubmit={() => {}} /></div>
      </main>,
    )
    renderMode()
    const input = screen.getByLabelText('Message input') as HTMLTextAreaElement
    fireEvent.change(input, { target: { value: 'keep this draft' } })
    input.focus()
    const event = actPress(input, 'Escape')
    expect(event.defaultPrevented).toBe(false)
    expect(document.activeElement).toBe(input)
    expect(input.value).toBe('keep this draft')
  })

  it('leaves focus in the composer on Esc with Vim mode off', () => {
    render(<ComposerArea />)
    renderMode(false)
    const input = screen.getByLabelText('Message input') as HTMLTextAreaElement
    fireEvent.change(input, { target: { value: 'keep this draft' } })
    input.focus()
    actPress(input, 'Escape')
    expect(document.activeElement).toBe(input)
    expect(input.value).toBe('keep this draft')
  })
})
