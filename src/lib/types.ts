export type RelationGroup = 'people' | 'place' | 'org' | 'work' | 'maker'

export type Relation = {
  prop: string
  label: string
  group: RelationGroup
  targetId: string
}

export type GraphNode = {
  id: string
  name: string
  group: RelationGroup | 'center'
  /** 처음 검색한 대상 = 0, 그 이웃 = 1 … 최대 3 */
  depth: number
}

export type GraphLink = {
  source: string
  target: string
  label: string
  group: RelationGroup
}

export type Graph = { nodes: GraphNode[]; links: GraphLink[] }

type LangValue = { language: string; value: string }

export type WikidataClaim = {
  mainsnak: {
    snaktype: string
    datavalue?: { type?: string; value?: unknown }
  }
}

/** 위키데이터 wbgetentities 응답의 entities[Q] 중 이 앱이 쓰는 부분 */
export type WikidataEntity = {
  id: string
  labels: Record<string, LangValue>
  descriptions: Record<string, LangValue>
  claims: Record<string, WikidataClaim[]>
  sitelinks: Record<string, { site: string; title: string }>
}
