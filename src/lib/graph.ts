import type { Graph, GraphLink, GraphNode, Relation } from './types'

/** 펼칠 수 있는 최대 깊이. depth가 이 값인 노드는 더 펼치지 않는다. */
export const MAX_DEPTH = 3

const linkKey = (l: GraphLink) => `${l.source}|${l.target}|${l.label}`

/**
 * 가운데 대상과 관계 목록으로 그래프를 만든다.
 * names에 이름이 없는 대상은 노드와 선 모두 뺀다.
 */
export function buildGraph(
  center: { id: string; name: string },
  relations: Relation[],
  names: Record<string, string>,
  centerDepth = 0,
): Graph {
  const nodes: GraphNode[] = [{ id: center.id, name: center.name, group: 'center', depth: centerDepth }]
  const links: GraphLink[] = []
  const nodeIds = new Set([center.id])
  const linkKeys = new Set<string>()

  for (const r of relations) {
    const name = names[r.targetId]
    if (!name || r.targetId === center.id) continue
    if (!nodeIds.has(r.targetId)) {
      nodeIds.add(r.targetId)
      nodes.push({ id: r.targetId, name, group: r.group, depth: centerDepth + 1 })
    }
    const link = { source: center.id, target: r.targetId, label: r.label, group: r.group }
    if (!linkKeys.has(linkKey(link))) {
      linkKeys.add(linkKey(link))
      links.push(link)
    }
  }
  return { nodes, links }
}

/**
 * 펼친 그래프(added)를 기존 그래프(base)에 합친다.
 * 이미 있는 노드는 이름·종류를 그대로 두고 depth만 더 작은 값으로 맞춘다. 입력은 바꾸지 않는다.
 */
export function mergeGraph(base: Graph, added: Graph): Graph {
  const nodes = base.nodes.map((n) => ({ ...n }))
  const byId = new Map(nodes.map((n) => [n.id, n]))
  for (const n of added.nodes) {
    const existing = byId.get(n.id)
    if (existing) {
      existing.depth = Math.min(existing.depth, n.depth)
    } else {
      const copy = { ...n }
      nodes.push(copy)
      byId.set(copy.id, copy)
    }
  }

  const links = base.links.map((l) => ({ ...l }))
  const keys = new Set(links.map(linkKey))
  for (const l of added.links) {
    if (!keys.has(linkKey(l))) {
      keys.add(linkKey(l))
      links.push({ ...l })
    }
  }
  return { nodes, links }
}

export function canExpand(graph: Graph, nodeId: string): boolean {
  const node = graph.nodes.find((n) => n.id === nodeId)
  return node !== undefined && node.depth < MAX_DEPTH
}
