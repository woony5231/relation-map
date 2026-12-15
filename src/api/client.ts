import type { Relation } from '../lib/types'

export type SearchResult = { id: string; name: string; description: string }

export type EntityResponse = {
  id: string
  name: string
  description: string
  wikiTitle: string | null
  relations: Relation[]
  names: Record<string, string>
  /** 대표 사진 96px 썸네일 주소. 사진이 없는 id는 빠져 있다 */
  images: Record<string, string>
  tags: { kind: string; name: string }[]
}

export type Summary = { extract: string; thumbnail: string | null; url: string }

export class ApiError extends Error {
  status: number
  constructor(status: number) {
    super(`API ${status}`)
    this.status = status
  }
}

async function get<T>(path: string): Promise<T> {
  let res: Response
  try {
    res = await fetch(path)
  } catch {
    throw new ApiError(0)
  }
  if (!res.ok) throw new ApiError(res.status)
  return (await res.json()) as T
}

export async function searchEntities(q: string): Promise<SearchResult[]> {
  const body = await get<{ results: SearchResult[] }>(`/api/search?q=${encodeURIComponent(q)}`)
  return body.results
}

export function getEntity(id: string): Promise<EntityResponse> {
  return get<EntityResponse>(`/api/entity?id=${encodeURIComponent(id)}`)
}

/** 위키백과 문서가 없으면 null */
export async function getSummary(title: string): Promise<Summary | null> {
  try {
    return await get<Summary>(`/api/summary?title=${encodeURIComponent(title)}`)
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) return null
    throw e
  }
}
