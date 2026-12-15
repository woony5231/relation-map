import { apiUrl, TTL, WIKIDATA_API, wikiFetch, type Ctx } from './wiki'

const BATCH = 50
const THUMB_PX = '96'

const chunks = <T,>(arr: T[], size: number) => Array.from({ length: Math.ceil(arr.length / size) }, (_, i) => arr.slice(i * size, i * size + size))

type Page = { title: string; thumbnail?: { source: string } }

async function pageThumbs(host: 'ko' | 'en', titles: string[], ctx: Ctx): Promise<Record<string, string>> {
  const out: Record<string, string> = {}
  for (const batch of chunks(titles, BATCH)) {
    const body = await wikiFetch(
      apiUrl(`https://${host}.wikipedia.org/w/api.php`, {
        action: 'query',
        prop: 'pageimages',
        piprop: 'thumbnail',
        pithumbsize: THUMB_PX,
        formatversion: '2',
        titles: batch.join('|'),
      }),
      ctx,
      TTL.entity,
    )
    for (const p of (body.query?.pages ?? []) as Page[]) {
      if (p.thumbnail?.source) out[p.title] = p.thumbnail.source
    }
  }
  return out
}

/**
 * 위키데이터 id들의 대표 사진(96px 썸네일) 주소를 찾는다.
 * 1) 위키데이터에서 kowiki·enwiki 문서 제목만 받고  2) 한국어 위키백과 → 없으면 영어 위키백과 pageimages.
 * 사진이 없는 id는 결과에 넣지 않는다. 실패하면 던진다(호출하는 쪽에서 빈 결과로 처리).
 */
export async function findThumbnails(ids: string[], ctx: Ctx): Promise<Record<string, string>> {
  const ko = new Map<string, string>()
  const en = new Map<string, string>()
  for (const batch of chunks(ids, BATCH)) {
    const body = await wikiFetch(
      apiUrl(WIKIDATA_API, { action: 'wbgetentities', ids: batch.join('|'), props: 'sitelinks', sitefilter: 'kowiki|enwiki' }),
      ctx,
      TTL.entity,
    )
    for (const [id, e] of Object.entries(body.entities ?? {})) {
      const links = (e as { sitelinks?: Record<string, { title: string }> }).sitelinks ?? {}
      if (links.kowiki?.title) ko.set(id, links.kowiki.title)
      if (links.enwiki?.title) en.set(id, links.enwiki.title)
    }
  }

  const images: Record<string, string> = {}
  const koThumbs = ko.size ? await pageThumbs('ko', [...new Set(ko.values())], ctx) : {}
  for (const [id, title] of ko) if (koThumbs[title]) images[id] = koThumbs[title]

  const rest = [...en].filter(([id]) => !images[id])
  const enThumbs = rest.length ? await pageThumbs('en', [...new Set(rest.map(([, t]) => t))], ctx) : {}
  for (const [id, title] of rest) if (enThumbs[title]) images[id] = enThumbs[title]

  return images
}
