/**
 * Vim mode's find keys over the area in front: `/` runs the registered find
 * opener for that area (or returns to the field of its open bar), `n` / `N`
 * click the step buttons of that bar, and Escape clicks its close button.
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
  if (region.getAttribute('data-focus-region') === 'transcript') {
    return region.closest('#main')?.querySelector<HTMLElement>('[data-find-bar]') ?? null
  }
  return null
}

/** Press a button of the open find bar in the area in front; false without one. */
function pressFindButton(label: 'Next match' | 'Previous match' | 'Close find'): boolean {
  const area = activeArea()
  if (!area) return false
  const button = openFindBarIn(area.region)?.querySelector<HTMLButtonElement>(`[aria-label="${label}"]`)
  if (!button || button.disabled) return false
  button.click()
  return true
}

/** Step the open find bar of the area in front to its next or previous match. */
export function stepVimFind(delta: 1 | -1): boolean {
  return pressFindButton(delta > 0 ? 'Next match' : 'Previous match')
}

/** Close the open find bar of the area in front. */
export function closeVimFind(): boolean {
  return pressFindButton('Close find')
}
