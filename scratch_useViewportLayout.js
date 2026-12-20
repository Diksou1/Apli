import { useState, useEffect } from 'react'

export const DESKTOP_MIN_WIDTH = 1024
export const LANDSCAPE_SHORT_QUERY = '(orientation: landscape) and (max-height: 520px)'

export function useViewportLayout() {
  const read = () => {
    if (typeof window === 'undefined') {
      return {
        isDesktop: true,
        isMobileLayout: false,
        isLandscapeShort: false,
        width: 1024,
        height: 768
      }
    }
    return {
      isDesktop: window.innerWidth >= DESKTOP_MIN_WIDTH,
      isMobileLayout: window.innerWidth < DESKTOP_MIN_WIDTH,
      isLandscapeShort: window.matchMedia(LANDSCAPE_SHORT_QUERY).matches,
      width: window.innerWidth,
      height: window.innerHeight
    }
  }

  const [viewport, setViewport] = useState(read)

  useEffect(() => {
    const mq = window.matchMedia(LANDSCAPE_SHORT_QUERY)
    const update = () => setViewport(read())
    update()
    window.addEventListener('resize', update)
    mq.addEventListener('change', update)
    return () => {
      window.removeEventListener('resize', update)
      mq.removeEventListener('change', update)
    }
  }, [])

  return viewport
}
