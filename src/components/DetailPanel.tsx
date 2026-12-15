import type { EntityResponse, Summary } from '../api/client'

/** 태그가 너무 많으면 패널이 길어져서 앞의 몇 개만 보여준다 */
const MAX_TAGS = 6

type Props = {
  name: string
  entity: EntityResponse | null
  summary: Summary | null | 'loading'
  canExpand: boolean
  expanding: boolean
  onExpand: () => void
  onClose: () => void
}

/** 노드를 누르면 열리는 상세 패널 (PC: 오른쪽, 모바일: 아래 시트) */
export function DetailPanel({ name, entity, summary, canExpand, expanding, onExpand, onClose }: Props) {
  const wikidataUrl = entity ? `https://www.wikidata.org/wiki/${entity.id}` : null
  return (
    <aside className="panel" aria-label="상세 정보">
      <button type="button" className="panel-close" aria-label="닫기" onClick={onClose}>
        ×
      </button>
      {summary && summary !== 'loading' && summary.thumbnail && (
        <img className="panel-img" src={summary.thumbnail} alt={`${name} 사진`} />
      )}
      <h2>{entity?.name ?? name}</h2>
      {entity?.description && <p className="panel-desc">{entity.description}</p>}

      {entity && entity.tags.length > 0 && (
        <ul className="tags" aria-label="특징">
          {entity.tags.slice(0, MAX_TAGS).map((t) => (
            <li key={`${t.kind}-${t.name}`}>
              <span className="tag-kind">{t.kind}</span> {t.name}
            </li>
          ))}
        </ul>
      )}

      {summary === 'loading' && <p className="panel-note">요약을 불러오는 중…</p>}
      {summary && summary !== 'loading' && summary.extract && <p className="panel-extract">{summary.extract}</p>}

      <div className="panel-actions">
        {canExpand && (
          <button type="button" className="primary" onClick={onExpand} disabled={expanding}>
            {expanding ? '펼치는 중…' : '여기서 펼치기'}
          </button>
        )}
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
