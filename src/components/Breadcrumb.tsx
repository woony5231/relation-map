type Props = {
  path: { id: string; name: string }[]
  currentId: string | null
  onPick: (id: string) => void
}

/** 탐험 경로: 검색한 대상부터 펼친 순서대로. 누르면 그 노드를 선택한다 */
export function Breadcrumb({ path, currentId, onPick }: Props) {
  if (path.length === 0) return null
  return (
    <nav className="crumb" aria-label="탐험 경로">
      <span className="crumb-title">탐험 경로</span>
      <ol>
        {path.map((p) => (
          <li key={p.id}>
            <button type="button" aria-current={p.id === currentId ? 'true' : undefined} onClick={() => onPick(p.id)}>
              {p.name}
            </button>
          </li>
        ))}
      </ol>
    </nav>
  )
}
