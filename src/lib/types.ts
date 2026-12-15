export type RelationGroup = 'people' | 'place' | 'org' | 'work' | 'maker'

export type Relation = {
  prop: string
  label: string
  group: RelationGroup
  targetId: string
}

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
