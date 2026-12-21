/**
 * Vim mode's motion keys in a scrollable viewer: the key gate presses
 * ArrowDown, ArrowUp, Home or End into the focused viewer, and the viewer
 * steps three text lines (the same step the transcript and preview page
 * take), clamped at both ends. With the mode off the browser's own scroll
 * keys stay in charge.
 */
import type { KeyboardEvent } from 'react'
import { isEditableTarget } from '@/lib/keyboard/is-editable-target'
import { useDisplayPrefsStore } from '@/stores/useDisplayPrefsStore'

/** Text lines one Vim motion step scrolls in a viewer. */
const SCROLL_LINES = 3

export function handleViewerScrollKey(event: KeyboardEvent<HTMLElement>): void {
  if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return
  if (event.shiftKey) return
  const key = event.key
  if (key !== 'ArrowDown' && key !== 'ArrowUp' && key !== 'Home' && key !== 'End') return
  if (!useDisplayPrefsStore.getState().vimMode) return
  // A field inside the rendered content keeps its arrow keys.
  if (isEditableTarget(event.target, false)) return
  const el = event.currentTarget
  if (key === 'Home') {
    el.scrollTop = 0
  } else if (key === 'End') {
    el.scrollTop = Math.max(0, el.scrollHeight - el.clientHeight)
  } else {
    const style = getComputedStyle(el)
    const line = Number.parseFloat(style.lineHeight)
    const size = Number.parseFloat(style.fontSize)
    const px = Number.isFinite(line) && line > 0 ? line : Number.isFinite(size) && size > 0 ? size * 1.5 : 16
    const max = Math.max(0, el.scrollHeight - el.clientHeight)
    el.scrollTop = Math.max(0, Math.min(el.scrollTop + px * SCROLL_LINES * (key === 'ArrowDown' ? 1 : -1), max))
  }
  event.preventDefault()
}
