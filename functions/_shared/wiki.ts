/** Pages Functions가 쓰는 공통 함수: User-Agent, 캐시, 응답 만들기 */

export type Env = { CONTACT?: string }

/** Pages Functions의 context 중 이 앱이 쓰는 부분 */
export type Ctx = {
  request: Request
  env: Env
  waitUntil: (p: Promise<unknown>) => void
}

export const TTL = { search: 3600, entity: 86400, summary: 86400 } as const

export class UpstreamError extends Error {}

export const jsonResponse = (body: unknown, status = 200, maxAge = 0) =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': maxAge > 0 ? `public, max-age=${maxAge}` : 'no-store',
    },
  })

export const badRequest = () => jsonResponse({ error: 'bad_request' }, 400)
export const notFound = () => jsonResponse({ error: 'not_found' }, 404)
export const upstreamFailed = () => jsonResponse({ error: 'upstream' }, 502)

type EdgeCache = {
  match(key: Request | string): Promise<Response | undefined>
  put(key: Request | string, res: Response): Promise<void>
}

function edgeCache(): EdgeCache | undefined {
  return (globalThis as { caches?: { default?: EdgeCache } }).caches?.default
}

/**
 * 위키 API를 부르고 JSON을 돌려준다.
 * - 연락처가 들어간 User-Agent를 붙인다 (위키미디어 정책).
 * - 성공한 결과만 ttl초 동안 Cloudflare 캐시에 둔다.
 * - HTTP 오류나 본문의 error는 UpstreamError로 던진다 (캐시하지 않음).
 */
export async function wikiFetch(url: string, ctx: Ctx, ttl: number): Promise<any> {
  const cache = edgeCache()
  const hit = await cache?.match(url)
  if (hit) return hit.json()

  let res: Response
  try {
    res = await fetch(url, {
      headers: {
        'User-Agent': `RelationMap/0.1 (${ctx.env.CONTACT ?? 'contact not set'})`,
        Accept: 'application/json',
      },
    })
  } catch (e) {
    // DNS 실패, 연결 끊김 등 네트워크 오류도 위키 실패(502)로 다룬다
    console.error('wiki fetch failed:', e instanceof Error ? e.message : e)
    throw new UpstreamError('network')
  }
  if (!res.ok) throw new UpstreamError(`wiki ${res.status}`)
  let body: any
  try {
    body = await res.json()
  } catch {
    throw new UpstreamError('bad json')
  }
  if (body && typeof body === 'object' && 'error' in body) throw new UpstreamError('wiki error body')

  if (cache) {
    const stored = new Response(JSON.stringify(body), {
      headers: { 'content-type': 'application/json', 'cache-control': `public, max-age=${ttl}` },
    })
    ctx.waitUntil(cache.put(url, stored))
  }
  return body
}

export const WIKIDATA_API = 'https://www.wikidata.org/w/api.php'
export const KOWIKI_API = 'https://ko.wikipedia.org/w/api.php'

export function apiUrl(base: string, params: Record<string, string>): string {
  const u = new URL(base)
  for (const [k, v] of Object.entries(params)) u.searchParams.set(k, v)
  u.searchParams.set('format', 'json')
  return u.toString()
}

/** 핸들러 실행 중 위키 오류는 502로 바꾼다 */
export async function guard(run: () => Promise<Response>): Promise<Response> {
  try {
    return await run()
  } catch (e) {
    if (e instanceof UpstreamError) return upstreamFailed()
    throw e
  }
}
