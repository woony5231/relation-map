import { describe, expect, it } from 'vitest'
import { GROUP_COLORS, shortLabel, visibleSubgraph } from '../src/lib/visible'
import type { Graph, RelationGroup } from '../src/lib/types'

const graph: Graph = {
  nodes: [
    { id: 'Q37682', name: '조선 세종', group: 'center', depth: 0 },
    { id: 'Q14304', name: '조선 태종', group: 'people', depth: 1 },
    { id: 'Q7821088', name: '한성', group: 'place', depth: 1 },
    { id: 'Q16094954', name: '조선 태조', group: 'people', depth: 2 },
    { id: 'QX', name: '한양 도성', group: 'place', depth: 2 },
  ],
  links: [
    { source: 'Q37682', target: 'Q14304', label: '아버지', group: 'people' },
    { source: 'Q37682', target: 'Q7821088', label: '출생지', group: 'place' },
    { source: 'Q14304', target: 'Q16094954', label: '아버지', group: 'people' },
    { source: 'Q7821088', target: 'QX', label: '~의 일부', group: 'place' },
  ],
}
const ids = (hidden: RelationGroup[]) => visibleSubgraph(graph, new Set(hidden)).nodes.map((n) => n.id)

describe('visibleSubgraph', () => {
  it('keeps everything when nothing is hidden', () => {
    const v = visibleSubgraph(graph, new Set())
    expect(v.nodes).toHaveLength(5)
    expect(v.links).toHaveLength(4)
  })
  it('hidden group removes its links and orphan nodes', () => expect(ids(['place'])).toEqual(['Q37682', 'Q14304', 'Q16094954']))
  it('removes nodes cut off from the center', () => expect(ids(['people'])).toEqual(['Q37682', 'Q7821088', 'QX']))
})

describe('shortLabel', () => {
  it('cuts long names at 10 characters with an ellipsis', () => {
    expect(shortLabel("Société d'exploitation de la tour Eiffel")).toBe('Société d\'…')
    expect(shortLabel('조선 세종')).toBe('조선 세종')
  })
})

describe('GROUP_COLORS', () => {
  it('has a color for every group', () => {
    for (const g of ['people', 'place', 'org', 'work', 'maker'] as const) expect(GROUP_COLORS[g]).toMatch(/^#/)
  })
})
