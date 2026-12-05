"use client"

import { useSyncExternalStore } from "react"

/** Reactive CSS media query. Returns `serverDefault` during SSR and hydration. */
export function useMediaQuery(query: string, serverDefault = false): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const mql = window.matchMedia(query)
      mql.addEventListener("change", onChange)
      return () => mql.removeEventListener("change", onChange)
    },
    () => window.matchMedia(query).matches,
    () => serverDefault,
  )
}

export function useIsDesktop(): boolean {
  return useMediaQuery("(min-width: 768px)", true)
}
