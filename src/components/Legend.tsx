import { GROUP_COLORS, GROUP_LABELS, GROUP_ORDER } from '../lib/visible'
import type { RelationGroup } from '../lib/types'

type Props = {
  hidden: Set<RelationGroup>
  onToggle: (group: RelationGroup) => void
}

/** 범례 겸 필터: 누르면 그 종류의 관계를 숨기거나 다시 보여준다 */
export function Legend({ hidden, onToggle }: Props) {
  return (
    <div className="legend" role="group" aria-label="관계 종류 필터">
      {GROUP_ORDER.map((g) => {
        const on = !hidden.has(g)
        return (
          <button key={g} type="button" className="legend-item" aria-pressed={on} onClick={() => onToggle(g)}>
            <span className="dot" style={{ background: on ? GROUP_COLORS[g] : 'transparent', borderColor: GROUP_COLORS[g] }} />
            {GROUP_LABELS[g]}
          </button>
        )
      })}
    </div>
  )
}
