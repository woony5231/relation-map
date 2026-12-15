import { useEffect, useMemo, useReducer, useRef, useState } from 'react'
import { fanLayout, floatOffset, motionParams, radialLayout, separate, springStep, type MotionParams } from '../lib/motion'
import { GROUP_COLORS, shortLabel, visibleSubgraph } from '../lib/visible'
import type { Graph, GraphLink, GraphNode, RelationGroup } from '../lib/types'

type Props = {
  graph: Graph
  hidden: Set<RelationGroup>
  images: Record<string, string>
  selectedId: string | null
  reducedMotion: boolean
  onSelect: (id: string) => void
  /** 노드를 더블클릭(휴대폰은 두 번 톡)하면 호출 */
  onExpand: (id: string) => void
  /** 지금 펼치는 중인 노드(한 번 퍼지는 빛 효과) */
  expandingId?: string | null
  /** 값이 바뀌면 모든 노드를 원래 자리로 되돌린다 */
  resetSignal: number
}

/** 노드 하나의 움직임 상태. React state가 아니라 ref에 두고 프레임마다 직접 갱신한다 */
type Sim = {
  node: GraphNode
  parentId: string | null
  /** 부모 기준 목표 위치(끌어서 바뀜)와 원래 위치 */
  ox: number
  oy: number
  hx: number
  hy: number
  /** 현재 위치(둥실거림 제외)와 그려진 위치 */
  x: number
  y: number
  cx: number
  cy: number
  op: number
  born: number
  p: MotionParams
  leaving: boolean
}

type View = { x: number; y: number; z: number }

const ROOT_R = 30
const R_BY_DEPTH = [ROOT_R, 17, 14, 12]
const radiusOf = (n: GraphNode) => R_BY_DEPTH[Math.min(n.depth, 3)] ?? 12
const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now())
const raf = (cb: FrameRequestCallback) =>
  typeof requestAnimationFrame !== 'undefined' ? requestAnimationFrame(cb) : (setTimeout(() => cb(now()), 16) as unknown as number)
const caf = (id: number) => (typeof cancelAnimationFrame !== 'undefined' ? cancelAnimationFrame(id) : clearTimeout(id))
const linkKey = (l: GraphLink) => `${l.source}|${l.target}|${l.label}`
const safe = (id: string) => id.replace(/[^A-Za-z0-9_-]/g, '_')

export function RelationCanvas({ graph, hidden, images, selectedId, reducedMotion, onSelect, onExpand, expandingId = null, resetSignal }: Props) {
  const visible = useMemo(() => visibleSubgraph(graph, hidden), [graph, hidden])
  const sims = useRef(new Map<string, Sim>())
  const rootIdRef = useRef<string | null>(null)
  const nodeEls = useRef(new Map<string, SVGGElement>())
  const linkEls = useRef(new Map<string, { path: SVGPathElement | null; label: SVGTextElement | null }>())
  const sceneRef = useRef<SVGGElement>(null)
  const svgRef = useRef<SVGSVGElement>(null)
  const view = useRef<View>({ x: 0, y: 0, z: 1 })
  const drag = useRef<{ id: string; gx: number; gy: number; sx: number; sy: number; moved: boolean } | null>(null)
  const pan = useRef<{ sx: number; sy: number; vx: number; vy: number } | null>(null)
  const justDragged = useRef(false)
  /** 더블클릭 판단: 같은 노드를 350ms 안에 두 번 누르면 펼치기 */
  const lastTap = useRef<{ id: string; at: number } | null>(null)
  /** 사용자가 직접 이동·확대했으면 자동 맞춤을 멈춘다 */
  const userMoved = useRef(false)
  const t0 = useRef(now())
  const [hoverId, setHoverId] = useState<string | null>(null)
  const [failed, setFailed] = useState<Set<string>>(new Set())
  const [size, setSize] = useState({ w: 800, h: 520 })
  const sizeRef = useRef(size)
  sizeRef.current = size
  const [, bump] = useReducer((n: number) => n + 1, 0)

  // ── 그래프가 바뀌면 시뮬레이션을 맞춘다 (새 노드 추가, 사라진 노드는 서서히 퇴장) ──
  const root = visible.nodes.find((n) => n.depth === 0) ?? visible.nodes[0]
  if (root && rootIdRef.current !== root.id) {
    sims.current.clear()
    rootIdRef.current = root.id
    t0.current = now()
    userMoved.current = false
  }
  const visibleIds = new Set(visible.nodes.map((n) => n.id))
  for (const s of sims.current.values()) {
    if (!visibleIds.has(s.node.id) && !s.leaving) s.leaving = true
    if (visibleIds.has(s.node.id) && s.leaving) s.leaving = false
  }
  const fresh = visible.nodes.filter((n) => !sims.current.has(n.id))
  if (fresh.length) {
    const t = now()
    const parentOf = (id: string): string | null => {
      const cands = visible.links
        .filter((l) => l.target === id && sims.current.has(l.source))
        .map((l) => sims.current.get(l.source)!)
        .sort((a, b) => a.node.depth - b.node.depth)
      return cands[0]?.node.id ?? null
    }
    // 부모를 먼저 만들 수 있게 depth 순으로
    const ordered = [...fresh].sort((a, b) => a.depth - b.depth)
    const groups = new Map<string | null, GraphNode[]>()
    for (const n of ordered) {
      if (n.id === root?.id) {
        sims.current.set(n.id, {
          node: n, parentId: null, ox: 0, oy: 0, hx: 0, hy: 0, x: 0, y: 0, cx: 0, cy: 0,
          op: 1, born: t, p: motionParams(n.id), leaving: false,
        })
        continue
      }
      const pid = parentOf(n.id) ?? root?.id ?? null
      if (!groups.has(pid)) groups.set(pid, [])
      groups.get(pid)!.push(n)
    }
    const rootSim = root ? sims.current.get(root.id) : undefined
    for (const [pid, kids] of groups) {
      const parent = pid ? sims.current.get(pid) : undefined
      const px = parent?.x ?? 0
      const py = parent?.y ?? 0
      const isRootParent = !parent || pid === root?.id
      const pos = isRootParent
        ? radialLayout(kids.map((k) => k.id), { x: 0, y: 0 }, pid ?? 'root')
        : fanLayout(kids.map((k) => k.id), { x: px, y: py }, { x: rootSim?.x ?? 0, y: rootSim?.y ?? 0 }, pid!)
      for (const k of kids) {
        const p = motionParams(k.id)
        const ox = isRootParent ? pos[k.id].x : pos[k.id].x - px
        const oy = isRootParent ? pos[k.id].y : pos[k.id].y - py
        const tx = px + ox
        const ty = py + oy
        sims.current.set(k.id, {
          node: k, parentId: pid, ox, oy, hx: ox, hy: oy,
          x: reducedMotion ? tx : px, y: reducedMotion ? ty : py, cx: reducedMotion ? tx : px, cy: reducedMotion ? ty : py,
          op: reducedMotion ? 1 : 0,
          born: t + (reducedMotion ? 0 : isRootParent ? p.delay : p.delay * 0.4),
          p, leaving: false,
        })
      }
    }
  }
  const simList = [...sims.current.values()]

  // ── 강조: 마우스를 올린 노드와 이웃만 남기고 흐리게 ──
  const focusId = hoverId
  const neighbors = useMemo(() => {
    if (!focusId) return null
    const s = new Set([focusId])
    for (const l of visible.links) {
      if (l.source === focusId) s.add(l.target)
      if (l.target === focusId) s.add(l.source)
    }
    return s
  }, [focusId, visible.links])

  // ── 되돌리기 ──
  const firstReset = useRef(true)
  useEffect(() => {
    if (firstReset.current) {
      firstReset.current = false
      return
    }
    for (const s of sims.current.values()) {
      s.ox = s.hx
      s.oy = s.hy
    }
    view.current = { x: 0, y: 0, z: view.current.z }
    userMoved.current = false
  }, [resetSignal])

  // ── 화면 크기 ──
  useEffect(() => {
    const el = svgRef.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(([e]) => setSize({ w: Math.max(e.contentRect.width, 200), h: Math.max(e.contentRect.height, 200) }))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  // ── 프레임 루프 ──
  useEffect(() => {
    let id = 0
    const frame = () => {
      const t = now()
      const secs = (t - t0.current) / 1000
      let removed = false
      // 겹치는 노드는 목표 자리(offset)를 서로 조금씩 밀어낸다. 움직임은 각자 스프링으로 부드럽게 따라간다
      if (!reducedMotion || t - t0.current < 3000) {
        const pts = [...sims.current.values()]
          .filter((s) => !s.leaving)
          .map((s) => {
            const parent = s.parentId ? sims.current.get(s.parentId) : undefined
            return {
              id: s.node.id,
              x: parent ? parent.x + s.ox : s.ox,
              y: parent ? parent.y + s.oy : s.oy,
              r: (s.parentId ? radiusOf(s.node) : ROOT_R) + 10,
              fixed: !s.parentId || drag.current?.id === s.node.id,
            }
          })
        const push = separate(pts, 26, reducedMotion ? 0.5 : 0.08)
        for (const [id, v] of Object.entries(push)) {
          const s = sims.current.get(id)
          if (!s || (v.x === 0 && v.y === 0)) continue
          s.ox += v.x
          s.oy += v.y
        }
      }
      for (const s of sims.current.values()) {
        const dragging = drag.current?.id === s.node.id
        if (!dragging && t >= s.born) {
          const parent = s.parentId ? sims.current.get(s.parentId) : undefined
          const target = parent ? { x: parent.x + s.ox, y: parent.y + s.oy } : { x: s.ox, y: s.oy }
          const k = reducedMotion ? 1 : parent ? s.p.k : 0.12
          const next = springStep({ x: s.x, y: s.y }, target, k)
          s.x = next.x
          s.y = next.y
          if (s.leaving) s.op = Math.max(s.op - 0.06, 0)
          else s.op = reducedMotion ? 1 : Math.min(s.op + 0.025, 1)
        }
        const strength = reducedMotion || dragging || !s.parentId ? 0 : Math.min(Math.max((t - s.born) / 1500, 0), 1)
        const f = floatOffset(secs, s.p, strength)
        s.cx = s.x + f.x
        s.cy = s.y + f.y
        const el = nodeEls.current.get(s.node.id)
        if (el) {
          el.setAttribute('transform', `translate(${s.cx.toFixed(2)},${s.cy.toFixed(2)})`)
          el.style.opacity = String(s.op)
        }
        if (s.leaving && s.op <= 0) {
          sims.current.delete(s.node.id)
          removed = true
        }
      }
      for (const l of visible.links) {
        const a = sims.current.get(l.source)
        const b = sims.current.get(l.target)
        const els = linkEls.current.get(linkKey(l))
        if (!a || !b || !els?.path) continue
        const mx = (a.cx + b.cx) / 2
        const my = (a.cy + b.cy) / 2
        const dx = b.cx - a.cx
        const dy = b.cy - a.cy
        const qx = mx - dy * 0.12
        const qy = my + dx * 0.12
        els.path.setAttribute('d', `M${a.cx.toFixed(1)},${a.cy.toFixed(1)} Q${qx.toFixed(1)},${qy.toFixed(1)} ${b.cx.toFixed(1)},${b.cy.toFixed(1)}`)
        els.path.style.opacity = String(Math.min(a.op, b.op) * 0.55)
        if (els.label) {
          els.label.setAttribute('x', ((mx + qx) / 2).toFixed(1))
          els.label.setAttribute('y', ((my + qy) / 2).toFixed(1))
        }
      }
      const v = view.current
      if (!userMoved.current && !drag.current) {
        // 모든 노드의 목표 자리가 화면에 들어오도록 천천히 확대·축소한다
        let mx = 1
        let my = 1
        for (const s of sims.current.values()) {
          if (s.leaving) continue
          const parent = s.parentId ? sims.current.get(s.parentId) : undefined
          const tx = parent ? parent.x + s.ox : s.ox
          const ty = parent ? parent.y + s.oy : s.oy
          mx = Math.max(mx, Math.abs(tx) + 70)
          my = Math.max(my, Math.abs(ty) + 60)
        }
        // 위(탐험 경로)·아래(범례 버튼줄)에 가리지 않게 여백을 뺀 높이로 맞춘다
        const usableH = sizeRef.current.h > 400 ? sizeRef.current.h - 150 : sizeRef.current.h
        const fit = Math.min(1.15, (sizeRef.current.w / 2) / mx, (usableH / 2) / my)
        const goal = Math.max(0.45, fit)
        v.z += (goal - v.z) * (reducedMotion ? 1 : 0.06)
        v.x += (0 - v.x) * (reducedMotion ? 1 : 0.06)
        v.y += (0 - v.y) * (reducedMotion ? 1 : 0.06)
      }
      sceneRef.current?.setAttribute('transform', `translate(${v.x.toFixed(1)},${v.y.toFixed(1)}) scale(${v.z.toFixed(3)})`)
      if (removed) bump()
      id = raf(frame)
    }
    id = raf(frame)
    return () => caf(id)
  }, [visible.links, reducedMotion])

  // ── 좌표 변환 ──
  const toScene = (clientX: number, clientY: number) => {
    const svg = svgRef.current
    const ctm = svg?.getScreenCTM?.()
    let x = clientX
    let y = clientY
    if (svg && ctm && svg.createSVGPoint) {
      const p = svg.createSVGPoint()
      p.x = clientX
      p.y = clientY
      const q = p.matrixTransform(ctm.inverse())
      x = q.x
      y = q.y
    }
    const v = view.current
    return { x: (x - v.x) / v.z, y: (y - v.y) / v.z, rawX: x, rawY: y }
  }

  const startDrag = (e: React.PointerEvent, s: Sim) => {
    if (e.button !== 0) return
    e.stopPropagation()
    ;(e.currentTarget as Element).setPointerCapture?.(e.pointerId)
    const p = toScene(e.clientX, e.clientY)
    drag.current = { id: s.node.id, gx: p.x - s.x, gy: p.y - s.y, sx: e.clientX, sy: e.clientY, moved: false }
    setHoverId(null)
  }
  const moveDrag = (e: React.PointerEvent) => {
    const d = drag.current
    if (!d) return
    if (Math.hypot(e.clientX - d.sx, e.clientY - d.sy) > 4) d.moved = true
    const s = sims.current.get(d.id)
    if (!s) return
    const p = toScene(e.clientX, e.clientY)
    s.x = p.x - d.gx
    s.y = p.y - d.gy
  }
  const endDrag = () => {
    const d = drag.current
    if (!d) return
    const s = sims.current.get(d.id)
    if (s) {
      const parent = s.parentId ? sims.current.get(s.parentId) : undefined
      s.ox = parent ? s.x - parent.x : s.x
      s.oy = parent ? s.y - parent.y : s.y
    }
    justDragged.current = d.moved
    drag.current = null
  }

  // 두 손가락 확대용: 배경을 누르고 있는 손가락들
  const fingers = useRef(new Map<number, { x: number; y: number }>())
  const pinch = useRef<{ d: number; z: number } | null>(null)

  const onBgDown = (e: React.PointerEvent) => {
    if (e.button !== 0) return
    ;(e.currentTarget as Element).setPointerCapture?.(e.pointerId)
    const p = toScene(e.clientX, e.clientY)
    fingers.current.set(e.pointerId, { x: p.rawX, y: p.rawY })
    userMoved.current = true
    if (fingers.current.size === 2) {
      const [a, b] = [...fingers.current.values()]
      pinch.current = { d: Math.hypot(a.x - b.x, a.y - b.y), z: view.current.z }
      pan.current = null
    } else {
      pan.current = { sx: p.rawX, sy: p.rawY, vx: view.current.x, vy: view.current.y }
    }
  }
  const onBgMove = (e: React.PointerEvent) => {
    const p = toScene(e.clientX, e.clientY)
    if (fingers.current.has(e.pointerId)) fingers.current.set(e.pointerId, { x: p.rawX, y: p.rawY })
    if (pinch.current && fingers.current.size === 2) {
      const [a, b] = [...fingers.current.values()]
      const d = Math.hypot(a.x - b.x, a.y - b.y)
      view.current.z = Math.min(Math.max((pinch.current.z * d) / Math.max(pinch.current.d, 1), 0.4), 2.5)
      return
    }
    const pn = pan.current
    if (!pn) return
    view.current.x = pn.vx + (p.rawX - pn.sx)
    view.current.y = pn.vy + (p.rawY - pn.sy)
  }
  const onBgUp = (e: React.PointerEvent) => {
    fingers.current.delete(e.pointerId)
    if (fingers.current.size < 2) pinch.current = null
    pan.current = null
  }
  const onWheel = (e: React.WheelEvent) => {
    userMoved.current = true
    const v = view.current
    const p = toScene(e.clientX, e.clientY)
    const z = Math.min(Math.max(v.z * Math.exp(-e.deltaY * 0.0015), 0.4), 2.5)
    v.x = p.rawX - p.x * z
    v.y = p.rawY - p.y * z
    v.z = z
  }

  const names = visible.nodes.map((n) => n.name).join(', ')

  return (
    <svg
      ref={svgRef}
      className="relation-canvas"
      viewBox={`${-size.w / 2} ${-size.h / 2} ${size.w} ${size.h}`}
      role="img"
      aria-label={`관계맵: ${names}`}
      onWheel={onWheel}
    >
      <defs>
        <radialGradient id="rc-center">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="1" stopColor="#c7d2fe" />
        </radialGradient>
        <filter id="rc-glow" x="-60%" y="-60%" width="220%" height="220%">
          <feGaussianBlur stdDeviation="3" result="b" />
          <feMerge>
            <feMergeNode in="b" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>
      <rect
        className="rc-bg"
        x={-size.w / 2}
        y={-size.h / 2}
        width={size.w}
        height={size.h}
        fill="transparent"
        onPointerDown={onBgDown}
        onPointerMove={onBgMove}
        onPointerUp={onBgUp}
        onPointerCancel={onBgUp}
      />
      <g ref={sceneRef}>
        <g className="rc-links" fill="none">
          {visible.links.map((l) => {
            const key = linkKey(l)
            const on = !neighbors || (neighbors.has(l.source) && neighbors.has(l.target) && (l.source === focusId || l.target === focusId))
            return (
              <g key={key}>
                <path
                  data-link={key}
                  ref={(el) => {
                    const cur = linkEls.current.get(key) ?? { path: null, label: null }
                    cur.path = el
                    linkEls.current.set(key, cur)
                  }}
                  className={neighbors && !on ? 'rc-link dim' : neighbors ? 'rc-link on' : 'rc-link'}
                  stroke={GROUP_COLORS[l.group]}
                />
                <text
                  ref={(el) => {
                    const cur = linkEls.current.get(key) ?? { path: null, label: null }
                    cur.label = el
                    linkEls.current.set(key, cur)
                  }}
                  className={neighbors && on ? 'rc-edge-label show' : 'rc-edge-label'}
                  textAnchor="middle"
                >
                  {l.label}
                </text>
              </g>
            )
          })}
        </g>
        <g className="rc-nodes">
          {simList.map((s) => {
            const n = s.node
            const isRoot = !s.parentId
            const r = isRoot ? ROOT_R : radiusOf(n)
            const color = isRoot ? '#e8ecff' : GROUP_COLORS[n.group === 'center' ? 'people' : n.group]
            const img = images[n.id] && !failed.has(n.id) ? images[n.id] : null
            const dim = !!neighbors && !neighbors.has(n.id)
            const cls = ['rc-node', isRoot ? 'root' : '', dim ? 'dim' : '', selectedId === n.id ? 'selected' : '', expandingId === n.id ? 'expanding' : '']
              .filter(Boolean)
              .join(' ')
            return (
              <g
                key={n.id}
                data-id={n.id}
                className={cls}
                transform={`translate(${s.cx},${s.cy})`}
                style={{ opacity: s.op }}
                ref={(el) => {
                  if (el) nodeEls.current.set(n.id, el)
                  else nodeEls.current.delete(n.id)
                }}
                tabIndex={0}
                role="button"
                aria-label={n.name}
                onPointerDown={(e) => startDrag(e, s)}
                onPointerMove={moveDrag}
                onPointerUp={endDrag}
                onPointerCancel={endDrag}
                onMouseEnter={() => {
                  if (!drag.current) setHoverId(n.id)
                }}
                onMouseLeave={() => {
                  if (!drag.current) setHoverId(null)
                }}
                onClick={() => {
                  if (justDragged.current) {
                    justDragged.current = false
                    return
                  }
                  const t = now()
                  const last = lastTap.current
                  if (last && last.id === n.id && t - last.at < 350) {
                    lastTap.current = null
                    onExpand(n.id)
                    return
                  }
                  lastTap.current = { id: n.id, at: t }
                  onSelect(n.id)
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault()
                    onSelect(n.id)
                  }
                }}
              >
                <circle className="halo" r={r + 7} fill={color} />
                {expandingId === n.id && <circle className="burst" r={r + 4} fill="none" stroke={color} strokeWidth={2} />}
                <circle
                  className="face"
                  r={r}
                  fill={isRoot && !img ? 'url(#rc-center)' : img ? '#0d1230' : color}
                  stroke={color}
                  strokeWidth={img || isRoot ? 3 : 0}
                  filter="url(#rc-glow)"
                />
                {img ? (
                  <>
                    <clipPath id={`rc-clip-${safe(n.id)}`}>
                      <circle r={r - 1.5} />
                    </clipPath>
                    <image
                      href={img}
                      x={-r}
                      y={-r}
                      width={r * 2}
                      height={r * 2}
                      preserveAspectRatio="xMidYMid slice"
                      clipPath={`url(#rc-clip-${safe(n.id)})`}
                      onError={() => setFailed((f) => new Set(f).add(n.id))}
                    />
                  </>
                ) : (
                  <text className="initial" textAnchor="middle" dy="0.35em" fontSize={isRoot ? 15 : r * 0.9} fill={isRoot ? '#0b1020' : '#0b1020'}>
                    {[...n.name][0]}
                  </text>
                )}
                <text className={isRoot ? 'label root-label' : 'label'} textAnchor="middle" y={r + 15}>
                  {isRoot ? n.name : shortLabel(n.name)}
                </text>
              </g>
            )
          })}
        </g>
      </g>
    </svg>
  )
}
