/**
 * Vim mode's motion keys: they press the arrow, Home or End key into the
 * area in front, so each area's own
 * arrow handling answers (the sidebar row walker, a tablist's arrow keys,
 * the transcript's three-line scroll).
 *
 * The area in front is the one ``vim-area`` names. A key is dispatched on the
 * focused element inside that area (so a row, tab or widget sees it first),
 * else on the area itself, entered first when nothing there has focus.
 *
 * The preview page runs on another origin, so a synthetic arrow cannot
 * reach its document. When that page is the dock's content, j and k ask its
 * registered target to scroll three lines; when the preview frame itself is
 * focused, gg/G ask it to go to the top or bottom instead; a control in the
 * dock keeps its own Home and End.
 */
import { focusChatComposer } from '@/lib/focus/chat-input'
import { markKeyboardNavigation } from '@/lib/desktop-shell'
import { adjacentRegion, enterRegion, visibleRegions } from '@/lib/focus-regions'

import { activeArea } from './vim-area'
import { isEditableTarget } from './is-editable-target'
import { enterRegionForCommands } from './vim-region-focus'
import { VIM_SCROLL_LINES } from './scroll-step'
import { vimPreviewTarget } from './vim-preview'

export type VimMotionKey = 'ArrowDown' | 'ArrowUp' | 'ArrowLeft' | 'ArrowRight' | 'Home' | 'End'

/** Press the mapped arrow, Home or End key into the area in front. */
export function pressIntoArea(key: VimMotionKey): boolean {
  const area = activeArea()
  if (!area) return false
  const preview = vimPreviewTarget()
  if (preview && area.region.getAttribute('data-focus-region') === 'dock' && (key === 'ArrowDown' || key === 'ArrowUp')) {
    preview.scrollByLines((key === 'ArrowDown' ? 1 : -1) * VIM_SCROLL_LINES)
    return true
  }
  if (preview && area.target instanceof HTMLIFrameElement && (key === 'Home' || key === 'End')) {
    preview.scrollToEdge(key === 'Home' ? 'top' : 'bottom')
    return true
  }
  // Clicked but not focused: enter the pane, so its own arrow handling answers.
  const target = !area.region.contains(document.activeElement) && !area.region.hasAttribute('data-region-self')
    ? enterRegionForCommands(area.region)
    : area.target
  // A terminal just entered: the press that reached it must not run in its shell.
  if (target !== area.target && isEditableTarget(target, false)) return true
  target.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }))
  return true
}

/** ``w`` then ``h`` or ``l``: the neighbour of the area in front. */
export function moveToArea(delta: 1 | -1): void {
  const region = adjacentRegion(delta, activeArea()?.region ?? null)
  if (!region) return
  markKeyboardNavigation()
  enterRegionForCommands(region)
}

/** Put focus in the composer so the next keys are words. */
export function focusComposer(): void {
  // A canvas covering the chat leaves it inert; its strip's way back is inert otherwise.
  const wayBack = document.querySelector<HTMLButtonElement>('[data-cover-chat] button')
  if (!wayBack || wayBack.closest('[inert]')) {
    focusChatComposer()
    return
  }
  wayBack.click()
  requestAnimationFrame(focusChatComposer)
}

/** Move focus out of the composer to another visible area, leaving its draft in place. */
export function leaveComposer(): boolean {
  if (typeof document === 'undefined') return false
  const regions = visibleRegions().filter((region) => region.getAttribute('data-focus-region') !== 'composer')
  const target = regions.find((region) => region.getAttribute('data-focus-region') === 'transcript') ?? regions[0]
  if (!target) return false
  enterRegion(target)
  return document.activeElement === target || target.contains(document.activeElement)
}
