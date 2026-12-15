import { describe, expect, it } from 'vitest'
import { fanLayout, floatOffset, motionParams, radialLayout, seeded, separate, springStep } from '../src/lib/motion'

describe('seeded', () => {
  it('gives the same sequence for the same id', () => {
    const a = seeded('Q37682')
    const b = seeded('Q37682')
    const xs = [a(), a(), a()]
    expect([b(), b(), b()]).toEqual(xs)
    for (const x of xs) expect(x).toBeGreaterThanOrEqual(0)
    for (const x of xs) expect(x).toBeLessThan(1)
  })
  it('differs between ids', () => expect(seeded('Q1')()).not.toBe(seeded('Q2')()))
})

describe('motionParams', () => {
  it('stays in the agreed ranges and is stable', () => {
    for (const id of ['Q1', 'Q50184', 'Q243', 'Q999999']) {
      const p = motionParams(id)
      expect(p.delay).toBeGreaterThanOrEqual(300)
      expect(p.delay).toBeLessThanOrEqual(1200)
      expect(p.k).toBeGreaterThanOrEqual(0.035)
      expect(p.k).toBeLessThanOrEqual(0.08)
      expect(p.amp).toBeGreaterThanOrEqual(3)
      expect(p.amp).toBeLessThanOrEqual(6)
      expect(p.fq).toBeGreaterThanOrEqual(0.12)
      expect(p.fq).toBeLessThanOrEqual(0.4)
      expect(motionParams(id)).toEqual(p)
    }
  })
})

describe('layouts', () => {
  it('uses two staggered rings for many nodes so they do not overlap', () => {
    const ids = Array.from({ length: 20 }, (_, i) => `n${i}`)
    const pos = Object.values(radialLayout(ids, { x: 0, y: 0 }, 'Q37682'))
    for (let i = 0; i < pos.length; i++) {
      for (let j = i + 1; j < pos.length; j++) {
        expect(Math.hypot(pos[i].x - pos[j].x, pos[i].y - pos[j].y)).toBeGreaterThan(40)
      }
    }
  })

  it('radialLayout puts every id 120~150 from the center (y squeezed 0.85)', () => {
    const pos = radialLayout(['a', 'b', 'c', 'd'], { x: 10, y: 20 }, 'Q1')
    for (const v of Object.values(pos)) {
      const r = Math.hypot(v.x - 10, (v.y - 20) / 0.85)
      expect(r).toBeGreaterThanOrEqual(119.9)
      expect(r).toBeLessThanOrEqual(150.1)
    }
  })

  it('fanLayout places children farther from the root than the parent', () => {
    const root = { x: 0, y: 0 }
    const parent = { x: 100, y: 0 }
    const pos = fanLayout(['a', 'b', 'c'], parent, root, 'Q2')
    for (const v of Object.values(pos)) {
      expect(Math.hypot(v.x, v.y)).toBeGreaterThan(100)
      const r = Math.hypot(v.x - 100, v.y)
      expect(r).toBeGreaterThanOrEqual(69.9)
      expect(r).toBeLessThanOrEqual(90.1)
    }
  })
})

describe('crowding', () => {
  it('fanLayout spreads 20 children without overlap', () => {
    const ids = Array.from({ length: 20 }, (_, i) => `k${i}`)
    const pos = Object.values(fanLayout(ids, { x: 150, y: 0 }, { x: 0, y: 0 }, 'Q30'))
    for (let i = 0; i < pos.length; i++) {
      for (let j = i + 1; j < pos.length; j++) {
        expect(Math.hypot(pos[i].x - pos[j].x, pos[i].y - pos[j].y)).toBeGreaterThan(30)
      }
    }
  })

  it('separate pushes overlapping points apart and keeps fixed ones still', () => {
    const push = separate([
      { id: 'a', x: 0, y: 0, r: 10, fixed: true },
      { id: 'b', x: 5, y: 0, r: 10 },
      { id: 'c', x: 500, y: 0, r: 10 },
    ])
    expect(push.a).toEqual({ x: 0, y: 0 })
    expect(push.b.x).toBeGreaterThan(0)
    expect(push.c).toEqual({ x: 0, y: 0 })
  })
})

describe('springStep / floatOffset', () => {
  it('moves toward the target by k', () => {
    expect(springStep({ x: 0, y: 0 }, { x: 100, y: -50 }, 0.1)).toEqual({ x: 10, y: -5 })
  })
  it('floatOffset is zero at strength 0 and small otherwise', () => {
    const p = motionParams('Q1')
    expect(floatOffset(3.2, p, 0)).toEqual({ x: 0, y: 0 })
    const o = floatOffset(3.2, p, 1)
    expect(Math.abs(o.x)).toBeLessThanOrEqual(p.amp)
    expect(Math.abs(o.y)).toBeLessThanOrEqual(p.amp)
  })
})
