/**
 * How Vim mode's command keys enter focus areas: the composer is focused as an
 * area, not its field, so the next keys stay commands until ``i`` or a click.
 *
 * Apart from ``lib/focus-regions``, which loads at startup: only the lazy key
 * table needs this.
 */
import { enterRegion, focusSelf, visibleRegions } from '@/lib/focus-regions'

const FALLBACK = 'transcript'

const nameOf = (region: Element) => region.getAttribute('data-focus-region') ?? ''

export function enterRegionForCommands(region: HTMLElement): HTMLElement {
  return nameOf(region) === 'composer' ? focusSelf(region) : enterRegion(region)
}

/**
 * Note the area in front (the transcript when focus is in none) and return
 * what puts focus back there after a session step. Focus already inside the
 * area stays; an area the step closed falls back to the transcript.
 */
export function keepRegionFocus(): () => void {
  const active = document.activeElement
  const element = active?.closest<HTMLElement>('[data-focus-region]')
    ?? document.querySelector<HTMLElement>(`[data-focus-region="${FALLBACK}"]`)
  if (!element) return () => {}
  const name = nameOf(element)
  return () => {
    if (element.contains(document.activeElement)) return
    const shown = visibleRegions()
    const region = shown.includes(element)
      ? element
      : shown.find((el) => nameOf(el) === name) ?? shown.find((el) => nameOf(el) === FALLBACK)
    if (region) enterRegionForCommands(region)
  }
}
