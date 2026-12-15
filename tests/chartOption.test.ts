import { describe, expect, it } from 'vitest'
import { GROUP_COLORS, toChartOption } from '../src/lib/chartOption'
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

type SeriesLike = {
  data: { id: string; symbolSize: number; itemStyle: { color: string } }[]
  links: { source: string; target: string; label: { formatter: string }; lineStyle: { color: string } }[]
}
const seriesOf = (hidden: RelationGroup[] = [], dark = false) =>
  (toChartOption(graph, new Set(hidden), dark).series as SeriesLike[])[0]

describe('toChartOption', () => {
  it('draws every node and link when nothing is hidden', () => {
    const s = seriesOf()
    expect(s.data).toHaveLength(5)
    expect(s.links).toHaveLength(4)
  })

  it('hidden group removes its links and orphan nodes', () => {
    const s = seriesOf(['place'])
    expect(s.data.map((n) => n.id)).toEqual(['Q37682', 'Q14304', 'Q16094954'])
    expect(s.links.every((l) => l.source !== 'Q7821088' && l.target !== 'Q7821088')).toBe(true)
  })

  it('removes nodes cut off from the center', () => {
    const s = seriesOf(['people'])
    expect(s.data.map((n) => n.id)).toEqual(['Q37682', 'Q7821088', 'QX'])
  })

  it('links carry relation label and group color', () => {
    const link = seriesOf().links[1]
    expect(link.label.formatter).toBe('출생지')
    expect(link.lineStyle.color).toBe(GROUP_COLORS.light.place)
  })

  it('center node is largest and nodes shrink with depth', () => {
    const sizes = seriesOf().data.map((n) => n.symbolSize)
    expect(sizes[0]).toBeGreaterThan(sizes[1])
    expect(sizes[1]).toBeGreaterThan(sizes[3])
  })

  it('uses dark palette in dark mode', () => {
    expect(seriesOf([], true).data[1].itemStyle.color).toBe(GROUP_COLORS.dark.people)
  })
})
