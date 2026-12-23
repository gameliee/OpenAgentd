import { useLayoutStore } from '@/stores/useLayoutStore'

/**
 * Sent by a Vim write key before it asks for the composer. A canvas covering
 * the chat listens, goes back to the chat and cancels it.
 */
export const BACK_TO_CHAT_TO_WRITE = 'back-to-chat-to-write'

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
