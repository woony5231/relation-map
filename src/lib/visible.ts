import type { Graph, RelationGroup } from './types'

export const GROUP_LABELS: Record<RelationGroup, string> = {
  people: '인물',
  place: '장소',
  org: '소속·직업',
  work: '업적·사건',
  maker: '만든 이·관리',
}

export const GROUP_ORDER: RelationGroup[] = ['people', 'place', 'org', 'work', 'maker']

export const GROUP_COLORS: Record<RelationGroup, string> = {
  people: '#7aa7f7',
  place: '#4fd1c5',
  org: '#e9c46a',
  work: '#f4a261',
  maker: '#b39dff',
}

/**
 * 숨긴 종류의 선을 빼고, 가운데(depth 0)에서 이어지지 않는 노드도 뺀다.
 */
export function visibleSubgraph(graph: Graph, hidden: Set<RelationGroup>): Graph {
  const root = graph.nodes.find((n) => n.depth === 0) ?? graph.nodes[0]
  const shown = graph.links.filter((l) => !hidden.has(l.group))
  const reach = new Set<string>(root ? [root.id] : [])
  let grew = true
  while (grew) {
    grew = false
    for (const l of shown) {
      const a = reach.has(l.source)
      const b = reach.has(l.target)
      if (a !== b) {
        reach.add(a ? l.target : l.source)
        grew = true
      }
    }
  }
  return {
    nodes: graph.nodes.filter((n) => reach.has(n.id)),
    links: shown.filter((l) => reach.has(l.source) && reach.has(l.target)),
  }
}

/** 노드 아래 이름: 너무 길면 max자에서 자르고 '…' */
export function shortLabel(name: string, max = 10): string {
  const chars = [...name]
  return chars.length > max ? `${chars.slice(0, max).join('')}…` : name
}
