import { describe, expect, it } from 'vitest'
import { buildGraph, canExpand, mergeGraph } from '../src/lib/graph'
import type { Relation } from '../src/lib/types'

const rel = (prop: string, label: string, targetId: string, group: Relation['group'] = 'people'): Relation => ({
  prop,
  label,
  group,
  targetId,
})

const sejong = { id: 'Q37682', name: '조선 세종' }
const sejongRels = [rel('P22', '아버지', 'Q14304'), rel('P40', '자녀', 'Q483821'), rel('P19', '출생지', 'Q999', 'place')]
const sejongNames = { Q14304: '조선 태종', Q483821: '조선 문종' } // Q999는 이름 없음

describe('buildGraph', () => {
  it('drops nodes without a name', () => {
    const g = buildGraph(sejong, sejongRels, sejongNames)
    expect(g.nodes.map((n) => n.id)).toEqual(['Q37682', 'Q14304', 'Q483821'])
    expect(g.links.some((l) => l.target === 'Q999')).toBe(false)
    expect(g.links).toHaveLength(2)
  })

  it('marks center and neighbor depths', () => {
    const g = buildGraph(sejong, sejongRels, sejongNames)
    expect(g.nodes[0]).toEqual({ id: 'Q37682', name: '조선 세종', group: 'center', depth: 0 })
    expect(g.nodes[1]).toEqual({ id: 'Q14304', name: '조선 태종', group: 'people', depth: 1 })
    expect(g.links[0]).toEqual({ source: 'Q37682', target: 'Q14304', label: '아버지', group: 'people' })
  })

  it('center only when no relations', () => {
    const g = buildGraph(sejong, [], {})
    expect(g.nodes).toHaveLength(1)
    expect(g.nodes[0].group).toBe('center')
    expect(g.links).toEqual([])
  })

  it('uses centerDepth for an expanded node', () => {
    const g = buildGraph({ id: 'Q14304', name: '조선 태종' }, [rel('P40', '자녀', 'Q37682')], { Q37682: '조선 세종' }, 1)
    expect(g.nodes.find((n) => n.id === 'Q14304')!.depth).toBe(1)
    expect(g.nodes.find((n) => n.id === 'Q37682')!.depth).toBe(2)
  })
})

describe('mergeGraph', () => {
  const base = buildGraph(sejong, sejongRels, sejongNames)
  const taejong = buildGraph(
    { id: 'Q14304', name: '조선 태종' },
    [rel('P40', '자녀', 'Q37682'), rel('P40', '자녀', 'Q486251'), rel('P22', '아버지', 'Q16094954')],
    { Q37682: '조선 세종', Q486251: '양녕대군', Q16094954: '조선 태조' },
    1,
  )

  it('merge dedupes nodes and links', () => {
    const once = mergeGraph(base, taejong)
    const twice = mergeGraph(once, taejong)
    expect(once.nodes.filter((n) => n.id === 'Q37682')).toHaveLength(1)
    expect(once.nodes).toHaveLength(5)
    expect(twice).toEqual(once)
  })

  it('merge keeps smaller depth and the existing group', () => {
    const merged = mergeGraph(base, taejong)
    const center = merged.nodes.find((n) => n.id === 'Q37682')!
    expect(center.depth).toBe(0)
    expect(center.group).toBe('center')
    expect(merged.nodes.find((n) => n.id === 'Q486251')!.depth).toBe(2)
  })

  it('does not change its inputs', () => {
    const before = JSON.stringify(base)
    mergeGraph(base, taejong)
    expect(JSON.stringify(base)).toBe(before)
  })
})

describe('canExpand', () => {
  const g = {
    nodes: [
      { id: 'A', name: 'A', group: 'center' as const, depth: 0 },
      { id: 'B', name: 'B', group: 'people' as const, depth: 2 },
      { id: 'C', name: 'C', group: 'people' as const, depth: 3 },
    ],
    links: [],
  }
  it('allows nodes below depth 3', () => expect(canExpand(g, 'B')).toBe(true))
  it('canExpand false at depth 3', () => expect(canExpand(g, 'C')).toBe(false))
  it('false for unknown node', () => expect(canExpand(g, 'Z')).toBe(false))
})
