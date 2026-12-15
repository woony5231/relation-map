/** 관계맵 움직임 계산: 노드마다 다르지만, 같은 대상이면 늘 같은 값이 나오게 id로 시드를 만든다 */

export type Vec = { x: number; y: number }

export type MotionParams = {
  /** 처음 나타나기까지 기다리는 시간(ms) */
  delay: number
  /** 목표로 따라가는 정도(스프링 계수). 작을수록 느리게 따라온다 */
  k: number
  /** 둥실거림 진폭(px) */
  amp: number
  /** 둥실거림 가로·세로 주기(Hz)와 시작 위상 */
  fq: number
  fq2: number
  ph: number
  ph2: number
}

/** 문자열 → 0~1 난수열 (mulberry32) */
export function seeded(id: string): () => number {
  let h = 1779033703 ^ id.length
  for (let i = 0; i < id.length; i++) {
    h = Math.imul(h ^ id.charCodeAt(i), 3432918353)
    h = (h << 13) | (h >>> 19)
  }
  let s = h >>> 0
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = s
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const between = (r: () => number, a: number, b: number) => a + r() * (b - a)

export function motionParams(id: string): MotionParams {
  const r = seeded(`motion:${id}`)
  return {
    delay: between(r, 300, 1200),
    k: between(r, 0.035, 0.08),
    amp: between(r, 3, 6),
    fq: between(r, 0.18, 0.4),
    fq2: between(r, 0.12, 0.3),
    ph: between(r, 0, Math.PI * 2),
    ph2: between(r, 0, Math.PI * 2),
  }
}

/**
 * 가운데를 둘러싼 원에 고르게 놓는다(세로 0.85배, 각도도 조금씩 흔든다).
 * 10개 이하면 한 겹(반지름 120~150), 많으면 두 겹으로 엇갈려 놓아 겹치지 않게 한다.
 */
export function radialLayout(ids: string[], center: Vec, seed: string): Record<string, Vec> {
  const r = seeded(`radial:${seed}`)
  const out: Record<string, Vec> = {}
  const n = ids.length
  const twoRings = n > 10
  const inner = twoRings ? Math.max(150, n * 8) : 120
  ids.forEach((id, i) => {
    const outer = twoRings && i % 2 === 1
    const a = (i / Math.max(n, 1)) * Math.PI * 2 - Math.PI / 2 + between(r, -0.05, 0.05)
    const R = (outer ? inner + 80 : inner) + between(r, 0, twoRings ? 20 : 30)
    out[id] = { x: center.x + Math.cos(a) * R, y: center.y + Math.sin(a) * R * 0.85 }
  })
  return out
}

/** 펼친 노드의 자식을 그 노드 바깥쪽(가운데 반대 방향) 부채꼴(반지름 70~90)에 놓는다 */
export function fanLayout(ids: string[], parent: Vec, root: Vec, seed: string): Record<string, Vec> {
  const r = seeded(`fan:${seed}`)
  const base = Math.atan2(parent.y - root.y, parent.x - root.x)
  const out: Record<string, Vec> = {}
  const mid = (ids.length - 1) / 2
  ids.forEach((id, i) => {
    const a = base + (i - mid) * 0.45
    const R = between(r, 70, 90)
    out[id] = { x: parent.x + Math.cos(a) * R, y: parent.y + Math.sin(a) * R }
  })
  return out
}

export function springStep(cur: Vec, target: Vec, k: number): Vec {
  return { x: cur.x + (target.x - cur.x) * k, y: cur.y + (target.y - cur.y) * k }
}

/** t초일 때 둥실거림 오프셋. strength 0이면 멈춤(끄는 중, 동작 줄이기) */
export function floatOffset(t: number, p: MotionParams, strength: number): Vec {
  if (strength === 0) return { x: 0, y: 0 }
  return {
    x: Math.sin(t * p.fq * Math.PI * 2 + p.ph) * p.amp * strength,
    y: Math.cos(t * p.fq2 * Math.PI * 2 + p.ph2) * p.amp * strength,
  }
}
