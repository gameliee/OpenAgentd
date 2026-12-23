/**
 * Where Vim mode's key box and write hint sit: the window's lower right, moved
 * up only as far as it takes to stay off the message box.
 */

/** Space kept between the card and the window's edges, in px (``right-4``). */
const EDGE = 16
/** Space kept between the card and the message box or the window's top, in px. */
const GAP = 8

export interface VimCornerSize {
  width: number
  height: number
}

type Rect = Pick<DOMRect, 'left' | 'right' | 'top' | 'bottom' | 'width' | 'height'>

export interface VimCornerPlacement {
  /** Index into the sizes offered. */
  size: number
  /** Distance from the window's bottom edge, in px. */
  bottom: number
}

/**
 * The lowest place any of ``sizes`` fits without touching a message box; at
 * one height the earlier size wins. With no fit, the last size sits as far
 * above the boxes in its way as the window allows: a row off the screen cannot
 * be read, while a covered edge of the message box returns with the next key.
 */
export function vimCornerPlacement(
  sizes: readonly VimCornerSize[],
  viewport: VimCornerSize,
  messageBoxes: readonly Rect[],
): VimCornerPlacement {
  const inTheWay = (size: VimCornerSize) => {
    const right = viewport.width - EDGE
    return messageBoxes.filter((box) => box.width > 0 && box.height > 0 && box.right > right - size.width && box.left < right)
  }
  const bottomAbove = (box: Rect) => viewport.height - box.top + GAP
  const bottoms = [EDGE, ...messageBoxes.map(bottomAbove)].filter((bottom) => bottom >= EDGE).sort((a, b) => a - b)
  for (const bottom of bottoms) {
    for (const [index, size] of sizes.entries()) {
      const low = viewport.height - bottom
      const high = low - size.height
      if (high < GAP) continue
      if (inTheWay(size).some((box) => low > box.top - GAP && high < box.bottom + GAP)) continue
      return { size: index, bottom }
    }
  }
  const last = sizes.length - 1
  const clear = Math.max(EDGE, ...inTheWay(sizes[last]).map(bottomAbove))
  return { size: last, bottom: Math.min(clear, Math.max(EDGE, viewport.height - sizes[last].height - GAP)) }
}

/**
 * Keep ``card`` in that place while the window or the message box changes
 * size. ``layouts`` are the shapes it can take, the preferred one first.
 * Returns the cleanup.
 */
export function pinVimCorner(card: HTMLElement, layouts: readonly (() => void)[], headroom = 0): () => void {
  // A chat the canvas covers stays mounted but inert: its message box is not on screen.
  const messageBoxes = () => [...document.querySelectorAll<HTMLElement>('[data-composer-surface]')].filter((box) => !box.closest('[inert]'))
  const place = () => {
    const sizes = layouts.map((apply) => {
      apply()
      return { width: card.offsetWidth, height: card.offsetHeight + headroom }
    })
    const placed = vimCornerPlacement(
      sizes,
      { width: window.innerWidth, height: window.innerHeight },
      messageBoxes().map((box) => box.getBoundingClientRect()),
    )
    layouts[placed.size]()
    card.style.bottom = `${placed.bottom}px`
  }
  place()
  window.addEventListener('resize', place)
  const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(place)
  for (const box of messageBoxes()) observer?.observe(box)
  return () => {
    window.removeEventListener('resize', place)
    observer?.disconnect()
  }
}
