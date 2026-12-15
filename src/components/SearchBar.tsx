import { useEffect, useRef, useState } from 'react'
import { searchEntities, type SearchResult } from '../api/client'

type Props = { onSelect: (id: string) => void; size?: 'large' | 'small' }

const DEBOUNCE_MS = 300

type State =
  | { kind: 'idle' }
  | { kind: 'loading' }
  | { kind: 'done'; results: SearchResult[] }
  | { kind: 'error' }

/** 검색창 + 자동완성. 입력이 300ms 멈추면 검색한다. */
export function SearchBar({ onSelect, size = 'small' }: Props) {
  const [text, setText] = useState('')
  const [state, setState] = useState<State>({ kind: 'idle' })
  const [open, setOpen] = useState(false)
  const seq = useRef(0)

  useEffect(() => {
    const q = text.trim()
    if (!q) {
      setState({ kind: 'idle' })
      return
    }
    const mine = ++seq.current
    setState({ kind: 'loading' })
    const timer = setTimeout(async () => {
      try {
        const results = await searchEntities(q.slice(0, 100))
        if (mine === seq.current) setState({ kind: 'done', results })
      } catch {
        if (mine === seq.current) setState({ kind: 'error' })
      }
    }, DEBOUNCE_MS)
    return () => clearTimeout(timer)
  }, [text])

  const pick = (r: SearchResult) => {
    setOpen(false)
    setText(r.name)
    onSelect(r.id)
  }

  const results = state.kind === 'done' ? state.results : []

  return (
    <div className={size === 'large' ? 'search large' : 'search'}>
      <input
        role="combobox"
        aria-label="검색"
        aria-expanded={open && state.kind !== 'idle'}
        aria-controls="search-list"
        placeholder={size === 'large' ? '세종대왕, 에펠탑, 해리 포터…' : '인물, 장소, 작품을 검색해 보세요'}
        value={text}
        maxLength={100}
        onChange={(e) => {
          setText(e.target.value)
          setOpen(true)
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && results[0]) pick(results[0])
          if (e.key === 'Escape') setOpen(false)
        }}
      />
      {open && state.kind !== 'idle' && (
        <div className="search-pop" id="search-list">
          {state.kind === 'loading' && <p className="search-note">찾는 중…</p>}
          {state.kind === 'error' && <p className="search-note">검색이 잠시 안 돼요. 조금 뒤에 다시 해 보세요</p>}
          {state.kind === 'done' && results.length === 0 && (
            <p className="search-note">찾는 대상이 없어요. 다른 이름으로 검색해 보세요</p>
          )}
          {results.length > 0 && (
            <ul role="listbox" aria-label="검색 결과">
              {results.map((r) => (
                <li key={r.id}>
                  <button type="button" role="option" aria-selected="false" onClick={() => pick(r)}>
                    <span className="opt-name">{r.name}</span>
                    <span className="opt-desc">{r.description || '설명 없음'}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  )
}
