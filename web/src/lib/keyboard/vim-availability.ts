/**
 * Whether Vim mode may run on this device: never in the mobile app, in the
 * phone layout, or on a touch-first screen. The stored switch stays a
 * preference, but mobile keeps normal typing even if it was turned on.
 */
import { isMobileApp } from '@/lib/mobile-app'
import { MOBILE_QUERY } from '@/lib/page/mobile-query'
import { hasFinePointer } from '@/lib/pointer'

export function isVimModeAvailable(): boolean {
  if (isMobileApp() || !hasFinePointer()) return false
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return true
  return !window.matchMedia(MOBILE_QUERY).matches
}
