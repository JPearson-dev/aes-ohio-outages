import { useCallback, useSyncExternalStore } from 'react'

export function useMediaQuery(query: string): boolean {
  const subscribe = useCallback(
    (onChange: () => void) => {
      const media = window.matchMedia(query)
      media.addEventListener('change', onChange)
      return () => media.removeEventListener('change', onChange)
    },
    [query],
  )
  return useSyncExternalStore(subscribe, () => window.matchMedia(query).matches)
}

// Whether to lay Explore out as one screen that doesn't scroll: phones, either
// way up. The CSS modules repeat this query, so change them together.
export function useCompactLayout(): boolean {
  return useMediaQuery('(max-width: 640px), (max-height: 500px)')
}
