/**
 * Vim mode's motion keys in a scrollable viewer or dock view: the key gate
 * presses ArrowDown, ArrowUp, Home or End into the focused scroller, and it
 * steps three text lines through the shared scroll helper, clamped at both
 * ends. With the mode off the browser's own scroll keys stay in charge.
 *
 * A windowed viewer (``LineWindow``) measures rows as it draws them, so its
 * end moves just after End jumps there: End follows it for a few frames.
 */
import type { KeyboardEvent } from 'react'
import { isEditableTarget } from '@/lib/keyboard/is-editable-target'
import { isVimModeAvailable } from '@/lib/keyboard/frames'
import { scrollByLines, VIM_SCROLL_LINES } from '@/lib/keyboard/scroll-step'
import { useDisplayPrefsStore } from '@/stores/useDisplayPrefsStore'

/** Frames End keeps to the end while the rows drawn there are measured. */
const END_FRAMES = 4
const followingEnd = new WeakMap<HTMLElement, number>()

function scrollToEnd(el: HTMLElement, frames: number): void {
  el.scrollTop = Math.max(0, el.scrollHeight - el.clientHeight)
  if (frames > 0) followingEnd.set(el, requestAnimationFrame(() => scrollToEnd(el, frames - 1)))
}

export function handleViewerScrollKey(event: KeyboardEvent<HTMLElement>): void {
  if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return
  if (event.shiftKey) return
  const key = event.key
  if (key !== 'ArrowDown' && key !== 'ArrowUp' && key !== 'Home' && key !== 'End') return
  if (!useDisplayPrefsStore.getState().vimMode || !isVimModeAvailable()) return
  // A field inside the rendered content keeps its arrow keys.
  if (isEditableTarget(event.target, false)) return
  const el = event.currentTarget
  cancelAnimationFrame(followingEnd.get(el) ?? 0)
  if (key === 'Home') {
    el.scrollTop = 0
  } else if (key === 'End') {
    scrollToEnd(el, END_FRAMES)
  } else {
    scrollByLines(el, (key === 'ArrowDown' ? 1 : -1) * VIM_SCROLL_LINES)
  }
  event.preventDefault()
}
