import * as React from "react"

import { MOBILE_QUERY } from '@/lib/page/mobile-query'

export { MOBILE_QUERY }

// One MediaQueryList for every caller: every Tooltip uses this hook, so a long
// transcript mounts hundreds of them. Keyed by the `matchMedia` function so a
// test that swaps it gets a fresh list.
let shared: { matchMedia: typeof window.matchMedia; mql: MediaQueryList } | null = null

function mobileQueryList(): MediaQueryList {
  if (!shared || shared.matchMedia !== window.matchMedia) {
    shared = { matchMedia: window.matchMedia, mql: window.matchMedia(MOBILE_QUERY) }
  }
  return shared.mql
}

function subscribe(onChange: () => void): () => void {
  const mql = mobileQueryList()
  mql.addEventListener("change", onChange)
  return () => mql.removeEventListener("change", onChange)
}

function getSnapshot(): boolean {
  return typeof window !== "undefined" && mobileQueryList().matches
}

/** Read synchronously, so the first render already has the right layout. */
export function useIsMobile() {
  return React.useSyncExternalStore(subscribe, getSnapshot, () => false)
}
