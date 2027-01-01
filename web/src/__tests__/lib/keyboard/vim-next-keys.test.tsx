/**
 * Vim mode's next-keys box. It shows the next keys
 * sorted, as a which-key box at the lower right. The leader
 * lists commands and groups only, rows sort groups last and letters before
 * symbols, tab rows appear only when a canvas tab can answer them, and every
 * key still does what it did.
 */
import '@testing-library/jest-dom'
import { afterEach, beforeEach, describe, expect, it } from 'bun:test'
import { act, render, screen } from '@testing-library/react'

import { useAutoFollowScroll } from '@/hooks/useAutoFollowScroll'
import { _resetKeyboardForTests } from '@/lib/keyboard/dispatcher'
import { installVimModeBindings } from '@/lib/keyboard/vim-bindings'
import { setVimCanvasTabActions } from '@/lib/keyboard/vim-canvas-tabs'
import { hideVimWriteHint, vimWriteHintElement } from '@/lib/keyboard/vim-hint'
import { pendingVimPrefix, resetVimPrefix } from '@/lib/keyboard/vim-prefix'
import { useDisplayPrefsStore } from '@/stores/useDisplayPrefsStore'

let dispose: (() => void) | null = null
let hook: ReturnType<typeof useAutoFollowScroll> | null = null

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

function actPressKey(target: EventTarget, key: string) {
  return actPress(target, key, { shiftKey: /^[A-Z]$/.test(key) })
}

const box = () => document.querySelector<HTMLElement>('[data-vim-next-keys]')

/** The box as read: its rows in order, each ``[key, label]``. */
function rows(): [string, string][] {
  return [...(box()?.querySelectorAll<HTMLElement>('[data-vim-next-key]') ?? [])].map((row) => [
    row.querySelector('kbd')?.textContent ?? '',
    row.lastElementChild?.textContent ?? '',
  ])
}

const title = () => box()?.firstElementChild?.textContent ?? null
const footer = () => box()?.lastElementChild?.textContent ?? null

const openCanvas = () => setVimCanvasTabActions({ stepTabs: () => {}, openTab: () => {} })

const LEADER_ROWS: [string, string][] = [
  ['r', 'Reload the preview page'],
  ['R', 'Reload the window'],
  ['/', 'Find in the area in front'],
  [':', 'Command palette'],
  ['?', 'Keyboard shortcuts'],
  ['g', '+go to'],
  ['w', '+areas'],
]

function TranscriptHarness() {
  hook = useAutoFollowScroll({ totalLen: 1, isEmpty: false })
  return (
    <div
      ref={hook.scrollRef}
      data-testid="transcript"
      data-focus-region="transcript"
      data-region-self=""
      tabIndex={-1}
      style={{ lineHeight: '20px' }}
    >
      <div ref={hook.contentRef}>turn</div>
    </div>
  )
}

function renderTranscript() {
  render(<TranscriptHarness />)
  const el = screen.getByTestId('transcript')
  el.style.lineHeight = '20px'
  Object.defineProperty(el, 'scrollHeight', { value: 1000, configurable: true, writable: true })
  Object.defineProperty(el, 'clientHeight', { value: 100, configurable: true, writable: true })
  el.scrollTop = 0
  el.focus()
  return el
}

function renderMode() {
  useDisplayPrefsStore.getState().setVimMode(true)
  dispose = installVimModeBindings()
}

beforeEach(() => {
  _resetKeyboardForTests()
  resetVimPrefix()
  hideVimWriteHint()
  setVimCanvasTabActions(null)
  useDisplayPrefsStore.setState({ vimMode: false, vimLeader: ' ' })
})

afterEach(() => {
  dispose?.()
  dispose = null
  _resetKeyboardForTests()
  resetVimPrefix()
  hideVimWriteHint()
  setVimCanvasTabActions(null)
  useDisplayPrefsStore.setState({ vimMode: false, vimLeader: ' ' })
  document.body.innerHTML = ''
  hook = null
})

describe('Vim mode — the next-keys box', () => {
  it('lists the leader’s commands, then its groups, under the prefix, taking no pointer or focus', () => {
    const transcript = renderTranscript()
    renderMode()
    expect(box()).toBeNull()

    expect(actPress(transcript, ' ').defaultPrevented).toBe(true)
    expect(pendingVimPrefix()).toBe(' ')

    expect(title()).toBe('Space')
    expect(rows()).toEqual(LEADER_ROWS)
    expect(footer()).toBe('esc close')
    const el = box()
    expect(el).toHaveAttribute('role', 'status')
    expect(el).toHaveAttribute('aria-label', 'Next keys')
    expect(el).toHaveClass('pointer-events-none', 'fixed', 'right-4')
    expect(el?.querySelector('button, input, select, a[href], [tabindex]')).toBeNull()
  })

  it('titles a group level with the pressed keys and offers back only below the leader', () => {
    openCanvas()
    const transcript = renderTranscript()
    renderMode()
    actPress(transcript, ' ')

    actPressKey(transcript, 'g')
    expect(title()).toBe('Space g')
    expect(rows()).toEqual([
      ['1-9', 'Open canvas tab (9: last)'],
      ['g', 'Go to the first item'],
      ['i', 'Write a message from anywhere'],
      ['t', 'Go to the next canvas tab'],
      ['T', 'Go to the previous canvas tab'],
    ])
    expect(footer()).toBe('esc closebs back')

    actPress(transcript, 'Backspace')
    expect(title()).toBe('Space')
    expect(rows()).toEqual(LEADER_ROWS)

    actPressKey(transcript, 'w')
    expect(title()).toBe('Space w')
    expect(rows()).toEqual([
      ['h', 'Move to the area left'],
      ['j', 'Move to the area below'],
      ['k', 'Move to the area above'],
      ['l', 'Move to the area right'],
    ])

    expect(actPress(transcript, 'Escape').defaultPrevented).toBe(true)
    expect(box()).toBeNull()

    // Bare w no longer opens a prefix: it is swallowed with the write hint.
    actPressKey(transcript, 'w')
    expect(pendingVimPrefix()).toBeNull()
    expect(box()).toBeNull()
    expect(vimWriteHintElement()).not.toBeNull()
    hideVimWriteHint()
  })

  it('leaves out the tab rows while no canvas tab could answer them', () => {
    const transcript = renderTranscript()
    renderMode()

    actPressKey(transcript, 'g')

    expect(title()).toBe('g')
    expect(rows()).toEqual([
      ['g', 'Go to the first item'],
      ['i', 'Write a message from anywhere'],
    ])
  })

  it('still runs a key the leader menu does not list', () => {
    const transcript = renderTranscript()
    transcript.scrollTop = 300
    renderMode()

    actPress(transcript, ' ')
    actPress(transcript, 'j')

    expect(box()).toBeNull()
    expect(transcript.scrollTop).toBe(360)
  })

  it('ends the wait on an unbound key, which shows the write hint in the same corner', () => {
    const transcript = renderTranscript()
    renderMode()
    actPressKey(transcript, 'g')

    actPress(transcript, 'x')

    expect(pendingVimPrefix()).toBeNull()
    expect(box()).toBeNull()
    expect(vimWriteHintElement()).toHaveClass('fixed', 'right-4')
  })

  it('titles the box with the recorded leader key', () => {
    const transcript = renderTranscript()
    renderMode()
    useDisplayPrefsStore.setState({ vimLeader: ',' })

    actPress(transcript, ',')

    expect(title()).toBe(',')
    expect(rows()).toEqual(LEADER_ROWS)
  })

  it('stops Space paging the transcript while the mode is on', () => {
    const transcript = renderTranscript()
    transcript.scrollTop = 300
    renderMode()

    const event = actPress(transcript, ' ')
    expect(event.defaultPrevented).toBe(true)
    expect(transcript.scrollTop).toBe(300)
    expect(pendingVimPrefix()).toBe(' ')
    expect(box()).not.toBeNull()
    actPress(transcript, 'Escape')

    useDisplayPrefsStore.setState({ vimLeader: ',' })
    const swallowed = actPress(transcript, ' ')
    expect(swallowed.defaultPrevented).toBe(true)
    expect(transcript.scrollTop).toBe(300)
    expect(pendingVimPrefix()).toBeNull()
    expect(vimWriteHintElement()).not.toBeNull()
  })
})
