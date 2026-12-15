import { extractRelations } from '../../src/lib/relations'
import type { WikidataEntity } from '../../src/lib/types'
import { findThumbnails } from '../_shared/images'
import { apiUrl, badRequest, guard, jsonResponse, notFound, TTL, UpstreamError, WIKIDATA_API, wikiFetch, type Ctx } from '../_shared/wiki'

/** 선으로 그리지 않고 상세 패널에 태그로만 보여주는 속성 */
const TAG_PROPS: Record<string, string> = { P31: '분류', P366: '용도', P186: '재료', P1435: '문화재 지정' }
const MAX_TAGS_PER_KIND = 3
const LABEL_BATCH = 50

type Labels = Record<string, { value: string }>

const pickName = (labels: Labels | undefined) => labels?.ko?.value ?? labels?.en?.value

function itemIds(entity: WikidataEntity, prop: string): string[] {
  return (entity.claims[prop] ?? [])
    .map((c) => (c.mainsnak.datavalue?.value as { id?: string } | undefined)?.id)
    .filter((id): id is string => typeof id === 'string' && /^Q\d+$/.test(id))
}

/**
 * GET /api/entity?id=Q123
 * → { id, name, description, wikiTitle, relations, names, images, tags }
 */
export const onRequestGet = (ctx: Ctx) =>
  guard(async () => {
    const id = new URL(ctx.request.url).searchParams.get('id') ?? ''
    if (!/^Q\d{1,12}$/.test(id)) return badRequest()

    const body = await wikiFetch(
      apiUrl(WIKIDATA_API, {
        action: 'wbgetentities',
        ids: id,
        props: 'labels|descriptions|claims|sitelinks',
        languages: 'ko|en',
      }),
      ctx,
      TTL.entity,
    )
    const entity = Object.values(body.entities ?? {})[0] as (WikidataEntity & { missing?: string }) | undefined
    if (!entity || 'missing' in entity || !entity.claims) return notFound()

    const relations = extractRelations(entity)
    const tagIds = Object.keys(TAG_PROPS).flatMap((p) =>
      itemIds(entity, p)
        .slice(0, MAX_TAGS_PER_KIND)
        .map((targetId) => ({ kind: TAG_PROPS[p], targetId })),
    )

    const wanted = [...new Set([...relations.map((r) => r.targetId), ...tagIds.map((t) => t.targetId)])]
    const names: Record<string, string> = {}
    for (let i = 0; i < wanted.length; i += LABEL_BATCH) {
      const batch = wanted.slice(i, i + LABEL_BATCH)
      const labels = await wikiFetch(
        apiUrl(WIKIDATA_API, { action: 'wbgetentities', ids: batch.join('|'), props: 'labels', languages: 'ko|en' }),
        ctx,
        TTL.entity,
      )
      for (const [qid, e] of Object.entries(labels.entities ?? {})) {
        const name = pickName((e as { labels?: Labels }).labels)
        if (name) names[qid] = name
      }
    }

    const shown = relations.filter((r) => names[r.targetId])
    let images: Record<string, string> = {}
    try {
      images = await findThumbnails([entity.id, ...new Set(shown.map((r) => r.targetId))], ctx)
    } catch (e) {
      // 사진은 꾸밈이라, 못 가져와도 관계는 그대로 보여준다
      if (!(e instanceof UpstreamError)) throw e
    }

    return jsonResponse(
      {
        id: entity.id,
        name: pickName(entity.labels) ?? '이름 없음',
        description: entity.descriptions?.ko?.value ?? entity.descriptions?.en?.value ?? '',
        wikiTitle: entity.sitelinks?.kowiki?.title ?? null,
        relations: shown,
        names: Object.fromEntries(shown.map((r) => [r.targetId, names[r.targetId]])),
        images,
        tags: tagIds.filter((t) => names[t.targetId]).map((t) => ({ kind: t.kind, name: names[t.targetId] })),
      },
      200,
      3600,
    )
  })
