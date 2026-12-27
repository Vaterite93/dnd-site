import { useCallback, useEffect, useState } from 'react'

/**
 * Fills the screen with the current page. The whole page goes full screen, not one element,
 * so dice results still show. Where the browser refuses (iPhones do), it fills the window instead.
 */
export function useFullscreen() {
  const [full, setFull] = useState(false)
  const toggle = useCallback(() => {
    if (full) {
      setFull(false)
      return
    }
    setFull(true)
    document.documentElement.requestFullscreen?.().catch(() => {})
  }, [full])
  useEffect(() => {
    if (!full) return
    const root = document.documentElement
    root.classList.add('full')
    const change = () => !document.fullscreenElement && setFull(false)
    const key = (e: KeyboardEvent) => e.key === 'Escape' && !document.fullscreenElement && setFull(false)
    document.addEventListener('fullscreenchange', change)
    document.addEventListener('keydown', key)
    return () => {
      root.classList.remove('full')
      document.removeEventListener('fullscreenchange', change)
      document.removeEventListener('keydown', key)
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {})
    }
  }, [full])
  return [full, toggle] as const
}
