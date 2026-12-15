import * as React from "react"

const MOBILE_QUERY = "(max-width: 767px)"

function subscribe(onChange: () => void) {
  const mql = window.matchMedia(MOBILE_QUERY)
  mql.addEventListener("change", onChange)
  return () => mql.removeEventListener("change", onChange)
}

function isMobileNow() {
  return window.matchMedia(MOBILE_QUERY).matches
}

/** Whether the viewport is narrower than the sidebar's mobile breakpoint, kept in step with resizes. */
export function useIsMobile() {
  return React.useSyncExternalStore(subscribe, isMobileNow, () => false)
}
