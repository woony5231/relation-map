import type { Graph, GraphNode, RelationGroup } from './types'

export const GROUP_LABELS: Record<RelationGroup, string> = {
  people: '인물',
  place: '장소',
  org: '소속·직업',
  work: '업적·사건',
  maker: '만든 이·관리',
}

export const GROUP_ORDER: RelationGroup[] = ['people', 'place', 'org', 'work', 'maker']

type Palette = Record<RelationGroup | 'center', string>

export const GROUP_COLORS: { light: Palette; dark: Palette } = {
  light: { people: '#257de0', place: '#00b894', org: '#f2a600', work: '#f47230', maker: '#6a4ce2', center: '#2c2c2c' },
  dark: { people: '#338ced', place: '#00a888', org: '#d28e05', work: '#e76624', maker: '#9887ef', center: '#e6e6e6' },
}

const SIZE_BY_DEPTH = [60, 36, 28, 22]

const sizeOf = (n: GraphNode, rootId: string) => (n.id === rootId ? SIZE_BY_DEPTH[0] : SIZE_BY_DEPTH[Math.min(n.depth, 3)] ?? 22)

/**
 * 그래프를 ECharts graph 시리즈 옵션으로 바꾼다.
 * 숨긴 종류의 선을 빼고, 가운데(처음 검색한 대상)에서 이어지지 않는 노드도 뺀다.
 */
export function toChartOption(graph: Graph, hidden: Set<RelationGroup>, dark: boolean) {
  const palette = dark ? GROUP_COLORS.dark : GROUP_COLORS.light
  const ink = dark ? '#e6e6e6' : '#1a1a1a'
  const quiet = dark ? '#9c9c9c' : '#666666'
  const root = graph.nodes.find((n) => n.depth === 0) ?? graph.nodes[0]

  const shownLinks = graph.links.filter((l) => !hidden.has(l.group))
  const reachable = new Set<string>(root ? [root.id] : [])
  let grew = true
  while (grew) {
    grew = false
    for (const l of shownLinks) {
      const a = reachable.has(l.source)
      const b = reachable.has(l.target)
      if (a !== b) {
        reachable.add(a ? l.target : l.source)
        grew = true
      }
    }
  }

  const nodes = graph.nodes.filter((n) => reachable.has(n.id))
  const links = shownLinks.filter((l) => reachable.has(l.source) && reachable.has(l.target))

  return {
    animationDurationUpdate: 600,
    tooltip: { show: false },
    series: [
      {
        type: 'graph' as const,
        layout: 'force' as const,
        roam: true,
        draggable: true,
        force: { repulsion: 420, edgeLength: [90, 160], gravity: 0.08, friction: 0.2 },
        edgeSymbol: ['none', 'arrow'],
        edgeSymbolSize: 6,
        emphasis: { focus: 'adjacency' as const, lineStyle: { width: 3, opacity: 0.95 } },
        data: nodes.map((n) => {
          const isRoot = n.id === root?.id
          const color = isRoot ? palette.center : palette[n.group === 'center' ? 'people' : n.group]
          return {
            id: n.id,
            name: n.name,
            symbolSize: sizeOf(n, root?.id ?? ''),
            itemStyle: { color, borderColor: dark ? '#191919' : '#ffffff', borderWidth: 2 },
            label: {
              show: true,
              position: isRoot ? ('inside' as const) : ('bottom' as const),
              color: isRoot ? (dark ? '#191919' : '#ffffff') : ink,
              fontSize: isRoot ? 13 : 12,
              fontWeight: isRoot ? 600 : 400,
              width: isRoot ? 56 : 110,
              overflow: 'truncate' as const,
            },
          }
        }),
        links: links.map((l) => ({
          source: l.source,
          target: l.target,
          label: { show: true, formatter: l.label, fontSize: 10, color: quiet },
          lineStyle: { color: palette[l.group], width: 1.5, opacity: 0.6, curveness: 0.15 },
        })),
      },
    ],
  }
}
