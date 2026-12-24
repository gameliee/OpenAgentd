/**
 * Vim mode's next-keys box: a which-key style card in the window's lower right
 * that lists what may follow while a prefix (g, w or the leader) waits, read
 * from the one key table so the app never lists a key it does not have.
 *
 * Its title is the keys pressed so far and each row is ``key ➜ label``. Rows
 * sort as which-key.nvim sorts them: groups last, then letters and digits
 * before symbols, then alphabetically with lower case first. The leader's top
 * level lists only commands and groups; every other key still runs from it.
 * A row whose key would do nothing is left out, and g 1 to g 9 share one row.
 *
 * The box takes no pointer (``pointer-events-none``) and no focus (no
 * tabindex and no controls inside), has no timer, and is removed whenever
 * no prefix waits, including when the wait ends or the mode is disposed.
 */
import { vimCanvasTabActions } from './vim-canvas-tabs'
import { pinVimCorner } from './vim-corner'
import { hideVimWriteHint } from './vim-hint'
import { VIM_KEY_TABLE, vimKeyLabel, vimLeaderKey } from './vim-key-table'
import { pendingVimPrefix, pendingVimPrefixPath, subscribeVimPrefix } from './vim-prefix'

interface VimNextKeyRow {
  /** The key to press next, as typed; ``1-9`` for the canvas tab digits. */
  key: string
  label: string
  group: boolean
}

const BOX_ATTR = 'data-vim-next-keys'
const ROW_ATTR = 'data-vim-next-key'
/** How far the title stands above the card's top edge, in px. */
const TITLE_RISE = 8
const BOX_CLASS =
  'pointer-events-none fixed right-4 z-50 min-w-40 max-w-[calc(100vw-2rem)] select-none rounded-lg border border-(--color-border-subtle) bg-(--bg-card) px-3 pt-2.5 pb-1.5 text-meta text-(--color-text-muted) shadow-(--shadow-depth)'
const TITLE_CLASS = 'absolute -top-2 left-2 rounded-xs bg-(--bg-card) px-1.5 font-mono font-semibold leading-4 text-(--color-text)'
const LIST_CLASS = 'grid grid-flow-col justify-start gap-x-6 gap-y-0.5'
const ROW_CLASS = 'flex items-center gap-2 whitespace-nowrap'
const KEY_CLASS = 'shrink-0 text-right font-mono text-(--color-text)'
const FOOTER_CLASS = 'mt-1.5 flex justify-center gap-4 border-t border-(--color-border-subtle) pt-1'

const isAlphanumeric = (key: string): boolean => /^[a-z0-9]/i.test(key)

function compareRows(a: VimNextKeyRow, b: VimNextKeyRow): number {
  const rank = Number(a.group) - Number(b.group) || Number(!isAlphanumeric(a.key)) - Number(!isAlphanumeric(b.key))
  if (rank !== 0) return rank
  const [lowerA, lowerB] = [a.key.toLowerCase(), b.key.toLowerCase()]
  if (lowerA !== lowerB) return lowerA < lowerB ? -1 : 1
  return Number(a.key !== lowerA) - Number(b.key !== lowerB)
}

/** ``prefix`` is the keys under the leader, or the direct g or w and what followed. */
function rowsAfterPrefix(prefix: readonly string[]): VimNextKeyRow[] {
  const hasCanvasTabs = vimCanvasTabActions() !== null
  const rows: VimNextKeyRow[] = []
  for (const entry of VIM_KEY_TABLE) {
    if (entry.keys.length !== prefix.length + 1) continue
    if (!prefix.every((key, index) => entry.keys[index] === key)) continue
    if (prefix.length === 0 && !entry.opensLevel && !entry.command) continue
    if (entry.canvasTab && !hasCanvasTabs) continue
    const key = entry.keys[prefix.length]
    if (entry.canvasTab && /^[1-9]$/.test(key)) {
      if (!rows.some((row) => row.key === '1-9')) rows.push({ key: '1-9', label: 'Open canvas tab (9: last)', group: false })
      continue
    }
    rows.push(entry.opensLevel ? { key, label: `+${entry.menuName}`, group: true } : { key, label: entry.label, group: false })
  }
  return rows.sort(compareRows)
}

function vimNextKeysElement(): HTMLElement | null {
  return typeof document === 'undefined' ? null : document.querySelector<HTMLElement>(`[${BOX_ATTR}]`)
}

function span(className: string, text: string): HTMLSpanElement {
  const element = document.createElement('span')
  element.className = className
  element.textContent = text
  return element
}

function renderRow(row: VimNextKeyRow, keyWidth: number): HTMLElement {
  const item = document.createElement('div')
  item.setAttribute(ROW_ATTR, row.key)
  item.className = ROW_CLASS
  const kbd = document.createElement('kbd')
  kbd.className = KEY_CLASS
  kbd.style.width = `${keyWidth}ch`
  kbd.textContent = vimKeyLabel(row.key)
  const arrow = span('', '➜')
  arrow.setAttribute('aria-hidden', 'true')
  item.append(kbd, arrow, span(row.group ? 'text-(--color-text)' : 'text-(--color-text-2)', row.label))
  return item
}

function footerHint(key: string, action: string): HTMLElement {
  const hint = document.createElement('span')
  const kbd = document.createElement('kbd')
  kbd.className = 'font-mono text-(--color-text)'
  kbd.textContent = key
  hint.append(kbd, ` ${action}`)
  return hint
}

let unpin: (() => void) | null = null

function hideVimNextKeys(): void {
  unpin?.()
  unpin = null
  vimNextKeysElement()?.remove()
}

/** Draw the box for the current prefix, or remove it when none waits. */
function renderVimNextKeys(): void {
  if (typeof document === 'undefined') return
  const first = pendingVimPrefix()
  if (first === null) {
    hideVimNextKeys()
    return
  }
  const path = pendingVimPrefixPath()
  const rows = rowsAfterPrefix(first === vimLeaderKey() ? path : [first, ...path])
  hideVimWriteHint()
  unpin?.()
  let box = vimNextKeysElement()
  if (!box) {
    box = document.createElement('div')
    box.setAttribute(BOX_ATTR, '')
    box.setAttribute('role', 'status')
    box.setAttribute('aria-live', 'polite')
    box.setAttribute('aria-label', 'Next keys')
    box.className = BOX_CLASS
    document.body.appendChild(box)
  }
  const list = document.createElement('div')
  list.className = LIST_CLASS
  const keyWidth = Math.max(1, ...rows.map((row) => vimKeyLabel(row.key).length))
  list.append(...rows.map((row) => renderRow(row, keyWidth)))
  const footer = document.createElement('div')
  footer.className = FOOTER_CLASS
  footer.append(footerHint('esc', 'close'))
  // Backspace at the top of a wait only closes it, so "back" shows below the leader alone.
  if (path.length > 0) footer.append(footerHint('bs', 'back'))
  box.replaceChildren(span(TITLE_CLASS, [first, ...path].map(vimKeyLabel).join(' ')), list, footer)
  const columns = (count: number) => () => {
    list.style.gridTemplateRows = `repeat(${Math.ceil(rows.length / count)}, auto)`
  }
  unpin = pinVimCorner(box, [columns(1), columns(2)], TITLE_RISE)
}

/** Follow the pending prefix while the mode is installed; returns the cleanup. */
export function installVimNextKeysBox(): () => void {
  const unsubscribe = subscribeVimPrefix(() => renderVimNextKeys())
  renderVimNextKeys()
  return () => {
    unsubscribe()
    hideVimNextKeys()
  }
}
