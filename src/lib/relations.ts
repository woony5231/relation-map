import type { Relation, RelationGroup, WikidataEntity } from './types'

/** 관계맵에 선으로 그리는 위키데이터 속성 36개 (2026-12-15 스파이크 결과로 확정) */
export const RELATION_PROPS: Record<string, { label: string; group: RelationGroup }> = {
  // 인물
  P22: { label: '아버지', group: 'people' },
  P25: { label: '어머니', group: 'people' },
  P26: { label: '배우자', group: 'people' },
  P40: { label: '자녀', group: 'people' },
  P3373: { label: '형제자매', group: 'people' },
  P3342: { label: '주요 인물', group: 'people' },
  P737: { label: '영향 받음', group: 'people' },
  // 장소
  P19: { label: '출생지', group: 'place' },
  P20: { label: '사망지', group: 'place' },
  P119: { label: '매장지', group: 'place' },
  P27: { label: '국적', group: 'place' },
  P131: { label: '위치한 지역', group: 'place' },
  P17: { label: '국가', group: 'place' },
  P276: { label: '위치', group: 'place' },
  P361: { label: '~의 일부', group: 'place' },
  // 소속·직업
  P69: { label: '학교', group: 'org' },
  P108: { label: '소속', group: 'org' },
  P39: { label: '직위', group: 'org' },
  P463: { label: '회원', group: 'org' },
  P106: { label: '직업', group: 'org' },
  // 업적·사건
  P800: { label: '대표 작품', group: 'work' },
  P166: { label: '수상', group: 'work' },
  P607: { label: '참전', group: 'work' },
  P793: { label: '주요 사건', group: 'work' },
  P1441: { label: '등장 작품', group: 'work' },
  P50: { label: '저자', group: 'work' },
  // 만든 이·관리
  P84: { label: '건축가', group: 'maker' },
  P631: { label: '구조 설계', group: 'maker' },
  P88: { label: '의뢰인', group: 'maker' },
  P170: { label: '만든 사람', group: 'maker' },
  P57: { label: '감독', group: 'maker' },
  P112: { label: '설립자', group: 'maker' },
  P127: { label: '소유자', group: 'maker' },
  P137: { label: '운영자', group: 'maker' },
  P749: { label: '모회사', group: 'maker' },
  P138: { label: '이름의 유래', group: 'maker' },
}

const GROUP_ORDER: RelationGroup[] = ['people', 'place', 'org', 'work', 'maker']

function targetIdOf(claim: WikidataEntity['claims'][string][number]): string | null {
  const value = claim.mainsnak.datavalue?.value
  if (value && typeof value === 'object' && 'id' in value) {
    const id = (value as { id: unknown }).id
    if (typeof id === 'string' && /^Q\d+$/.test(id)) return id
  }
  return null
}

/**
 * 엔티티의 claims에서 RELATION_PROPS에 있는 관계만 뽑는다.
 * max를 넘으면 종류(group)별로 돌아가며 하나씩 골라, 한 종류가 자리를 다 차지하지 않게 한다.
 */
export function extractRelations(entity: WikidataEntity, max = 20): Relation[] {
  const byGroup = new Map<RelationGroup, Relation[]>(GROUP_ORDER.map((g) => [g, []]))
  const seen = new Set<string>()

  for (const [prop, meta] of Object.entries(RELATION_PROPS)) {
    for (const claim of entity.claims[prop] ?? []) {
      const targetId = targetIdOf(claim)
      if (!targetId || targetId === entity.id) continue
      const key = `${prop}|${targetId}`
      if (seen.has(key)) continue
      seen.add(key)
      byGroup.get(meta.group)!.push({ prop, label: meta.label, group: meta.group, targetId })
    }
  }

  const all = GROUP_ORDER.flatMap((g) => byGroup.get(g)!)
  if (all.length <= max) return all

  const picked: Relation[] = []
  const cursors = new Map<RelationGroup, number>(GROUP_ORDER.map((g) => [g, 0]))
  while (picked.length < max) {
    let progressed = false
    for (const g of GROUP_ORDER) {
      const list = byGroup.get(g)!
      const i = cursors.get(g)!
      if (i < list.length && picked.length < max) {
        picked.push(list[i])
        cursors.set(g, i + 1)
        progressed = true
      }
    }
    if (!progressed) break
  }
  return picked
}
