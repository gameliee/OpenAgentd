import { useLayoutStore } from '@/stores/useLayoutStore'

/**
 * Ask the chat composer to take focus. A maximized dock covers the chat with
 * an inert column, so restore it first and let React clear inert on the next
 * commit before the focus event reaches the composer.
 */
export function focusChatComposer(): void {
  const dispatch = () => window.dispatchEvent(new CustomEvent('focus-chat-input'))
  const layout = useLayoutStore.getState()
  if (!layout.dockMaximized) {
    dispatch()
    return
  }
  layout.setDockMaximized(false)
  requestAnimationFrame(dispatch)
}
