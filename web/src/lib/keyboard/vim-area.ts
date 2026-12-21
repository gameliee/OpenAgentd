/**
 * The focused data-focus-region, else the transcript, and the element a key
 * pressed there would target. Shared by the motion keys and the find keys.
 */
export function activeArea(): { region: HTMLElement; target: Element } | null {
  const active = document.activeElement
  const focused = active instanceof Element ? active.closest<HTMLElement>('[data-focus-region]') : null
  const region = focused ?? document.querySelector<HTMLElement>('[data-focus-region="transcript"]')
  if (!region) return null
  const target = active instanceof Element && active !== region && region.contains(active) ? active : region
  return { region, target }
}
