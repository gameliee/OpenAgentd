/**
 * Vim mode's find keys over the area in front: `/` runs the registered find
 * opener for that area (or returns to the field of its open bar), `n` / `N`
 * click the step buttons of that bar, and Escape clicks its close button, from the message box area under the
 * chat too.
 *
 * Kept apart from the registry in ``vim-find-target`` so only the lazy key
 * table imports this handler code.
 */
import { activeArea } from './vim-area'
import { vimFindTargetFor } from './vim-find-target'

/** Open the find bar of the area in front; false when that area has none. */
export function openVimFind(): boolean {
  const area = activeArea()
  const region = area?.region.getAttribute('data-focus-region')
  if (!area || !region) return false
  const field = openFindBarIn(area.region)?.querySelector('input')
  if (field) {
    field.focus()
    field.select()
    return true
  }
  const target = vimFindTargetFor(region)
  if (!target) return false
  target.open()
  return true
}

function openFindBarIn(region: HTMLElement): HTMLElement | null {
  const own = region.querySelector<HTMLElement>('[data-find-bar]')
  if (own) return own
  // The transcript's find bar sits beside the transcript region under #main.
  return region.getAttribute('data-focus-region') === 'transcript' ? chatFindBar(region) : null
}

function chatFindBar(region: HTMLElement): HTMLElement | null {
  return region.closest('#main')?.querySelector<HTMLElement>('[data-find-bar]') ?? null
}

/** Press a button of an open find bar; false without one. */
function pressFindButton(bar: HTMLElement | null, label: 'Next match' | 'Previous match' | 'Close find'): boolean {
  const button = bar?.querySelector<HTMLButtonElement>(`[aria-label="${label}"]`)
  if (!button || button.disabled) return false
  button.click()
  return true
}

/** Step the open find bar of the area in front to its next or previous match. */
export function stepVimFind(delta: 1 | -1): boolean {
  const area = activeArea()
  return !!area && pressFindButton(openFindBarIn(area.region), delta > 0 ? 'Next match' : 'Previous match')
}

/** Close the open find bar of the area in front, or the chat's from the message box area. */
export function closeVimFind(): boolean {
  const region = activeArea()?.region
  if (!region) return false
  const messageBox = region.getAttribute('data-focus-region') === 'composer'
  return pressFindButton(messageBox ? chatFindBar(region) : openFindBarIn(region), 'Close find')
}
