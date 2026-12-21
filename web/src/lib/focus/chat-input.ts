import { useLayoutStore } from '@/stores/useLayoutStore'

/**
 * Ask the chat composer to take focus. A maximized dock covers the chat with
 * an inert column, so restore it first and let React clear inert on the next
 * commit before the focus event reaches the composer.
 */
export function focusChatComposer(): void {
  if (typeof window === 'undefined') return
  const layout = useLayoutStore.getState()
  if (!layout.dockMaximized) {
    window.dispatchEvent(new CustomEvent('focus-chat-input'))
    return
  }
  layout.setDockMaximized(false)
  requestAnimationFrame(() => window.dispatchEvent(new CustomEvent('focus-chat-input')))
}
