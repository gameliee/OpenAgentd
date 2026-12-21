/**
 * Vim mode never runs on mobile: a phone layout, a touch screen and the
 * mobile app keep normal typing even when the stored switch is on, and
 * turning a window into the phone layout turns the mode off.
 * Source: the captain's reply on the fork card — "there should be NO vim mode on mobile".
 */
import '@testing-library/jest-dom'
import { afterEach, beforeEach, describe, expect, it } from 'bun:test'
import { act, cleanup, render, screen } from '@testing-library/react'

import { KeyboardShortcutsSheet } from '@/components/KeyboardShortcutsSheet'
import { _resetKeyboardForTests } from '@/lib/keyboard/dispatcher'
import { installVimModeBindings } from '@/lib/keyboard/vim-bindings'
import { hideVimWriteHint, vimWriteHintElement } from '@/lib/keyboard/vim-hint'
import { useDisplayPrefsStore } from '@/stores/useDisplayPrefsStore'
import { useUIStore } from '@/stores/useUIStore'

const REAL_MATCH_MEDIA = window.matchMedia
const REAL_PLATFORM = Object.getOwnPropertyDescriptor(window.navigator, 'platform')
const REAL_UA = Object.getOwnPropertyDescriptor(window.navigator, 'userAgent')
const REAL_TOUCH = Object.getOwnPropertyDescriptor(window.navigator, 'maxTouchPoints')

type Matches = (query: string) => boolean

function fakeMedia(matches: Matches) {
  const listeners = new Map<string, Set<() => void>>()
  const lists = new Map<string, MediaQueryList>()
  const matchMedia = ((query: string) => {
    let list = lists.get(query)
    if (!list) {
      const set = new Set<() => void>()
      listeners.set(query, set)
      list = {
        get matches() { return matches(query) },
        media: query,
        onchange: null,
        addEventListener: (_type: string, cb: EventListenerOrEventListenerObject) => {
          if (typeof cb === 'function') set.add(cb as () => void)
        },
        removeEventListener: (_type: string, cb: EventListenerOrEventListenerObject) => {
          if (typeof cb === 'function') set.delete(cb as () => void)
        },
        addListener: (cb: () => void) => { set.add(cb) },
        removeListener: (cb: () => void) => { set.delete(cb) },
        dispatchEvent: () => false,
      } as unknown as MediaQueryList
      lists.set(query, list)
    }
    return list
  }) as typeof window.matchMedia
  return {
    matchMedia,
    notify() {
      for (const set of listeners.values()) for (const cb of set) cb()
    },
  }
}

function press(key: string) {
  let event!: KeyboardEvent
  act(() => {
    event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })
    document.body.dispatchEvent(event)
  })
  return event
}

let dispose: (() => void) | null = null

beforeEach(() => {
  _resetKeyboardForTests()
  useDisplayPrefsStore.setState({ vimMode: true })
  useUIStore.getState().closeAll()
})

afterEach(() => {
  dispose?.()
  dispose = null
  hideVimWriteHint()
  cleanup()
  _resetKeyboardForTests()
  useUIStore.getState().closeAll()
  useDisplayPrefsStore.setState({ vimMode: false })
  window.matchMedia = REAL_MATCH_MEDIA
  if (REAL_PLATFORM) Object.defineProperty(window.navigator, 'platform', REAL_PLATFORM)
  if (REAL_UA) Object.defineProperty(window.navigator, 'userAgent', REAL_UA)
  if (REAL_TOUCH) Object.defineProperty(window.navigator, 'maxTouchPoints', REAL_TOUCH)
  delete (window as unknown as { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__
})

describe('Vim mode on mobile', () => {
  it('keeps bare keys normal in a phone layout even when Vim mode is stored on', () => {
    window.matchMedia = fakeMedia((query) => query === '(pointer: fine)' || query.includes('max-width')).matchMedia
    dispose = installVimModeBindings()
    const x = press('x')
    expect(x.defaultPrevented).toBe(false)
    expect(vimWriteHintElement()).toBeNull()
    press(' ')
    expect(document.querySelector('[data-vim-next-keys]')).toBeNull()
  })

  it('keeps bare keys normal on a touch screen even when Vim mode is stored on', () => {
    window.matchMedia = fakeMedia((query) => query === '(pointer: coarse)').matchMedia
    dispose = installVimModeBindings()
    const x = press('x')
    expect(x.defaultPrevented).toBe(false)
    expect(vimWriteHintElement()).toBeNull()
  })

  it('keeps bare keys normal in the mobile app even with a fine pointer and Vim mode stored on', () => {
    window.matchMedia = fakeMedia((query) => query === '(pointer: fine)').matchMedia
    ;(window as unknown as { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__ = {}
    Object.defineProperty(window.navigator, 'platform', { configurable: true, value: 'iPhone' })
    Object.defineProperty(window.navigator, 'userAgent', { configurable: true, value: 'Mozilla/5.0 (iPhone)' })
    dispose = installVimModeBindings()
    const x = press('x')
    expect(x.defaultPrevented).toBe(false)
    expect(vimWriteHintElement()).toBeNull()
  })

  it('turns Vim bindings off when the window becomes a phone layout', () => {
    let phone = false
    const media = fakeMedia((query) => query === '(pointer: fine)' || (phone && query.includes('max-width')))
    window.matchMedia = media.matchMedia
    dispose = installVimModeBindings()
    press('x')
    expect(vimWriteHintElement()).not.toBeNull()
    hideVimWriteHint()
    phone = true
    act(() => media.notify())
    const x = press('x')
    expect(x.defaultPrevented).toBe(false)
    expect(vimWriteHintElement()).toBeNull()
    press(' ')
    expect(document.querySelector('[data-vim-next-keys]')).toBeNull()
  })

  it('hides the shortcuts sheet Vim keybindings section in a phone layout even when Vim mode is stored on', async () => {
    window.matchMedia = fakeMedia((query) => query === '(pointer: fine)' || query.includes('max-width')).matchMedia
    act(() => useUIStore.getState().toggleShortcutsHelp())
    render(<KeyboardShortcutsSheet />)
    const sheet = await screen.findByRole('dialog', { name: 'Keyboard shortcuts' })
    expect(sheet.textContent).not.toContain('Vim keybindings')
  })
})
