import { useEffect, useRef } from 'react'
import { isSmallScreen } from '../hooks/useReducedMotion'

type Star = { x: number; y: number; z: number; a: number }

/** 우주 배경의 별. 깜빡이지 않고 아주 천천히 아래로 흐르기만 한다. 동작 줄이기면 멈춰 있다 */
export function StarField({ reducedMotion }: { reducedMotion: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = ref.current
    const ctx = canvas?.getContext?.('2d')
    if (!canvas || !ctx) return
    let stars: Star[] = []
    let raf = 0
    const dpr = Math.min(window.devicePixelRatio || 1, 2)

    const resize = () => {
      const w = canvas.offsetWidth
      const h = canvas.offsetHeight
      canvas.width = w * dpr
      canvas.height = h * dpr
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      const count = isSmallScreen() ? 35 : 70
      stars = Array.from({ length: count }, () => ({
        x: Math.random() * w,
        y: Math.random() * h,
        z: Math.random() * 1.2 + 0.3,
        a: Math.random() * 0.35 + 0.15,
      }))
    }

    const draw = (move: boolean) => {
      const w = canvas.offsetWidth
      const h = canvas.offsetHeight
      ctx.clearRect(0, 0, w, h)
      ctx.fillStyle = '#ffffff'
      for (const s of stars) {
        if (move) {
          s.y += s.z * 0.05
          if (s.y > h) s.y = 0
        }
        ctx.globalAlpha = s.a
        ctx.fillRect(s.x, s.y, s.z, s.z)
      }
      ctx.globalAlpha = 1
    }

    const loop = () => {
      draw(true)
      raf = requestAnimationFrame(loop)
    }

    resize()
    if (reducedMotion) draw(false)
    else loop()
    const onResize = () => {
      resize()
      if (reducedMotion) draw(false)
    }
    window.addEventListener('resize', onResize)
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('resize', onResize)
    }
  }, [reducedMotion])

  return <canvas ref={ref} className="stars" aria-hidden="true" />
}
