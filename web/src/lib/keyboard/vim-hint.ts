/**
 * Vim mode's quiet "write" hint: a chip in the window's lower right that
 * names ``i`` when a bare key was swallowed because the table has no
 * handler for it (Infinitary's "Continue writing" idea).
 *
 * It takes no pointer and no focus, has no timer, and goes away on the next
 * key, pointer press or focus move. Created on first use in the browser so
 * importing the key table never touches the DOM at module load.
 */
import { pinVimCorner } from './vim-corner'

const HINT_ATTR = 'data-vim-write-hint'

let unpin: (() => void) | null = null

/** The hint element, when it is on screen. */
export function vimWriteHintElement(): HTMLElement | null {
  return typeof document === 'undefined' ? null : document.querySelector<HTMLElement>(`[${HINT_ATTR}]`)
}

export function showVimWriteHint(): void {
  if (typeof document === 'undefined' || vimWriteHintElement()) return
  const hint = document.createElement('div')
  hint.setAttribute(HINT_ATTR, '')
  hint.setAttribute('role', 'status')
  hint.setAttribute('aria-live', 'polite')
  hint.className =
    'pointer-events-none fixed right-4 z-50 flex select-none items-center gap-1.5 rounded-full border border-(--color-border-subtle) bg-(--bg-card) px-3 py-1 text-meta text-(--color-text-muted) shadow-(--shadow-depth)'
  hint.append('Press ')
  const key = document.createElement('kbd')
  key.className = 'inline-flex h-5 min-w-5 items-center justify-center rounded-xs bg-(--bg-key) px-1 font-mono text-meta leading-none text-(--color-text-2)'
  key.textContent = 'i'
  hint.append(key, ' to write')
  document.body.appendChild(hint)
  unpin?.()
  unpin = pinVimCorner(hint, [() => {}])
}

export function hideVimWriteHint(): void {
  unpin?.()
  unpin = null
  vimWriteHintElement()?.remove()
}
