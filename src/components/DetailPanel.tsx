import type { EntityResponse, Summary } from '../api/client'
import { GROUP_COLORS, GROUP_LABELS, GROUP_ORDER } from '../lib/visible'

type Props = {
  name: string
  entity: EntityResponse | null
  summary: Summary | null | 'loading'
  /** 노드에 쓴 썸네일(패널 위 사진이 없을 때 대신 씀) */
  image: string | null
  canExpand: boolean
  expanding: boolean
  /** 관계 목록에서 누를 수 있는(관계맵에 있는) 대상 */
  pickable: Set<string>
  onExpand: () => void
  onPick: (id: string) => void
  onClose: () => void
}

/** 노드를 누르면 옆(모바일은 아래)에서 미끄러져 열리는 유리 패널 */
export function DetailPanel({ name, entity, summary, image, canExpand, expanding, pickable, onExpand, onPick, onClose }: Props) {
  const wikidataUrl = entity ? `https://www.wikidata.org/wiki/${entity.id}` : null
  const photo = summary && summary !== 'loading' && summary.thumbnail ? summary.thumbnail : image
  const counts = GROUP_ORDER.map((g) => [g, entity?.relations.filter((r) => r.group === g).length ?? 0] as const).filter(([, c]) => c > 0)

  return (
    <aside className="panel" aria-label="상세 정보">
      <button type="button" className="panel-close" aria-label="닫기" onClick={onClose}>
        ×
      </button>
      <div className="panel-photo">
        {photo ? <img src={photo} alt={`${name} 사진`} /> : <span aria-hidden="true">{[...name][0]}</span>}
      </div>
      <h2>{entity?.name ?? name}</h2>
      {entity?.description && <p className="panel-desc">{entity.description}</p>}

      {counts.length > 0 && (
        <ul className="count-chips" aria-label="관계 종류별 개수">
          {counts.map(([g, c]) => (
            <li key={g} style={{ color: GROUP_COLORS[g], borderColor: `${GROUP_COLORS[g]}66` }}>
              {GROUP_LABELS[g]} {c}
            </li>
          ))}
        </ul>
      )}

      {entity && entity.tags.length > 0 && (
        <ul className="tags" aria-label="특징">
          {entity.tags.slice(0, 6).map((t) => (
            <li key={`${t.kind}-${t.name}`}>
              <span className="tag-kind">{t.kind}</span> {t.name}
            </li>
          ))}
        </ul>
      )}

      {summary === 'loading' && <p className="panel-note">요약을 불러오는 중…</p>}
      {summary && summary !== 'loading' && summary.extract && <p className="panel-extract">{summary.extract}</p>}

      {canExpand && (
        <button type="button" className="primary" onClick={onExpand} disabled={expanding}>
          {expanding ? '펼치는 중…' : '여기서 더 펼치기'}
        </button>
      )}

      {entity && entity.relations.length > 0 && (
        <ul className="rel-list" aria-label="관계 목록">
          {entity.relations.map((r) => {
            const label = entity.names[r.targetId]
            const can = pickable.has(r.targetId)
            return (
              <li key={`${r.prop}-${r.targetId}`}>
                <button type="button" disabled={!can} onClick={() => onPick(r.targetId)}>
                  <span className="rel-dot" style={{ background: GROUP_COLORS[r.group] }} />
                  <span className="rel-name">{label}</span>
                  <span className="rel-kind">{r.label}</span>
                </button>
              </li>
            )
          })}
        </ul>
      )}

      <div className="panel-links">
        {summary && summary !== 'loading' && (
          <a href={summary.url} target="_blank" rel="noreferrer">
            위키백과에서 보기
          </a>
        )}
        {wikidataUrl && (
          <a href={wikidataUrl} target="_blank" rel="noreferrer">
            위키데이터
          </a>
        )}
      </div>
      <p className="panel-source">출처: 위키데이터(CC0), 위키백과(CC BY-SA)</p>
    </aside>
  )
}
