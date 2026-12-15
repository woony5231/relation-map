import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { onRequestGet as search } from '../functions/api/search'
import { onRequestGet as entity } from '../functions/api/entity'
import { onRequestGet as summary } from '../functions/api/summary'
import type { Ctx } from '../functions/_shared/wiki'

const fixture = (name: string) => JSON.parse(readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf-8'))

const env = { CONTACT: 'test@example.com' }

/** caches.default 흉내: URL을 키로 Response를 보관한다 */
function fakeCache() {
  const store = new Map<string, Response>()
  return {
    store,
    match: vi.fn(async (req: Request | string) => store.get(typeof req === 'string' ? req : req.url)?.clone()),
    put: vi.fn(async (req: Request | string, res: Response) => {
      store.set(typeof req === 'string' ? req : req.url, res.clone())
    }),
  }
}

function ctx(path: string): Ctx & { pending: Promise<unknown>[] } {
  const pending: Promise<unknown>[] = []
  return {
    request: new Request(`https://relation-map.test${path}`),
    env,
    waitUntil: (p: Promise<unknown>) => void pending.push(p),
    pending,
  }
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })

let cache: ReturnType<typeof fakeCache>
let fetchMock: ReturnType<typeof vi.fn>

beforeEach(() => {
  cache = fakeCache()
  vi.stubGlobal('caches', { default: cache })
  fetchMock = vi.fn()
  vi.stubGlobal('fetch', fetchMock)
})
afterEach(() => vi.unstubAllGlobals())

describe('/api/search', () => {
  it('search rejects empty and >100 chars', async () => {
    expect((await search(ctx('/api/search?q='))).status).toBe(400)
    expect((await search(ctx('/api/search?q=%20%20'))).status).toBe(400)
    expect((await search(ctx(`/api/search?q=${'가'.repeat(101)}`))).status).toBe(400)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('sets user agent and asks Korean', async () => {
    fetchMock.mockResolvedValue(json(fixture('search-sejong.json')))
    await search(ctx('/api/search?q=세종대왕'))
    const [url, init] = fetchMock.mock.calls[0]
    expect(new Headers(init.headers).get('User-Agent')).toBe('RelationMap/0.1 (test@example.com)')
    const u = new URL(url)
    expect(u.hostname).toBe('www.wikidata.org')
    expect(u.searchParams.get('action')).toBe('wbsearchentities')
    expect(u.searchParams.get('search')).toBe('세종대왕')
    expect(u.searchParams.get('language')).toBe('ko')
  })

  it('returns at most 7 results, drops list items, puts missing descriptions last', async () => {
    fetchMock.mockResolvedValue(
      json({
        search: [
          { id: 'Q11522535', label: '이순신' },
          { id: 'Q50184', label: '이순신', description: '조선의 무관 (1545–1598)' },
          { id: 'Q162873', label: '에펠탑에 있는 72명의 이름 목록', description: '위키미디어 목록 항목' },
        ],
      }),
    )
    const res = await search(ctx('/api/search?q=이순신'))
    expect(await res.json()).toEqual({
      results: [
        { id: 'Q50184', name: '이순신', description: '조선의 무관 (1545–1598)' },
        { id: 'Q11522535', name: '이순신', description: '' },
      ],
    })
  })

  it('upstream 429 returns 502 and is not cached', async () => {
    fetchMock.mockResolvedValue(new Response('slow down', { status: 429 }))
    const c = ctx('/api/search?q=세종대왕')
    const res = await search(c)
    await Promise.all(c.pending)
    expect(res.status).toBe(502)
    expect(await res.json()).toEqual({ error: 'upstream' })
    expect(cache.put).not.toHaveBeenCalled()
  })

  it('network failure (DNS, proxy) returns 502 instead of crashing', async () => {
    fetchMock.mockRejectedValue(new Error('Network connection failed: os error 11001'))
    const res = await search(ctx('/api/search?q=세종대왕'))
    expect(res.status).toBe(502)
    expect(await res.json()).toEqual({ error: 'upstream' })
  })

  it('treats a 200 response with an error body as upstream failure', async () => {
    fetchMock.mockResolvedValue(json({ error: { code: 'ratelimited' } }))
    expect((await search(ctx('/api/search?q=세종대왕'))).status).toBe(502)
  })

  it('second identical call hits cache', async () => {
    fetchMock.mockImplementation(async () => json(fixture('search-sejong.json')))
    const first = ctx('/api/search?q=세종대왕')
    await search(first)
    await Promise.all(first.pending)
    const res = await search(ctx('/api/search?q=세종대왕'))
    expect(res.status).toBe(200)
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })
})

describe('/api/entity', () => {
  it('entity rejects bad id', async () => {
    for (const id of ['Q1%26x%3Dy', 'P31', 'abc', '', 'Q']) {
      expect((await entity(ctx(`/api/entity?id=${id}`))).status).toBe(400)
    }
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('entity returns names for relation targets', async () => {
    const sejong = fixture('entity-sejong.json')
    fetchMock.mockImplementation(async (url: string) => {
      const ids = new URL(url).searchParams.get('ids')!
      if (ids === 'Q37682') return json(sejong)
      const entities = Object.fromEntries(
        ids.split('|').map((id, i) => [
          id,
          i === 0
            ? { id, labels: { en: { language: 'en', value: 'English Only' } } }
            : { id, labels: { ko: { language: 'ko', value: `이름${i}` }, en: { language: 'en', value: `name${i}` } } },
        ]),
      )
      return json({ entities })
    })
    const res = await entity(ctx('/api/entity?id=Q37682'))
    const body = await res.json()
    expect(res.status).toBe(200)
    expect(body.id).toBe('Q37682')
    expect(body.name).toBe('조선 세종')
    expect(body.description).toContain('제4대')
    expect(body.wikiTitle).toBe('세종')
    expect(body.relations).toHaveLength(20)
    for (const r of body.relations) expect(typeof body.names[r.targetId]).toBe('string')
    expect(Object.values(body.names)).toContain('English Only')
    const labelCall = new URL(fetchMock.mock.calls[1][0])
    expect(labelCall.searchParams.get('props')).toBe('labels')
    expect(labelCall.searchParams.get('ids')!.split('|').length).toBeLessThanOrEqual(50)
  })

  it('returns tags for 분류·용도·재료·문화재 without drawing them', async () => {
    const eiffel = fixture('entity-eiffel.json')
    fetchMock.mockImplementation(async (url: string) => {
      const ids = new URL(url).searchParams.get('ids')!
      if (ids === 'Q243') return json(eiffel)
      return json({
        entities: Object.fromEntries(ids.split('|').map((id) => [id, { id, labels: { ko: { language: 'ko', value: `라벨-${id}` } } }])),
      })
    })
    const body = await (await entity(ctx('/api/entity?id=Q243'))).json()
    expect(body.tags.length).toBeGreaterThan(0)
    for (const t of body.tags) expect(['분류', '용도', '재료', '문화재 지정']).toContain(t.kind)
    const tagIds = new Set(body.tags.map((t: { name: string }) => t.name))
    for (const r of body.relations) expect(tagIds.has(`라벨-${r.targetId}`) && r.prop === 'P31').toBe(false)
  })

  it('returns thumbnails from kowiki then enwiki, omitting ids without images', async () => {
    const center = {
      id: 'Q1',
      labels: { ko: { language: 'ko', value: '가운데' } },
      descriptions: {},
      sitelinks: { kowiki: { site: 'kowiki', title: '가운데' } },
      claims: {
        P40: ['Q2', 'Q3', 'Q4'].map((id) => ({ mainsnak: { snaktype: 'value', datavalue: { value: { id } } } })),
      },
    }
    fetchMock.mockImplementation(async (url: string) => {
      const u = new URL(url)
      const p = u.searchParams
      if (u.hostname === 'www.wikidata.org' && p.get('props') === 'labels|descriptions|claims|sitelinks') return json({ entities: { Q1: center } })
      if (u.hostname === 'www.wikidata.org' && p.get('props') === 'labels') {
        return json({ entities: Object.fromEntries(p.get('ids')!.split('|').map((id) => [id, { id, labels: { ko: { value: `이름${id}` } } }])) })
      }
      if (u.hostname === 'www.wikidata.org' && p.get('props') === 'sitelinks') {
        expect(p.get('sitefilter')).toBe('kowiki|enwiki')
        return json({
          entities: {
            Q1: { id: 'Q1', sitelinks: { kowiki: { title: '가운데' } } },
            Q2: { id: 'Q2', sitelinks: { kowiki: { title: '둘' }, enwiki: { title: 'Two' } } },
            Q3: { id: 'Q3', sitelinks: { enwiki: { title: 'Three' } } },
            Q4: { id: 'Q4', sitelinks: {} },
          },
        })
      }
      if (u.hostname === 'ko.wikipedia.org') {
        expect(p.get('pithumbsize')).toBe('96')
        return json({
          query: {
            pages: [
              { title: '가운데', thumbnail: { source: 'https://upload.wikimedia.org/ko1.jpg' } },
              { title: '둘' },
            ],
          },
        })
      }
      if (u.hostname === 'en.wikipedia.org') {
        const titles = p.get('titles')!.split('|')
        expect(titles.sort()).toEqual(['Three', 'Two'])
        return json({ query: { pages: [{ title: 'Two', thumbnail: { source: 'https://upload.wikimedia.org/en2.jpg' } }, { title: 'Three' }] } })
      }
      throw new Error(`unexpected ${url}`)
    })
    const body = await (await entity(ctx('/api/entity?id=Q1'))).json()
    expect(body.images).toEqual({ Q1: 'https://upload.wikimedia.org/ko1.jpg', Q2: 'https://upload.wikimedia.org/en2.jpg' })
    expect(body.relations).toHaveLength(3)
  })

  it('image lookup failure still returns relations', async () => {
    const sejong = fixture('entity-sejong.json')
    fetchMock.mockImplementation(async (url: string) => {
      const p = new URL(url).searchParams
      if (p.get('ids') === 'Q37682' && p.get('props') !== 'sitelinks') return json(sejong)
      if (p.get('props') === 'labels') {
        return json({ entities: Object.fromEntries(p.get('ids')!.split('|').map((id) => [id, { id, labels: { ko: { value: id } } }])) })
      }
      return new Response('boom', { status: 500 })
    })
    const res = await entity(ctx('/api/entity?id=Q37682'))
    const body = await res.json()
    expect(res.status).toBe(200)
    expect(body.relations).toHaveLength(20)
    expect(body.images).toEqual({})
  })

  it('returns 404 for a missing entity', async () => {
    fetchMock.mockResolvedValue(json({ entities: { Q999999999: { id: 'Q999999999', missing: '' } } }))
    expect((await entity(ctx('/api/entity?id=Q999999999'))).status).toBe(404)
  })
})

describe('/api/summary', () => {
  it('rejects empty and too long titles', async () => {
    expect((await summary(ctx('/api/summary?title='))).status).toBe(400)
    expect((await summary(ctx(`/api/summary?title=${'a'.repeat(201)}`))).status).toBe(400)
  })

  it('returns extract, thumbnail and url from Korean Wikipedia', async () => {
    fetchMock.mockResolvedValue(
      json({
        query: {
          pages: [{ title: '세종', extract: '세종은 조선의 제4대 국왕이다.', thumbnail: { source: 'https://upload.wikimedia.org/x.jpg' } }],
        },
      }),
    )
    const res = await summary(ctx('/api/summary?title=세종'))
    expect(await res.json()).toEqual({
      extract: '세종은 조선의 제4대 국왕이다.',
      thumbnail: 'https://upload.wikimedia.org/x.jpg',
      url: 'https://ko.wikipedia.org/wiki/%EC%84%B8%EC%A2%85',
    })
    const u = new URL(fetchMock.mock.calls[0][0])
    expect(u.hostname).toBe('ko.wikipedia.org')
    expect(u.searchParams.get('titles')).toBe('세종')
  })

  it('returns 404 when the page is missing', async () => {
    fetchMock.mockResolvedValue(json({ query: { pages: [{ title: '없는문서', missing: true }] } }))
    expect((await summary(ctx('/api/summary?title=없는문서'))).status).toBe(404)
  })
})
