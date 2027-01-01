/**
 * Installs Vim mode's key gate while the mode is on.
 *
 * Loaded only once this device turns the mode on (``routes/__root``);
 * the key table, its handlers and the quiet hint stay out of the startup
 * bundle. The gate looks a bare key up in the table and runs its handler,
 * or swallows it and shows the quiet ``i`` hint. It mounts no bindings where
 * Vim mode is unavailable (mobile app, phone layout, touch-first screen),
 * even when the stored switch is on, and follows the media queries. A pending
 * prefix waits for its next key: Escape ends it, Backspace goes up one level (or ends it at
 * the top), a group key opens its level, a matching key runs its entry, and
 * any other key ends the wait and acts as itself; a pointer press or focus
 * moving into a text field also ends it. A press or focus also makes its pane
 * the current one (``vim-area``).
 */
import { isEditableTarget } from './is-editable-target'
import { forgetArea, noteArea } from './vim-area'
import { registerBareKeyGate } from './dispatcher'
import { hideVimWriteHint } from './vim-hint'
import { isVimModeAvailable, subscribeVimModeAvailability, vimKeyGate } from './vim-key-table'
import { installVimNextKeysBox } from './vim-next-keys'
import { endVimPrefix, resetVimPrefix } from './vim-prefix'

export function installVimModeBindings(): () => void {
  let dispose: (() => void) | undefined
  const apply = () => {
    if (isVimModeAvailable()) {
      if (!dispose) dispose = mountVimBindings()
    } else if (dispose) {
      dispose()
      dispose = undefined
    }
  }
  apply()
  const unsubscribe = subscribeVimModeAvailability(apply)
  return () => {
    unsubscribe()
    dispose?.()
    dispose = undefined
  }
}

function mountVimBindings(): () => void {
  resetVimPrefix()
  const unregister = registerBareKeyGate(vimKeyGate)
  const uninstallBox = installVimNextKeysBox()
  const leave = () => {
    endVimPrefix()
    hideVimWriteHint()
  }
  const onPointerDown = (event: PointerEvent) => {
    noteArea(event.target)
    leave()
  }
  const onFocusIn = (event: FocusEvent) => {
    noteArea(event.target)
    if (isEditableTarget(event.target)) leave()
  }
  window.addEventListener('pointerdown', onPointerDown, true)
  document.addEventListener('focusin', onFocusIn)
  window.addEventListener('blur', leave)
  return () => {
    unregister()
    resetVimPrefix()
    hideVimWriteHint()
    forgetArea()
    uninstallBox()
    window.removeEventListener('pointerdown', onPointerDown, true)
    document.removeEventListener('focusin', onFocusIn)
    window.removeEventListener('blur', leave)
  }
}
