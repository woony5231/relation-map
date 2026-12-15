import { useCallback, useEffect, useRef, useState } from 'react'
import './App.css'
import { ApiError, getEntity, getSummary, searchEntities, type EntityResponse, type Summary } from './api/client'
import { Breadcrumb } from './components/Breadcrumb'
import { DetailPanel } from './components/DetailPanel'
import { Hero } from './components/Hero'
import { Legend } from './components/Legend'
import { RelationCanvas } from './components/RelationCanvas'
import { SearchBar } from './components/SearchBar'
import { StarField } from './components/StarField'
import { isSmallScreen, useReducedMotion } from './hooks/useReducedMotion'
import { buildGraph, canExpand, mergeGraph } from './lib/graph'
import type { Graph, RelationGroup } from './lib/types'

type Status = { kind: 'idle' } | { kind: 'loading' } | { kind: 'ok' } | { kind: 'error'; message: string; retry: boolean }

const NOT_FOUND = '찾는 대상이 없어요. 다른 이름으로 검색해 보세요'
const errorOf = (e: unknown): Status =>
  e instanceof ApiError && e.status === 404
    ? { kind: 'error', message: '해당 대상을 찾지 못했어요', retry: false }
    : { kind: 'error', message: '정보를 불러오지 못했어요', retry: true }

export default function App() {
  const reducedMotion = useReducedMotion()
  const [graph, setGraph] = useState<Graph | null>(null)
  const [images, setImages] = useState<Record<string, string>>({})
  const [hidden, setHidden] = useState<Set<RelationGroup>>(new Set())
  const [status, setStatus] = useState<Status>({ kind: 'idle' })
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [selectedEntity, setSelectedEntity] = useState<EntityResponse | null>(null)
  const [summary, setSummary] = useState<Summary | null | 'loading'>(null)
  const [expanded, setExpanded] = useState<Set<string>>(new Set())
  const [expanding, setExpanding] = useState(false)
  const [expandingId, setExpandingId] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [path, setPath] = useState<string[]>([])
  const [resetSignal, setResetSignal] = useState(0)

  const cache = useRef(new Map<string, EntityResponse>())
  const lastAction = useRef<(() => void) | null>(null)
  const selectSeq = useRef(0)

  const loadEntity = useCallback(async (id: string) => {
    const hit = cache.current.get(id)
    if (hit) return hit
    const ent = await getEntity(id)
    cache.current.set(id, ent)
    setImages((m) => ({ ...m, ...(ent.images ?? {}) }))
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
        setPath([ent.id])
        setStatus({ kind: 'ok' })
        if (g.links.length === 0) setNotice('연결된 정보가 아직 없어요')
        window.history.replaceState(null, '', `?q=${ent.id}`)
        // 모바일은 화면이 작아서 관계맵을 먼저 보여주고, 노드를 누르면 패널을 연다
        if (isSmallScreen()) setSelectedId(null)
        else void select(ent.id)
      } catch (e) {
        setStatus(errorOf(e))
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
        else setStatus({ kind: 'error', message: NOT_FOUND, retry: false })
      } catch (e) {
        setStatus(errorOf(e))
      }
    },
    [open],
  )

  const expand = useCallback(
    async (id: string) => {
      if (!graph || expanded.has(id)) return
      const node = graph.nodes.find((n) => n.id === id)
      if (!node) return
      lastAction.current = () => void expand(id)
      setExpanding(true)
      setExpandingId(id)
      try {
        const ent = await loadEntity(id)
        const added = buildGraph({ id, name: node.name }, ent.relations, ent.names, node.depth)
        setGraph((g) => (g ? mergeGraph(g, added) : g))
        setExpanded((s) => new Set(s).add(id))
        setPath((p) => (p.includes(id) ? p : [...p, id]))
        setNotice(added.links.length === 0 ? `${node.name}에는 더 연결된 정보가 없어요` : null)
        setStatus({ kind: 'ok' })
      } catch (e) {
        setStatus(errorOf(e))
      } finally {
        setExpanding(false)
        setTimeout(() => setExpandingId((cur) => (cur === id ? null : cur)), 1200)
      }
    },
    [graph, expanded, loadEntity],
  )

  /** 노드 더블클릭: 선택하고, 펼칠 수 있으면 펼친다 */
  const expandFromMap = useCallback(
    (id: string) => {
      if (!graph) return
      void select(id)
      const node = graph.nodes.find((n) => n.id === id)
      if (!node) return
      if (expanded.has(id)) setNotice(`${node.name}은(는) 이미 펼쳤어요`)
      else if (!canExpand(graph, id)) setNotice('더 펼칠 수 없어요 (최대 3단계)')
      else void expand(id)
    },
    [graph, expanded, expand, select],
  )

  /** 초기화: 펼친 것·숨긴 종류·화면 이동을 모두 지우고 처음 검색한 상태로 */
  const resetAll = useCallback(() => {
    const rootId = path[0]
    const ent = rootId ? cache.current.get(rootId) : undefined
    if (!ent) return
    setGraph(buildGraph({ id: ent.id, name: ent.name }, ent.relations, ent.names, 0))
    setExpanded(new Set([ent.id]))
    setHidden(new Set())
    setPath([ent.id])
    setNotice(null)
    setExpandingId(null)
    setResetSignal((n) => n + 1)
    if (isSmallScreen()) setSelectedId(null)
    else void select(ent.id)
  }, [path, select])
  const canReset = expanded.size > 1 || hidden.size > 0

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
  const nameOf = (id: string) => graph?.nodes.find((n) => n.id === id)?.name ?? ''
  const pickable = new Set(graph?.nodes.map((n) => n.id) ?? [])

  return (
    <div className={graph ? 'app has-graph' : 'app'}>
      <StarField reducedMotion={reducedMotion} />
      <header className="top">
        <a className="brand" href="/">
          관계맵
        </a>
        {graph && <SearchBar onSelect={(id) => void open(id)} />}
      </header>

      <main className={graph && selectedNode ? 'stage with-panel' : 'stage'}>
        {status.kind === 'error' && (
          <div className="banner" role="alert">
            <span>{status.message}</span>
            {status.retry && (
              <button type="button" onClick={() => lastAction.current?.()}>
                다시 시도
              </button>
            )}
          </div>
        )}
        {status.kind === 'loading' && <div className="loading" aria-live="polite">관계를 찾는 중…</div>}

        {!graph && <Hero onSelect={(id) => void open(id)} onOpenQuery={(q) => void openByName(q)} />}

        {graph && (
          <>
            <Breadcrumb path={path.map((id) => ({ id, name: nameOf(id) }))} currentId={selectedId} onPick={(id) => void select(id)} />
            <RelationCanvas
              graph={graph}
              hidden={hidden}
              images={images}
              selectedId={selectedId}
              reducedMotion={reducedMotion}
              onSelect={(id) => void select(id)}
              onExpand={expandFromMap}
              expandingId={expandingId}
              resetSignal={resetSignal}
            />
            <div className="graph-tools">
              <Legend hidden={hidden} onToggle={toggle} />
              <button type="button" className="tool" onClick={() => setResetSignal((n) => n + 1)}>
                제자리로 정렬
              </button>
              <button type="button" className="tool" onClick={resetAll} disabled={!canReset} title="펼친 것을 모두 접고 처음 검색한 상태로 돌아가요">
                처음으로
              </button>
            </div>
            {notice && <p className="notice">{notice}</p>}
            <p className="hint">노드를 더블클릭하면 펼쳐져요 · 끌어서 옮기기 · 빈 곳을 끌면 이동 · 휠로 확대</p>
          </>
        )}

        {graph && selectedNode && (
          <DetailPanel
            key={selectedNode.id}
            name={selectedNode.name}
            entity={selectedEntity}
            summary={summary}
            image={images[selectedNode.id] ?? null}
            canExpand={canExpand(graph, selectedNode.id) && !expanded.has(selectedNode.id)}
            expanding={expanding}
            pickable={pickable}
            onExpand={() => void expand(selectedNode.id)}
            onPick={(id) => void select(id)}
            onClose={() => setSelectedId(null)}
          />
        )}
      </main>

      <footer className="foot">
        데이터: <a href="https://www.wikidata.org">위키데이터</a>(CC0) · 요약: <a href="https://ko.wikipedia.org">위키백과</a>(CC BY-SA) · 사진:{' '}
        <a href="https://commons.wikimedia.org">위키미디어 공용</a>(파일별 라이선스)
      </footer>
    </div>
  )
}
