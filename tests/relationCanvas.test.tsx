// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render } from '@testing-library/react'
import { RelationCanvas } from '../src/components/RelationCanvas'
import type { Graph } from '../src/lib/types'

const graph: Graph = {
  nodes: [
    { id: 'Q1', name: '이순신', group: 'center', depth: 0 },
    { id: 'Q2', name: '명량 해전', group: 'work', depth: 1 },
    { id: 'Q3', name: '아산', group: 'place', depth: 1 },
    { id: 'Q4', name: "Société d'exploitation de la tour Eiffel", group: 'maker', depth: 1 },
  ],
  links: [
    { source: 'Q1', target: 'Q2', label: '참전', group: 'work' },
    { source: 'Q1', target: 'Q3', label: '출생지', group: 'place' },
    { source: 'Q1', target: 'Q4', label: '운영자', group: 'maker' },
  ],
}

const props = {
  graph,
  hidden: new Set<never>(),
  images: { Q2: 'https://upload.wikimedia.org/x.jpg' } as Record<string, string>,
  selectedId: null,
  reducedMotion: false,
  onSelect: () => {},
  onExpand: () => {},
  resetSignal: 0,
}

const node = (c: HTMLElement, id: string) => c.querySelector(`g[data-id="${id}"]`) as SVGGElement
afterEach(cleanup)

describe('RelationCanvas', () => {
  it('draws one group per visible node and one path per link', () => {
    const { container } = render(<RelationCanvas {...props} />)
    expect(container.querySelectorAll('g[data-id]')).toHaveLength(4)
    expect(container.querySelectorAll('path[data-link]')).toHaveLength(3)
  })

  it('keeps the same nodes when the same graph is passed again', () => {
    const { container, rerender } = render(<RelationCanvas {...props} />)
    rerender(<RelationCanvas {...props} graph={{ ...graph }} />)
    expect(container.querySelectorAll('g[data-id]')).toHaveLength(4)
  })

  it('selects a node on click', () => {
    const onSelect = vi.fn()
    const { container } = render(<RelationCanvas {...props} onSelect={onSelect} />)
    fireEvent.click(node(container, 'Q3'))
    expect(onSelect).toHaveBeenCalledWith('Q3')
  })

  it('ignores hover while dragging another node', () => {
    const { container } = render(<RelationCanvas {...props} />)
    fireEvent.pointerDown(node(container, 'Q2'), { pointerId: 1, clientX: 0, clientY: 0, button: 0 })
    fireEvent.pointerMove(node(container, 'Q2'), { pointerId: 1, clientX: 30, clientY: 30 })
    fireEvent.mouseEnter(node(container, 'Q3'))
    expect(container.querySelectorAll('.dim')).toHaveLength(0)
  })

  it('dims unrelated nodes on hover when not dragging', () => {
    const { container } = render(<RelationCanvas {...props} />)
    fireEvent.mouseEnter(node(container, 'Q3'))
    expect(node(container, 'Q2').classList.contains('dim')).toBe(true)
    expect(node(container, 'Q1').classList.contains('dim')).toBe(false)
  })

  it('applies hidden groups', () => {
    const { container } = render(<RelationCanvas {...props} hidden={new Set(['place'])} />)
    expect(node(container, 'Q3')).toBeNull()
  })

  it('starts at the target position with reduced motion', () => {
    const { container } = render(<RelationCanvas {...props} reducedMotion />)
    const t = node(container, 'Q3').getAttribute('transform')!
    expect(t).toMatch(/translate/)
    expect(t).not.toBe('translate(0,0)')
    expect(node(container, 'Q3').style.opacity).toBe('1')
  })

  it('shows a photo when there is one and the first letter otherwise', () => {
    const { container } = render(<RelationCanvas {...props} />)
    expect(node(container, 'Q2').querySelector('image')).not.toBeNull()
    expect(node(container, 'Q3').querySelector('image')).toBeNull()
    expect(node(container, 'Q3').querySelector('.initial')!.textContent).toBe('아')
  })

  it('falls back to the first letter when the photo fails to load', () => {
    const { container } = render(<RelationCanvas {...props} />)
    fireEvent.error(node(container, 'Q2').querySelector('image')!)
    expect(node(container, 'Q2').querySelector('image')).toBeNull()
    expect(node(container, 'Q2').querySelector('.initial')!.textContent).toBe('명')
  })

  it('cuts long names under the node', () => {
    const { container } = render(<RelationCanvas {...props} />)
    expect(node(container, 'Q4').querySelector('.label')!.textContent).toBe("Société d'…")
  })

  it('double click on a node asks to expand it', () => {
    const onExpand = vi.fn()
    const { container } = render(<RelationCanvas {...props} onExpand={onExpand} />)
    fireEvent.click(node(container, 'Q2'))
    fireEvent.click(node(container, 'Q2'))
    expect(onExpand).toHaveBeenCalledTimes(1)
    expect(onExpand).toHaveBeenCalledWith('Q2')
  })

  it('two clicks on different nodes do not expand', () => {
    const onExpand = vi.fn()
    const { container } = render(<RelationCanvas {...props} onExpand={onExpand} />)
    fireEvent.click(node(container, 'Q2'))
    fireEvent.click(node(container, 'Q3'))
    expect(onExpand).not.toHaveBeenCalled()
  })
})
