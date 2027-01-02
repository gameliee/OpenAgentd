/**
 * Find targets that a mounted surface registers for Vim mode's `/` and
 * `n` / `N`: the transcript bar, a dock viewer bar, the terminal bar.
 *
 * Each registers how to open its own bar — the same opener its Find chord
 * calls — while it is mounted in front. Keep this apart from the key table's
 * find handlers so startup components that register a target import only
 * this small registry and the React hook, not the mode's handlers.
 */
import { useEffect, useRef } from 'react'

export type VimFindRegion = 'transcript' | 'dock'

export interface VimFindTarget {
  /** The focus region whose find bar this target opens. */
  region: VimFindRegion
  open: () => void
}

const targets: VimFindTarget[] = []

export function registerVimFindTarget(target: VimFindTarget): () => void {
  targets.push(target)
  return () => {
    const index = targets.indexOf(target)
    if (index >= 0) targets.splice(index, 1)
  }
}

/** Register this component's find opener while ``enabled``; the latest callback runs. */
export function useVimFindTarget(id: string, region: VimFindRegion, open: () => void, enabled = true): void {
  const latest = useRef(open)
  latest.current = open
  useEffect(() => {
    if (!enabled) return undefined
    return registerVimFindTarget({ region, open: () => latest.current() })
  }, [id, region, enabled])
}

/** The find target registered for ``region``; a later registration in front wins. */
export function vimFindTargetFor(region: string): VimFindTarget | null {
  for (let index = targets.length - 1; index >= 0; index--) {
    if (targets[index].region === region) return targets[index]
  }
  return null
}
