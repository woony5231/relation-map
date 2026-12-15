import { apiUrl, badRequest, guard, jsonResponse, TTL, WIKIDATA_API, wikiFetch, type Ctx } from '../_shared/wiki'

const LIST_ITEM = new Set(['위키미디어 목록 항목', 'Wikimedia list article'])
const MAX_RESULTS = 7

type WbSearchItem = { id: string; label?: string; description?: string }

/** GET /api/search?q=검색어 → { results: [{ id, name, description }] } */
export const onRequestGet = (ctx: Ctx) =>
  guard(async () => {
    const q = new URL(ctx.request.url).searchParams.get('q')?.trim() ?? ''
    if (q.length === 0 || q.length > 100) return badRequest()

    const body = await wikiFetch(
      apiUrl(WIKIDATA_API, {
        action: 'wbsearchentities',
        search: q,
        language: 'ko',
        uselang: 'ko',
        type: 'item',
        limit: '12',
      }),
      ctx,
      TTL.search,
    )

    const items = ((body.search ?? []) as WbSearchItem[])
      .filter((s) => /^Q\d+$/.test(s.id) && s.label && !LIST_ITEM.has(s.description ?? ''))
      .map((s) => ({ id: s.id, name: s.label!, description: s.description ?? '' }))
    const withDesc = items.filter((s) => s.description)
    const withoutDesc = items.filter((s) => !s.description)

    return jsonResponse({ results: [...withDesc, ...withoutDesc].slice(0, MAX_RESULTS) }, 200, 300)
  })
