/**
 * Reload the window: what the command palette's Reload window runs, and what
 * Vim mode's R calls. The desktop shell dropped its native reload accelerator
 * so a stray press cannot wipe a live turn's UI state; R brings a reload key
 * back only behind Vim mode's switch, while a browser keeps its own reload
 * for Cmd or Ctrl+R.
 */
export function reloadWindow(): void {
  window.location.reload()
}

/**
 * True when the current document was loaded by a reload (⌘R, the tray's
 * Reload Window, `window.location.reload()`), not a first load or navigation.
 *
 * Desktop initialization scripts run again on every load, so first-load-only
 * hints they define (`__OAD_FRESH_WINDOW__`, `__OAD_INITIAL_ROUTE__`) must be
 * ignored on a reload. Returns false where the API is unavailable.
 */
export function isPageReload(): boolean {
  try {
    const [entry] = performance.getEntriesByType('navigation') as PerformanceNavigationTiming[]
    return entry?.type === 'reload'
  } catch {
    return false
  }
}
