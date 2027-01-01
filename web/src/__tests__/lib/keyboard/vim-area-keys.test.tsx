/**
 * Vim mode's pane keys: Ctrl+h, j, k, l and Space w then h, j, k, l move to the
 * area left, below, above or right, through the real focus regions. Covers
 * each direction and edge, the leader route only after Space, its box and
 * escape, text fields keeping their keys, the same keys on every OS, Space w
 * still leading after a key move with a button focused, a maximized canvas
 * restoring on a move toward the chat, and after a send leaving focus on the
 * chat. F6 and Shift+F6 stay as they were.
 */
import '@testing-library/jest-dom'
import { afterEach, beforeEach, describe, expect, it, mock } from 'bun:test'
import { act, render } from '@testing-library/react'

import { restoreNavigatorOS, setNavigatorOS } from '@/__tests__/helpers/navigator-os'
import { useFocusRegions } from '@/hooks/use-focus-regions'
import { installDesktopShell } from '@/lib/desktop-shell'
import { _resetKeyboardForTests, registerShortcut } from '@/lib/keyboard/dispatcher'
import { installVimModeBindings } from '@/lib/keyboard/vim-bindings'
import { keepRegionFocus, setSpaceLeaderAfterMove } from '@/lib/keyboard/vim-region-focus'
import { hideVimWriteHint, vimWriteHintElement } from '@/lib/keyboard/vim-hint'
import { VIM_KEY_TABLE } from '@/lib/keyboard/vim-key-table'
import { pendingVimPrefix, pendingVimPrefixPath, resetVimPrefix } from '@/lib/keyboard/vim-prefix'
import { APP_EVENTS } from '@/lib/app-events'
import { useDisplayPrefsStore } from '@/stores/useDisplayPrefsStore'
import { useLayoutStore } from '@/stores/useLayoutStore'

let dispose: (() => void) | null = null

function press(target: EventTarget, key: string, init: KeyboardEventInit = {}) {
  const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init })
  target.dispatchEvent(event)
  return event
}

function actPress(target: EventTarget, key: string, init: KeyboardEventInit = {}) {
  let event!: KeyboardEvent
  act(() => { event = press(target, key, init) })
  return event
}

function renderMode() {
  useDisplayPrefsStore.getState().setVimMode(true)
  dispose = installVimModeBindings()
}

const box = () => document.querySelector<HTMLElement>('[data-vim-next-keys]')

function stripRows(): { key: string; label: string }[] {
  const el = box()
  if (!el) return []
  return [...el.querySelectorAll<HTMLElement>('[data-vim-next-key]')].map((row) => ({
    key: row.getAttribute('data-vim-next-key') ?? '',
    label: row.lastElementChild?.textContent ?? '',
  }))
}

const id = () => (document.activeElement as HTMLElement | null)?.id ?? ''

const regionOfFocus = () => (document.activeElement as Element | null)?.closest('[data-focus-region]')?.getAttribute('data-focus-region') ?? ''

/** The shell's areas in a scrambled DOM order, with the real focus-region hook mounted. */
function AreasHarness() {
  useFocusRegions(true)
  return (
    <>
      <footer data-focus-region="status"><button id="health">Connected</button></footer>
      <div data-focus-region="dock"><button id="tab-a">a.ts</button><button id="tab-git" aria-current="true">Git</button><input id="filter" aria-label="Filter" /></div>
      <nav data-focus-region="sidebar"><button id="row-1">One</button><button id="row-2" aria-current="page">Two</button></nav>
      <div data-focus-region="transcript" data-region-self="" id="transcript" tabIndex={-1}><p>Turn</p></div>
      <div data-focus-region="composer" id="composer">
        <button id="queued">Remove</button>
        <textarea id="input" data-region-entry="" aria-label="Composer" />
        <div id="note" contentEditable suppressContentEditableWarning>Note</div>
      </div>
    </>
  )
}

function renderAreas() {
  render(<AreasHarness />)
  renderMode()
  return {
    status: document.getElementById('health')!,
    dock: document.getElementById('tab-git')!,
    dockFilter: document.getElementById('filter')!,
    sidebar: document.getElementById('row-2')!,
    transcript: document.getElementById('transcript')!,
    composerField: document.getElementById('input') as HTMLTextAreaElement,
    composerButton: document.getElementById('queued')!,
    note: document.getElementById('note')!,
  }
}

/** The desktop window at 1440 × 900: sidebar, chat over message box, canvas. */
function renderWindows() {
  const areas = renderAreas()
  const boxes = { sidebar: [9, 9, 275, 891], transcript: [285, 9, 953, 760], composer: [285, 760, 953, 891], dock: [963, 9, 1431, 891] } as const
  for (const [name, [left, top, right, bottom]] of Object.entries(boxes)) {
    const region = document.querySelector<HTMLElement>(`[data-focus-region="${name}"]`)!
    region.getBoundingClientRect = () => ({ left, top, right, bottom }) as DOMRect
  }
  document.querySelector('footer')!.setAttribute('inert', '')
  return areas
}

beforeEach(() => {
  _resetKeyboardForTests()
  resetVimPrefix()
  hideVimWriteHint()
  setSpaceLeaderAfterMove(false)
  useDisplayPrefsStore.setState({ vimMode: false, vimLeader: ' ' })
})

afterEach(() => {
  dispose?.()
  dispose = null
  _resetKeyboardForTests()
  resetVimPrefix()
  hideVimWriteHint()
  setSpaceLeaderAfterMove(false)
  restoreNavigatorOS()
  useDisplayPrefsStore.setState({ vimMode: false, vimLeader: ' ' })
  document.body.innerHTML = ''
})

describe('Vim mode — Space w moves by direction like Ctrl+h, j, k, l', () => {
  const region = () => document.activeElement?.closest('[data-focus-region]')?.getAttribute('data-focus-region') ?? ''

  /** Press the leader, then w, then the direction, on whatever has focus. */
  const leaderMove = (key: string) => {
    const target = document.activeElement as HTMLElement
    expect(actPress(target, ' ').defaultPrevented).toBe(true)
    expect(pendingVimPrefix()).toBe(' ')
    expect(actPress(target, 'w').defaultPrevented).toBe(true)
    expect(pendingVimPrefixPath()).toEqual(['w'])
    expect(actPress(target, key).defaultPrevented).toBe(true)
    expect(pendingVimPrefix()).toBeNull()
  }

  it('moves left, down, up and right, and stays at the edge without wrapping', () => {
    const areas = renderWindows()
    areas.transcript.focus()
    leaderMove('h')
    expect(region()).toBe('sidebar')
    leaderMove('h')
    expect(region()).toBe('sidebar')
    areas.transcript.focus()
    leaderMove('j')
    expect(region()).toBe('composer')
    leaderMove('j')
    expect(region()).toBe('composer')
    areas.transcript.focus()
    leaderMove('k')
    expect(region()).toBe('transcript')
    leaderMove('l')
    expect(region()).toBe('dock')
    leaderMove('l')
    expect(region()).toBe('dock')
    leaderMove('h')
    expect(region()).toBe('transcript')
  })

  it('removes bare w, w h, w l and w w', () => {
    const areas = renderWindows()
    areas.transcript.focus()
    const bare = actPress(areas.transcript, 'w')
    expect(bare.defaultPrevented).toBe(true)
    expect(pendingVimPrefix()).toBeNull()
    expect(box()).toBeNull()
    expect(vimWriteHintElement()).not.toBeNull()
    hideVimWriteHint()
    actPress(areas.transcript, 'h')
    expect(region()).toBe('transcript')
    actPress(areas.transcript, 'l')
    expect(region()).toBe('transcript')
    actPress(areas.transcript, 'w')
    expect(pendingVimPrefix()).toBeNull()
    expect(region()).toBe('transcript')
  })

  it('keeps Space w working right after a key move, even with a button focused', () => {
    const areas = renderWindows()
    areas.transcript.focus()
    expect(actPress(areas.transcript, 'h', { ctrlKey: true }).defaultPrevented).toBe(true)
    expect(region()).toBe('sidebar')
    expect((document.activeElement as HTMLElement).tagName).toBe('BUTTON')
    leaderMove('l')
    expect(region()).toBe('transcript')
  })

  it('still takes F6 and Shift+F6 area steps, leaving text fields too', () => {
    const areas = renderAreas()
    areas.dock.focus()
    actPress(areas.dock, 'F6', { shiftKey: true })
    expect(id()).toBe('input')
    areas.dock.focus()
    actPress(areas.dock, 'F6')
    expect(id()).toBe('health')
  })

  it('keeps later pane keys as commands after they reach the message box', () => {
    const areas = renderWindows()
    areas.transcript.focus()
    leaderMove('l')
    expect(regionOfFocus()).toBe('dock')
    areas.transcript.focus()
    leaderMove('j')
    expect(regionOfFocus()).toBe('composer')
    leaderMove('k')
    expect(regionOfFocus()).toBe('transcript')
    expect(areas.composerField.value).toBe('')
  })

  it('moves from the chat when a click on its text left nothing focused', () => {
    const areas = renderWindows()
    const clickChat = () => act(() => {
      areas.transcript.querySelector('p')!.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true }))
      ;(document.activeElement as HTMLElement | null)?.blur()
    })

    clickChat()
    actPress(document.body, 'h', { ctrlKey: true })
    expect(region()).toBe('sidebar')
  })
})

describe('Vim mode — the leader w route is inert in text fields', () => {
  it('leaves Space w and its keys to the focused text field', () => {
    const areas = renderWindows()
    const fields: Array<[string, HTMLElement]> = [
      ['textarea', areas.composerField],
      ['input', areas.dockFilter],
      ['contenteditable', areas.note],
    ]
    for (const [name, field] of fields) {
      field.focus()
      const space = actPress(field, ' ')
      expect([name, ' ', space.defaultPrevented, pendingVimPrefix(), id()]).toEqual([name, ' ', false, null, field.id])
      for (const key of ['w', 'h', 'j', 'k', 'l']) {
        const event = actPress(field, key)
        expect([name, key, event.defaultPrevented, pendingVimPrefix(), id()]).toEqual([name, key, false, null, field.id])
      }
    }
    expect(box()).toBeNull()
    expect(vimWriteHintElement()).toBeNull()
  })

  it('still lets F6 leave a text field for the next area', () => {
    const areas = renderAreas()
    areas.composerField.focus()
    actPress(areas.composerField, 'F6')
    expect(id()).toBe('tab-git')
    areas.dockFilter.focus()
    actPress(areas.dockFilter, 'F6', { shiftKey: true })
    expect(id()).toBe('input')
  })
})

describe('Vim mode — the prefix mark while Space w waits', () => {
  const openWindowMenu = (target: HTMLElement) => {
    actPress(target, ' ')
    actPress(target, 'w')
  }

  it('shows the Next keys box with h, j, k and l from the table and waits with no timer', () => {
    const areas = renderAreas()
    areas.transcript.focus()
    const original = globalThis.setTimeout
    const timers: unknown[] = []
    globalThis.setTimeout = ((...args: Parameters<typeof setTimeout>) => {
      timers.push(args[0])
      return original(...args)
    }) as typeof setTimeout
    try {
      openWindowMenu(areas.transcript)
    } finally {
      globalThis.setTimeout = original
    }
    expect(timers).toEqual([])
    expect(pendingVimPrefix()).toBe(' ')
    expect(pendingVimPrefixPath()).toEqual(['w'])

    const el = box()
    expect(el).not.toBeNull()
    expect(el?.getAttribute('role')).toBe('status')
    expect(el?.getAttribute('aria-label')).toBe('Next keys')
    expect(el?.hasAttribute('tabindex')).toBe(false)
    expect(el?.className).toContain('pointer-events-none')
    expect(stripRows()).toEqual([
      { key: 'h', label: 'Move to the area left' },
      { key: 'j', label: 'Move to the area below' },
      { key: 'k', label: 'Move to the area above' },
      { key: 'l', label: 'Move to the area right' },
    ])
    for (const row of stripRows()) {
      expect(VIM_KEY_TABLE.some((entry) => entry.label === row.label && entry.keys.includes(row.key))).toBe(true)
    }
  })

  it('cancels the wait on Escape without closing anything else', () => {
    const areas = renderAreas()
    areas.transcript.focus()
    const shortcut = mock(() => {})
    registerShortcut({ key: 'Escape' }, shortcut)
    openWindowMenu(areas.transcript)
    expect(box()).not.toBeNull()
    const away = actPress(areas.transcript, 'Escape')
    expect(away.defaultPrevented).toBe(true)
    expect(pendingVimPrefix()).toBeNull()
    expect(box()).toBeNull()
    expect(shortcut).not.toHaveBeenCalled()
    expect(id()).toBe('transcript')
  })

  it('drops a prefix that matches nothing at once and lets a non-table key act as itself', () => {
    const areas = renderAreas()
    const arrows: string[] = []
    areas.transcript.addEventListener('keydown', (event) => {
      if ((event as KeyboardEvent).key.startsWith('Arrow')) arrows.push((event as KeyboardEvent).key)
    })
    areas.transcript.focus()
    openWindowMenu(areas.transcript)
    expect(pendingVimPrefix()).toBe(' ')
    expect(box()).not.toBeNull()
    const jumped = actPress(areas.transcript, 'ArrowDown')
    expect(jumped.defaultPrevented).toBe(false)
    expect(pendingVimPrefix()).toBeNull()
    expect(box()).toBeNull()
    expect(arrows).toEqual(['ArrowDown'])
    expect(id()).toBe('transcript')

    // An unbound key is swallowed with the quiet write hint instead.
    openWindowMenu(areas.transcript)
    expect(box()).not.toBeNull()
    const unbound = actPress(areas.transcript, 'x')
    expect(unbound.defaultPrevented).toBe(true)
    expect(pendingVimPrefix()).toBeNull()
    expect(box()).toBeNull()
    expect(vimWriteHintElement()).not.toBeNull()
  })

  it('clears the box and runs the move when Space w is followed by its listed key', () => {
    const areas = renderWindows()
    areas.transcript.focus()
    openWindowMenu(areas.transcript)
    expect(box()).not.toBeNull()
    const moved = actPress(areas.transcript, 'l')
    expect(moved.defaultPrevented).toBe(true)
    expect(pendingVimPrefix()).toBeNull()
    expect(box()).toBeNull()
    expect(regionOfFocus()).toBe('dock')
  })
})

describe('Vim mode — Space w is the same keys on every OS', () => {
  it('moves the same way on macOS, Windows and Linux with no Control chord', () => {
    const areas = renderWindows()
    for (const os of ['macos', 'windows', 'linux'] as const) {
      setNavigatorOS(os)
      areas.transcript.focus()
      actPress(areas.transcript, ' ')
      expect([os, pendingVimPrefix()]).toEqual([os, ' '])
      actPress(areas.transcript, 'w')
      actPress(areas.transcript, 'l')
      expect([os, regionOfFocus()]).toEqual([os, 'dock'])

      areas.transcript.focus()
      actPress(areas.transcript, ' ')
      actPress(areas.transcript, 'w')
      expect([os, pendingVimPrefixPath()]).toEqual([os, ['w']])
      actPress(areas.transcript, 'h')
      expect([os, regionOfFocus()]).toEqual([os, 'sidebar'])

      // Ctrl+w and Cmd+w are modifier chords: never the leader route.
      for (const mod of [{ ctrlKey: true }, { metaKey: true }]) {
        areas.transcript.focus()
        actPress(areas.transcript, 'w', mod)
        expect([os, mod, pendingVimPrefix(), box()]).toEqual([os, mod, null, null])
      }
    }
  })
})

// As in LazyVim, Ctrl+h, j, k, l move between windows.
describe('Vim mode — Ctrl+h, j, k, l window moves', () => {
  const region = () => document.activeElement?.closest('[data-focus-region]')?.getAttribute('data-focus-region')
  const move = (key: string) => actPress(document.activeElement as HTMLElement, key, { ctrlKey: true })

  it('moves to the area in that direction on every OS and stays at the edge', () => {
    const areas = renderWindows()
    for (const os of ['macos', 'windows', 'linux'] as const) {
      setNavigatorOS(os)
      areas.sidebar.focus()
      const seen = ['l', 'j', 'j', 'k', 'l', 'l', 'h', 'h', 'h'].map((key) => {
        expect(move(key).defaultPrevented).toBe(true)
        return region()
      })
      expect([os, seen]).toEqual([os, ['transcript', 'composer', 'composer', 'transcript', 'dock', 'dock', 'transcript', 'sidebar', 'sidebar']])
    }
  })

  // One chord, one letter, whatever Caps Lock or the layout says.
  it('moves with Caps Lock on and on a layout without Latin letters', () => {
    const areas = renderWindows()
    areas.sidebar.focus()
    actPress(areas.sidebar, 'L', { ctrlKey: true, code: 'KeyL' })
    expect(region()).toBe('transcript')
    actPress(document.activeElement as HTMLElement, 'р', { ctrlKey: true, code: 'KeyH' })
    expect(region()).toBe('sidebar')
  })

  // The desktop app hides the focus ring after a click until the keyboard
  // moves focus (design/foundations.md → Focus).
  it('draws the desktop focus ring after a click once a Vim key moves areas', () => {
    const areas = renderWindows()
    const platform = navigator.platform
    const win = window as unknown as { __TAURI_INTERNALS__?: unknown }
    setNavigatorOS('macos')
    win.__TAURI_INTERNALS__ = {}
    const uninstall = installDesktopShell()
    const modality = () => document.documentElement.getAttribute('data-input-modality')
    try {
      for (const step of [() => actPress(areas.sidebar, 'l', { ctrlKey: true }), () => { areas.transcript.focus(); actPress(areas.transcript, ' '); actPress(areas.transcript, 'w'); actPress(areas.transcript, 'l') }]) {
        areas.sidebar.focus()
        act(() => { window.dispatchEvent(new Event('pointerdown')) })
        expect(modality()).toBe('pointer')
        step()
        expect(modality()).toBe('keyboard')
      }
    } finally {
      uninstall()
      delete win.__TAURI_INTERNALS__
      Object.defineProperty(navigator, 'platform', { value: platform, configurable: true, writable: true })
    }
  })

  // design/foundations.md → Focus: shortcuts never draw the ring, and putting
  // focus back after a session step is one.
  it('leaves the desktop focus ring hidden when a session step puts focus back', () => {
    const areas = renderWindows()
    areas.transcript.focus()
    document.documentElement.setAttribute('data-shell', 'desktop')
    document.documentElement.setAttribute('data-input-modality', 'pointer')
    try {
      const restore = keepRegionFocus()
      areas.transcript.blur()
      act(() => { restore() })
      expect(region()).toBe('transcript')
      expect(document.documentElement.getAttribute('data-input-modality')).toBe('pointer')
    } finally {
      document.documentElement.removeAttribute('data-shell')
      document.documentElement.removeAttribute('data-input-modality')
    }
  })

  // An empty new chat draws no transcript; its message box is the chat.
  it('moves from the chat on an empty new chat with nothing focused', () => {
    const areas = renderWindows()
    areas.transcript.removeAttribute('data-focus-region')
    // Each key follows a click on the blank chat pane, which holds no area yet.
    const chat = document.body.appendChild(document.createElement('div'))
    chat.setAttribute('data-pane', 'transcript')
    const seen = ['h', 'j', 'k', 'l'].map((key) => {
      chat.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true }))
      ;(document.activeElement as HTMLElement | null)?.blur()
      actPress(document.body, key, { ctrlKey: true })
      return region()
    })
    expect(seen).toEqual(['sidebar', 'composer', undefined, 'dock'])
    expect(document.activeElement).not.toBe(areas.composerField)
  })

  // The sidebar marks an unsaved draft's row current, and that row is no control.
  it('passes over a current row that cannot take focus', () => {
    const areas = renderWindows()
    areas.sidebar.removeAttribute('aria-current')
    areas.sidebar.parentElement!.insertAdjacentHTML('beforeend', '<div aria-current="page">New session</div>')
    areas.transcript.focus()
    move('h')
    expect(id()).toBe('row-1')
  })

  it('leaves the chord to a text field', () => {
    const areas = renderWindows()
    areas.composerField.focus()
    move('h')
    expect(document.activeElement).toBe(areas.composerField)
  })

  it('types into a terminal shell on moving in, and enters no text field', () => {
    const areas = renderWindows()
    const dock = document.querySelector('[data-focus-region="dock"]')!
    areas.transcript.focus()
    // A canvas whose first control is a text field.
    for (const button of dock.querySelectorAll('button')) button.disabled = true
    move('l')
    expect(document.activeElement).toBe(dock as HTMLElement)

    dock.insertAdjacentHTML('beforeend', '<div class="xterm"><textarea id="shell"></textarea></div>')
    areas.transcript.focus()
    move('l')
    expect(document.activeElement).toBe(document.getElementById('shell'))
    move('h')
    expect(region()).toBe('transcript')
  })

  it('does nothing of its own while Vim mode is off', () => {
    const areas = renderWindows()
    act(() => {
      dispose?.()
      dispose = null
    })
    areas.sidebar.focus()
    move('l')
    expect(document.activeElement).toBe(areas.sidebar)
  })

  it('restores a maximized canvas and lands in the chat on a move toward it', async () => {
    const areas = renderWindows()
    const transcript = document.querySelector<HTMLElement>('[data-focus-region="transcript"]')!
    const composer = document.querySelector<HTMLElement>('[data-focus-region="composer"]')!
    const stopInert = () => { transcript.removeAttribute('inert'); composer.removeAttribute('inert') }
    transcript.setAttribute('inert', '')
    composer.setAttribute('inert', '')
    useLayoutStore.setState({ dockMaximized: true })
    const unsubscribe = useLayoutStore.subscribe((state) => { if (!state.dockMaximized) stopInert() })
    try {
      areas.dock.focus()
      move('h')
      // The restore happens in a store update; the move follows a frame later.
      await act(async () => { await new Promise<void>((resolve) => requestAnimationFrame(() => resolve())) })
      expect(useLayoutStore.getState().dockMaximized).toBe(false)
      expect(region()).toBe('transcript')
    } finally {
      unsubscribe()
      useLayoutStore.setState({ dockMaximized: false })
      stopInert()
    }
  })
})

describe('Vim mode — after a send, focus leaves the box for the chat', () => {
  it('puts focus on the chat transcript on a send and returns to the composer on i', () => {
    const areas = renderWindows()
    const focusComposer = () => areas.composerField.focus()
    window.addEventListener('focus-chat-input', focusComposer)
    let nextFrame = 0
    const restoreFrame = globalThis.requestAnimationFrame
    globalThis.requestAnimationFrame = ((cb: FrameRequestCallback) => {
      nextFrame += 1
      const id = restoreFrame(cb)
      return id
    }) as typeof requestAnimationFrame
    try {
      areas.composerField.focus()
      expect(document.activeElement).toBe(areas.composerField)
      act(() => { window.dispatchEvent(new Event(APP_EVENTS.vimAfterSend)) })
      expect(regionOfFocus()).toBe('transcript')
      expect(document.activeElement).toBe(areas.transcript)
      const i = actPress(areas.transcript, 'i')
      expect(i.defaultPrevented).toBe(true)
      expect(document.activeElement).toBe(areas.composerField)
      expect(nextFrame).toBe(0)
    } finally {
      globalThis.requestAnimationFrame = restoreFrame
      window.removeEventListener('focus-chat-input', focusComposer)
    }
  })
})

// The ask: "I'm telling you the `ctrl hjkl` doesn't work." A click that leaves
// focus on the page body still makes its pane the current one.
describe('Vim mode — the clicked pane is current', () => {
  /** A click where nothing is focusable: the press, and focus falling to the body. */
  function clickBlank(target: Element) {
    act(() => {
      target.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true }))
      ;(document.activeElement as HTMLElement | null)?.blur()
    })
  }

  function renderPanes() {
    render(
      <>
        <div data-pane="sidebar"><header id="side-head">Sessions</header><nav data-focus-region="sidebar"><button aria-current="page" id="row">One</button></nav></div>
        <main data-pane="transcript"><header id="chat-head">Chat</header><div data-focus-region="transcript" data-region-self="" id="transcript" tabIndex={-1}><p id="turn">Turn</p></div></main>
        <div data-pane="dock"><div data-focus-region="dock"><p id="empty">No tab open</p><button id="tab" aria-current="true">a.ts</button></div></div>
      </>,
    )
    // Happy DOM has no layout: give the three panes their places.
    for (const [name, left] of [['sidebar', 0], ['transcript', 100], ['dock', 200]] as const) {
      const region = document.querySelector<HTMLElement>(`[data-focus-region="${name}"]`)!
      region.getBoundingClientRect = () => new DOMRect(left, 0, 100, 100)
    }
    renderMode()
    return (id: string) => document.getElementById(id)!
  }

  const area = () => document.activeElement?.closest('[data-focus-region]')?.getAttribute('data-focus-region')

  it.each([
    ['chat text, Ctrl+h', 'turn', 'h', 'sidebar'],
    ['empty canvas space, Ctrl+h', 'empty', 'h', 'transcript'],
    ['the sidebar header, Ctrl+l', 'side-head', 'l', 'transcript'],
    ['the chat header, Ctrl+l', 'chat-head', 'l', 'dock'],
  ])('after a click on %s moves from that pane', (_where, id, key, expected) => {
    const at = renderPanes()
    at(id === 'turn' ? 'tab' : 'transcript').focus()
    clickBlank(at(id))
    actPress(document.body, key, { ctrlKey: true })
    expect(area()).toBe(expected)
  })

  it('a click outside every pane leaves the current one', () => {
    const at = renderPanes()
    clickBlank(at('empty'))
    clickBlank(document.body)
    actPress(document.body, 'h', { ctrlKey: true })
    expect(area()).toBe('transcript')
  })
})
