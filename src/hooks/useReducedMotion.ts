import { useEffect, useState } from 'react'

const QUERY = '(prefers-reduced-motion: reduce)'

/** 기기의 '동작 줄이기' 설정이 켜져 있으면 true */
export function useReducedMotion(): boolean {
  const mq = typeof window !== 'undefined' ? window.matchMedia?.(QUERY) : undefined
  const [reduced, setReduced] = useState(mq?.matches ?? false)
  useEffect(() => {
    if (!mq) return
    const on = (e: MediaQueryListEvent) => setReduced(e.matches)
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [mq])
  return reduced
}

/** 폭 768px 미만이면 true (모바일에서 효과 줄이기용) */
export function isSmallScreen(): boolean {
  return typeof window !== 'undefined' && (window.matchMedia?.('(max-width: 767px)').matches ?? false)
}
