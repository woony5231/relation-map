import { describe, expect, it } from 'vitest'
import { CATEGORIES, EXPLORE_CHIPS, FEATURED, pickFeatured } from '../src/lib/featured'

describe('FEATURED', () => {
  it('has 8 items with a search query and a category tab', () => {
    expect(FEATURED).toHaveLength(8)
    for (const f of FEATURED) {
      expect(f.query.length).toBeGreaterThan(0)
      expect(CATEGORIES).toContain(f.category)
    }
  })
})

describe('pickFeatured', () => {
  it('gives the same cards on the same day', () => {
    const a = pickFeatured(new Date('2026-12-15T09:00:00+09:00'), '전체')
    const b = pickFeatured(new Date('2026-12-15T23:00:00+09:00'), '전체')
    expect(a).toEqual(b)
    expect(a).toHaveLength(4)
  })

  it('rotates on another day', () => {
    const a = pickFeatured(new Date('2026-12-15T12:00:00+09:00'), '전체')
    const b = pickFeatured(new Date('2026-12-16T12:00:00+09:00'), '전체')
    expect(a.map((f) => f.query)).not.toEqual(b.map((f) => f.query))
  })

  it('filters by category tab', () => {
    const people = pickFeatured(new Date('2026-12-15T12:00:00+09:00'), '인물')
    expect(people.length).toBeGreaterThan(0)
    for (const f of people) expect(f.category).toBe('인물')
  })
})

describe('EXPLORE_CHIPS', () => {
  it('is a fixed list of 6 to 8 names', () => {
    expect(EXPLORE_CHIPS.length).toBeGreaterThanOrEqual(6)
    expect(EXPLORE_CHIPS.length).toBeLessThanOrEqual(8)
  })
})
