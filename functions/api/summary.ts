import { apiUrl, badRequest, guard, jsonResponse, KOWIKI_API, notFound, TTL, wikiFetch, type Ctx } from '../_shared/wiki'

type Page = { title: string; missing?: boolean; extract?: string; thumbnail?: { source: string } }

/** GET /api/summary?title=문서제목 → { extract, thumbnail, url } (한국어 위키백과 첫 문단) */
export const onRequestGet = (ctx: Ctx) =>
  guard(async () => {
    const title = new URL(ctx.request.url).searchParams.get('title')?.trim() ?? ''
    if (title.length === 0 || title.length > 200) return badRequest()

    const body = await wikiFetch(
      apiUrl(KOWIKI_API, {
        action: 'query',
        prop: 'extracts|pageimages',
        exintro: '1',
        explaintext: '1',
        exsentences: '4',
        piprop: 'thumbnail',
        pithumbsize: '400',
        redirects: '1',
        formatversion: '2',
        titles: title,
      }),
      ctx,
      TTL.summary,
    )
    const page = (body.query?.pages ?? [])[0] as Page | undefined
    if (!page || page.missing) return notFound()

    return jsonResponse(
      {
        extract: page.extract ?? '',
        thumbnail: page.thumbnail?.source ?? null,
        url: `https://ko.wikipedia.org/wiki/${encodeURIComponent(page.title.replace(/ /g, '_'))}`,
      },
      200,
      3600,
    )
  })
