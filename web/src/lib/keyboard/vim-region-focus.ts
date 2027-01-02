/**
 * How Vim mode's command keys enter focus areas, as LazyVim enters windows: a
 * terminal takes the keys straight into its shell; anywhere else a text field
 * is never focused, so the next keys stay commands until ``i`` or a click.
 *
 * Apart from ``lib/focus-regions``, which loads at startup: only the lazy key
 * table needs this.
 */
import { markKeyboardNavigation } from '@/lib/desktop-shell'
import { enterRegion, focusSelf, visibleRegions } from '@/lib/focus-regions'
import { useLayoutStore } from '@/stores/useLayoutStore'

import { activeArea, noteArea } from './vim-area'
import { isEditableTarget } from './is-editable-target'

const FALLBACK = 'transcript'

const nameOf = (region: Element) => region.getAttribute('data-focus-region') ?? ''

export function enterRegionForCommands(region: HTMLElement): HTMLElement {
  // Focusing what already has focus fires no ``focusin``.
  noteArea(region)
  if (nameOf(region) === 'composer') return focusSelf(region)
  // Inactive terminal tabs stay mounted but hidden, and refuse focus.
  for (const shell of region.querySelectorAll<HTMLElement>('.xterm textarea')) {
    shell.focus()
    if (document.activeElement === shell) return shell
  }
  const entered = enterRegion(region)
  return isEditableTarget(entered, false) ? focusSelf(region) : entered
}

export type WindowDirection = 'left' | 'down' | 'up' | 'right'

/** Edges closer than this count as touching, not overlapping (px). */
const EDGE_SLACK = 2

/**
 * A pane move puts focus on a control in its new area (a sidebar row, a tab),
 * and Space on such a control would press it. Right after a move Space still
 * starts the leader, so Space w moves again from there; any other key, a
 * press or a focus change ends that one-key grace.
 */
let spaceLeadsAfterMove = false

export function setSpaceLeaderAfterMove(leads: boolean): void {
  spaceLeadsAfterMove = leads
}

export function takeSpaceLeaderAfterMove(): boolean {
  const leads = spaceLeadsAfterMove
  spaceLeadsAfterMove = false
  return leads
}

/**
 * The area beside the one in front, like ``:wincmd``: the nearest one wholly
 * in that direction that shares some of its height (or width), the larger
 * share winning a tie. Nothing wraps.
 *
 * An empty new chat draws no transcript, so with focus in no area the message
 * box is the chat: moves start from it, and down steps into it.
 */
export function moveWindow(direction: WindowDirection): void {
  const layout = useLayoutStore.getState()
  if (layout.dockMaximized && direction === 'left') {
    // A covering canvas leaves the chat inert; restore it first, then the move
    // lands in the chat on the next frame.
    layout.setDockMaximized(false)
    requestAnimationFrame(() => moveWindow(direction))
    return
  }
  const regions = visibleRegions()
  const front = activeArea()?.region
  const from = front ?? regions.find((region) => nameOf(region) === 'composer')
  if (!from) return
  const a = from.getBoundingClientRect()
  const sideways = direction === 'left' || direction === 'right'
  const found = regions
    .filter((region) => region !== from)
    .map((region) => {
      const b = region.getBoundingClientRect()
      const gap = { left: a.left - b.right, right: b.left - a.right, up: a.top - b.bottom, down: b.top - a.bottom }[direction]
      const shared = sideways
        ? Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top)
        : Math.min(a.right, b.right) - Math.max(a.left, b.left)
      return { region, gap, shared }
    })
    .filter(({ gap, shared }) => gap >= -EDGE_SLACK && shared > 0)
    .sort((x, y) => x.gap - y.gap || y.shared - x.shared)[0]
  const to = found?.region ?? (!front && direction === 'down' ? from : undefined)
  if (!to) {
    setSpaceLeaderAfterMove(true)
    return
  }
  markKeyboardNavigation()
  enterRegionForCommands(to)
  setSpaceLeaderAfterMove(true)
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
