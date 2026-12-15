import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react'
import './App.css'
import { ApiError, getEntity, getSummary, searchEntities, type EntityResponse, type Summary } from './api/client'
import { DetailPanel } from './components/DetailPanel'
import { Legend } from './components/Legend'
import { SearchBar } from './components/SearchBar'
import { buildGraph, canExpand, mergeGraph } from './lib/graph'
import type { Graph, RelationGroup } from './lib/types'

// 관계맵(ECharts)은 무거워서 첫 화면 뒤에 따로 불러온다
const RelationGraph = lazy(() => import('./components/RelationGraph').then((m) => ({ default: m.RelationGraph })))

const SUGGESTIONS = ['세종대왕', '이순신', '에펠탑', '아인슈타인', '해리 포터', '삼성전자']

type Status = { kind: 'idle' } | { kind: 'loading' } | { kind: 'ok' } | { kind: 'error'; message: string }

const errorMessage = (e: unknown) =>
  e instanceof ApiError && e.status === 404 ? '해당 대상을 찾지 못했어요' : '정보를 불러오지 못했어요'

function useDarkMode() {
  const query = typeof window !== 'undefined' ? window.matchMedia?.('(prefers-color-scheme: dark)') : undefined
  const [dark, setDark] = useState(query?.matches ?? false)
  useEffect(() => {
    if (!query) return
    const on = (e: MediaQueryListEvent) => setDark(e.matches)
    query.addEventListener('change', on)
    return () => query.removeEventListener('change', on)
  }, [query])
  return dark
}

export default function App() {
  const dark = useDarkMode()
  const [graph, setGraph] = useState<Graph | null>(null)
  const [hidden, setHidden] = useState<Set<RelationGroup>>(new Set())
  const [status, setStatus] = useState<Status>({ kind: 'idle' })
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [selectedEntity, setSelectedEntity] = useState<EntityResponse | null>(null)
  const [summary, setSummary] = useState<Summary | null | 'loading'>(null)
  const [expanded, setExpanded] = useState<Set<string>>(new Set())
  const [expanding, setExpanding] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)

  const cache = useRef(new Map<string, EntityResponse>())
  const lastAction = useRef<(() => void) | null>(null)
  const selectSeq = useRef(0)

  const loadEntity = useCallback(async (id: string) => {
    const hit = cache.current.get(id)
    if (hit) return hit
    const ent = await getEntity(id)
    cache.current.set(id, ent)
    return ent
  }, [])

  const select = useCallback(
    async (id: string) => {
      const mine = ++selectSeq.current
      setSelectedId(id)
      setSelectedEntity(cache.current.get(id) ?? null)
      setSummary('loading')
      try {
        const ent = await loadEntity(id)
        if (mine !== selectSeq.current) return
        setSelectedEntity(ent)
        const s = ent.wikiTitle ? await getSummary(ent.wikiTitle) : null
        if (mine === selectSeq.current) setSummary(s)
      } catch {
        if (mine === selectSeq.current) setSummary(null)
      }
    },
    [loadEntity],
  )

  const open = useCallback(
    async (id: string) => {
      lastAction.current = () => void open(id)
      setStatus({ kind: 'loading' })
      setNotice(null)
      try {
        const ent = await loadEntity(id)
        const g = buildGraph({ id: ent.id, name: ent.name }, ent.relations, ent.names, 0)
        setGraph(g)
        setExpanded(new Set([ent.id]))
        setHidden(new Set())
        setStatus({ kind: 'ok' })
        if (g.links.length === 0) setNotice('연결된 정보가 아직 없어요')
        window.history.replaceState(null, '', `?q=${ent.id}`)
        void select(ent.id)
      } catch (e) {
        setStatus({ kind: 'error', message: errorMessage(e) })
      }
    },
    [loadEntity, select],
  )

  const openByName = useCallback(
    async (name: string) => {
      lastAction.current = () => void openByName(name)
      setStatus({ kind: 'loading' })
      try {
        const [first] = await searchEntities(name)
        if (first) await open(first.id)
        else setStatus({ kind: 'error', message: '찾는 대상이 없어요. 다른 이름으로 검색해 보세요' })
      } catch (e) {
        setStatus({ kind: 'error', message: errorMessage(e) })
      }
    },
    [open],
  )

  const expand = useCallback(
    async (id: string) => {
      if (!graph) return
      const node = graph.nodes.find((n) => n.id === id)
      if (!node) return
      lastAction.current = () => void expand(id)
      setExpanding(true)
      try {
        const ent = await loadEntity(id)
        const added = buildGraph({ id, name: node.name }, ent.relations, ent.names, node.depth)
        setGraph((g) => (g ? mergeGraph(g, added) : g))
        setExpanded((s) => new Set(s).add(id))
        setNotice(added.links.length === 0 ? `${node.name}에는 더 연결된 정보가 없어요` : null)
        if (status.kind === 'error') setStatus({ kind: 'ok' })
      } catch (e) {
        setStatus({ kind: 'error', message: errorMessage(e) })
      } finally {
        setExpanding(false)
      }
    },
    [graph, loadEntity, status.kind],
  )

  useEffect(() => {
    const q = new URLSearchParams(window.location.search).get('q')
    if (q && /^Q\d{1,12}$/.test(q)) void open(q)
    // 처음 한 번만 주소의 ?q= 를 읽는다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const toggle = (g: RelationGroup) =>
    setHidden((h) => {
      const next = new Set(h)
      if (next.has(g)) next.delete(g)
      else next.add(g)
      return next
    })

  const selectedNode = graph?.nodes.find((n) => n.id === selectedId)

  return (
    <div className="app">
      <header className="top">
        <a className="brand" href="/">
          관계맵
        </a>
        <SearchBar onSelect={(id) => void open(id)} />
      </header>

      <main className={graph && selectedNode ? 'stage with-panel' : 'stage'}>
        {status.kind === 'error' && (
          <div className="banner" role="alert">
            <span>{status.message}</span>
            {status.message !== '찾는 대상이 없어요. 다른 이름으로 검색해 보세요' && (
              <button type="button" onClick={() => lastAction.current?.()}>
                다시 시도
              </button>
            )}
          </div>
        )}
        {status.kind === 'loading' && !graph && <p className="center-note">관계를 찾는 중…</p>}

        {!graph && status.kind !== 'loading' && (
          <section className="intro">
            <h1>궁금한 대상을 검색하면 관계가 그려져요</h1>
            <p>인물, 장소, 작품의 연결을 위키데이터로 보여드려요. 이런 걸 검색해 보세요.</p>
            <div className="chips">
              {SUGGESTIONS.map((s) => (
                <button key={s} type="button" className="chip" onClick={() => void openByName(s)}>
                  {s}
                </button>
              ))}
            </div>
          </section>
        )}

        {graph && (
          <>
            <Suspense fallback={<p className="center-note">관계맵을 준비하는 중…</p>}>
              <RelationGraph graph={graph} hidden={hidden} dark={dark} onNodeClick={(id) => void select(id)} />
            </Suspense>
            <Legend hidden={hidden} dark={dark} onToggle={toggle} />
            {notice && <p className="notice">{notice}</p>}
          </>
        )}

        {graph && selectedNode && (
          <DetailPanel
            name={selectedNode.name}
            entity={selectedEntity}
            summary={summary}
            canExpand={canExpand(graph, selectedNode.id) && !expanded.has(selectedNode.id)}
            expanding={expanding}
            onExpand={() => void expand(selectedNode.id)}
            onClose={() => setSelectedId(null)}
          />
        )}
      </main>

      <footer className="foot">
        데이터: <a href="https://www.wikidata.org">위키데이터</a>(CC0) · 요약:{' '}
        <a href="https://ko.wikipedia.org">위키백과</a>(CC BY-SA)
      </footer>
    </div>
  )
}
