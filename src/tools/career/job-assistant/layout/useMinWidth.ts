import { useEffect, useState } from 'react'

/** Subscribe to a `min-width` media query so Kanban can mount one layout at a time. */
export function useMinWidth(px: number): boolean {
  const [matches, setMatches] = useState(() =>
    typeof window === 'undefined' ? true : window.matchMedia(`(min-width: ${px}px)`).matches,
  )

  useEffect(() => {
    const media = window.matchMedia(`(min-width: ${px}px)`)
    const onChange = () => setMatches(media.matches)
    onChange()
    media.addEventListener('change', onChange)
    return () => media.removeEventListener('change', onChange)
  }, [px])

  return matches
}
