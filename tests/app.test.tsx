// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import type { EntityResponse } from '../src/api/client'
import type { Graph } from '../src/lib/types'

vi.mock('../src/api/client', async (orig) => {
  const real = await orig<typeof import('../src/api/client')>()
  return { ...real, searchEntities: vi.fn(), getEntity: vi.fn(), getSummary: vi.fn() }
})

// ECharts는 jsdom에서 그릴 수 없어서, 노드를 버튼 목록으로 보여주는 가짜로 바꾼다
vi.mock('../src/components/RelationCanvas', () => ({
  RelationCanvas: ({ graph, onSelect, onExpand }: { graph: Graph; onSelect: (id: string) => void; onExpand: (id: string) => void }) => (
    <ul aria-label="관계맵">
      {graph.nodes.map((n) => (
        <li key={n.id}>
          <button type="button" onClick={() => onSelect(n.id)} onDoubleClick={() => onExpand(n.id)}>
            노드:{n.name}
          </button>
        </li>
      ))}
    </ul>
  ),
}))

import { ApiError, getEntity, getSummary, searchEntities } from '../src/api/client'
import App from '../src/App'

const entity = (id: string, name: string, rel: [string, string][] = [], depthNames: Record<string, string> = {}): EntityResponse => ({
  id,
  name,
  description: `${name} 설명`,
  wikiTitle: name,
  relations: rel.map(([targetId, label]) => ({ prop: 'P40', label, group: 'people' as const, targetId })),
  names: depthNames,
  images: {},
  tags: [],
})

const ENTITIES: Record<string, EntityResponse> = {
  Q1: entity('Q1', '가', [['Q2', '자녀']], { Q2: '나' }),
  Q2: entity('Q2', '나', [['Q3', '자녀']], { Q3: '다' }),
  Q3: entity('Q3', '다', [['Q4', '자녀']], { Q4: '라' }),
  Q4: entity('Q4', '라', [['Q5', '자녀']], { Q5: '마' }),
  Q9: entity('Q9', '외톨이'),
}

beforeEach(() => {
  window.history.replaceState(null, '', '/')
  vi.mocked(getEntity).mockImplementation(async (id: string) => ENTITIES[id])
  vi.mocked(getSummary).mockResolvedValue({ extract: '요약 문장', thumbnail: null, url: 'https://ko.wikipedia.org/wiki/x' })
  vi.mocked(searchEntities).mockResolvedValue([{ id: 'Q1', name: '가', description: '첫 번째' }])
})
afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

const type = (text: string) => fireEvent.change(screen.getByRole('combobox', { name: '검색' }), { target: { value: text } })

describe('App', () => {
  it('first screen shows four featured cards, category tabs and explore chips', () => {
    render(<App />)
    expect(screen.getAllByRole('button', { name: /의|사람들|세계|뿌리/ }).filter((b) => b.classList.contains('card'))).toHaveLength(4)
    for (const t of ['전체', '인물', '역사', '장소', '작품', '기업']) expect(screen.getByRole('tab', { name: t })).toBeTruthy()
    for (const c of ['광개토대왕', '경복궁', '훈민정음']) expect(screen.getByRole('button', { name: c })).toBeTruthy()
  })

  it('category tab filters the featured cards', () => {
    render(<App />)
    fireEvent.click(screen.getByRole('tab', { name: '기업' }))
    const cards = screen.getAllByRole('button').filter((b) => b.classList.contains('card'))
    expect(cards.map((c) => c.getAttribute('aria-label'))).toEqual(['삼성전자의 뿌리'])
  })

  it('shows search suggestions with descriptions and opens the picked one', async () => {
    render(<App />)
    type('가')
    fireEvent.click(await screen.findByRole('option', { name: /가.*첫 번째/ }))
    expect(await screen.findByRole('button', { name: '노드:나' })).toBeTruthy()
    expect(window.location.search).toBe('?q=Q1')
  })

  it('shows empty message when search has no results', async () => {
    vi.mocked(searchEntities).mockResolvedValue([])
    render(<App />)
    type('없는대상')
    expect(await screen.findByText('찾는 대상이 없어요. 다른 이름으로 검색해 보세요')).toBeTruthy()
  })

  it('shows no-relation message', async () => {
    window.history.replaceState(null, '', '/?q=Q9')
    render(<App />)
    expect(await screen.findByText('연결된 정보가 아직 없어요')).toBeTruthy()
    expect(screen.getByRole('button', { name: '노드:외톨이' })).toBeTruthy()
  })

  it('opens graph from ?q= in URL and shows the detail panel', async () => {
    window.history.replaceState(null, '', '/?q=Q1')
    render(<App />)
    expect(await screen.findByRole('heading', { name: '가' })).toBeTruthy()
    expect(await screen.findByText('요약 문장')).toBeTruthy()
    expect(getEntity).toHaveBeenCalledWith('Q1')
  })

  it('ignores a malformed ?q=', () => {
    window.history.replaceState(null, '', '/?q=abc')
    render(<App />)
    expect(getEntity).not.toHaveBeenCalled()
  })

  it('shows retry button on ApiError', async () => {
    vi.mocked(getEntity).mockRejectedValueOnce(new ApiError(502))
    window.history.replaceState(null, '', '/?q=Q1')
    render(<App />)
    fireEvent.click(await screen.findByRole('button', { name: '다시 시도' }))
    expect(await screen.findByRole('button', { name: '노드:나' })).toBeTruthy()
    expect(getEntity).toHaveBeenCalledTimes(2)
  })

  it('expands a node and hides the expand button at depth 3', async () => {
    window.history.replaceState(null, '', '/?q=Q1')
    render(<App />)
    for (const [node, next] of [
      ['나', '다'],
      ['다', '라'],
    ]) {
      fireEvent.click(await screen.findByRole('button', { name: `노드:${node}` }))
      fireEvent.click(await screen.findByRole('button', { name: '여기서 더 펼치기' }))
      expect(await screen.findByRole('button', { name: `노드:${next}` })).toBeTruthy()
    }
    fireEvent.click(screen.getByRole('button', { name: '노드:라' }))
    await screen.findByRole('heading', { name: '라' })
    expect(screen.queryByRole('button', { name: '여기서 더 펼치기' })).toBeNull()
  })

  it('opens an explore chip via search', async () => {
    render(<App />)
    fireEvent.click(screen.getByRole('button', { name: '경복궁' }))
    await waitFor(() => expect(searchEntities).toHaveBeenCalledWith('경복궁'))
    expect(await screen.findByRole('button', { name: '노드:나' })).toBeTruthy()
  })

  it('panel lists relations and selects on click', async () => {
    window.history.replaceState(null, '', '/?q=Q1')
    render(<App />)
    const list = await screen.findByRole('list', { name: '관계 목록' })
    fireEvent.click(within(list).getByRole('button', { name: /나/ }))
    expect(await screen.findByRole('heading', { name: '나' })).toBeTruthy()
  })

  it('breadcrumb shows expansion path', async () => {
    window.history.replaceState(null, '', '/?q=Q1')
    render(<App />)
    fireEvent.click(await screen.findByRole('button', { name: '노드:나' }))
    fireEvent.click(await screen.findByRole('button', { name: '여기서 더 펼치기' }))
    await screen.findByRole('button', { name: '노드:다' })
    const crumb = screen.getByRole('navigation', { name: '탐험 경로' })
    expect(within(crumb).getAllByRole('button').map((b) => b.textContent)).toEqual(['가', '나'])
  })

  it('does not expand the same node twice', async () => {
    window.history.replaceState(null, '', '/?q=Q1')
    render(<App />)
    fireEvent.click(await screen.findByRole('button', { name: '노드:나' }))
    const btn = await screen.findByRole('button', { name: '여기서 더 펼치기' })
    fireEvent.click(btn)
    fireEvent.click(btn)
    await screen.findByRole('button', { name: '노드:다' })
    expect(screen.getAllByRole('button', { name: '노드:다' })).toHaveLength(1)
  })

  it('double clicking a node expands it', async () => {
    window.history.replaceState(null, '', '/?q=Q1')
    render(<App />)
    fireEvent.doubleClick(await screen.findByRole('button', { name: '노드:나' }))
    expect(await screen.findByRole('button', { name: '노드:다' })).toBeTruthy()
  })

  it('double clicking an expanded node shows a notice instead', async () => {
    window.history.replaceState(null, '', '/?q=Q1')
    render(<App />)
    fireEvent.doubleClick(await screen.findByRole('button', { name: '노드:가' }))
    expect(await screen.findByText('가은(는) 이미 펼쳤어요')).toBeTruthy()
  })

  it('reset button collapses back to the first search', async () => {
    window.history.replaceState(null, '', '/?q=Q1')
    render(<App />)
    const reset = await screen.findByRole('button', { name: '처음으로' })
    expect((reset as HTMLButtonElement).disabled).toBe(true)
    fireEvent.doubleClick(await screen.findByRole('button', { name: '노드:나' }))
    await screen.findByRole('button', { name: '노드:다' })
    expect((reset as HTMLButtonElement).disabled).toBe(false)
    fireEvent.click(reset)
    await waitFor(() => expect(screen.queryByRole('button', { name: '노드:다' })).toBeNull())
    expect(screen.getByRole('button', { name: '노드:나' })).toBeTruthy()
    const crumb = screen.getByRole('navigation', { name: '탐험 경로' })
    expect(within(crumb).getAllByRole('button').map((b) => b.textContent)).toEqual(['가'])
    expect((reset as HTMLButtonElement).disabled).toBe(true)
  })
})
