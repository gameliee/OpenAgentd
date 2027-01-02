import { REGION_ATTR, visibleRegions } from '@/lib/focus-regions'

/** The area last clicked or focused, which is the current one. */
let current: HTMLElement | null = null

/**
 * Note where a press or focus landed, as a LazyVim window becomes current on
 * a click: an area, or the pane around one (``data-pane`` names it, for a
 * pane's header and edges). Anywhere else (a menu, a dialog) changes nothing.
 */
export function noteArea(target: EventTarget | null): void {
  if (!(target instanceof Element)) return
  const area = target.closest<HTMLElement>(`[${REGION_ATTR}]`)
  if (area) {
    current = area
    return
  }
  const pane = target.closest('[data-pane]')
  if (pane) current = pane.querySelector<HTMLElement>(`[${REGION_ATTR}="${pane.getAttribute('data-pane')}"]`)
}

export function forgetArea(): void {
  current = null
}

/**
 * The data-focus-region last clicked or focused (focus can stay behind a
 * press), else the focused one, else the transcript. A focused frame wins: a
 * press inside its page never reaches this document. Also returns the element
 * a key pressed there would target. Shared by the motion keys and the find
 * keys.
 */
export function activeArea(): { region: HTMLElement; target: Element } | null {
  const active = document.activeElement
  const focused = active instanceof Element ? active.closest<HTMLElement>(`[${REGION_ATTR}]`) : null
  const noted = !(active instanceof HTMLIFrameElement) && current && visibleRegions().includes(current) ? current : null
  const region = noted
    ?? focused
    ?? document.querySelector<HTMLElement>(`[${REGION_ATTR}="transcript"]`)
  if (!region) return null
  const target = active instanceof Element && active !== region && region.contains(active) ? active : region
  return { region, target }
}
