import { useEffect, useRef } from 'react'
import * as echarts from 'echarts/core'
import { GraphChart } from 'echarts/charts'
import { CanvasRenderer } from 'echarts/renderers'
import { toChartOption } from '../lib/chartOption'
import type { Graph, RelationGroup } from '../lib/types'

echarts.use([GraphChart, CanvasRenderer])

type Props = {
  graph: Graph
  hidden: Set<RelationGroup>
  dark: boolean
  onNodeClick: (id: string) => void
}

export function RelationGraph({ graph, hidden, dark, onNodeClick }: Props) {
  const boxRef = useRef<HTMLDivElement>(null)
  const chartRef = useRef<echarts.ECharts | null>(null)
  const clickRef = useRef(onNodeClick)
  clickRef.current = onNodeClick

  useEffect(() => {
    if (!boxRef.current) return
    const chart = echarts.init(boxRef.current)
    chartRef.current = chart
    chart.on('click', (p) => {
      const data = p.data as { id?: string } | undefined
      if (p.dataType === 'node' && data?.id) clickRef.current(data.id)
    })
    const resize = new ResizeObserver(() => chart.resize())
    resize.observe(boxRef.current)
    return () => {
      resize.disconnect()
      chart.dispose()
      chartRef.current = null
    }
  }, [])

  useEffect(() => {
    chartRef.current?.setOption(toChartOption(graph, hidden, dark) as echarts.EChartsCoreOption, { notMerge: true })
  }, [graph, hidden, dark])

  const names = graph.nodes.map((n) => n.name).join(', ')
  return <div ref={boxRef} className="graph" role="img" aria-label={`관계맵: ${names}`} />
}
