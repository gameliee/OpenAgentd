/**
 * Vim mode's find keys over the area in front: `/` runs the registered find
 * opener for that area, and `n` / `N` click the step buttons of its open
 * find bar, the same handlers its Enter and Shift+Enter use.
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

/** Step the open find bar of the area in front to its next or previous match. */
export function stepVimFind(delta: 1 | -1): boolean {
  const area = activeArea()
  if (!area) return false
  const bar = openFindBarIn(area.region)
  if (!bar) return false
  const label = delta > 0 ? 'Next match' : 'Previous match'
  const button = bar.querySelector<HTMLButtonElement>(`[aria-label="${label}"]`)
  if (!button || button.disabled) return false
  button.click()
  return true
}
