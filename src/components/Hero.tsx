import { useMemo, useState } from 'react'
import { CATEGORIES, EXPLORE_CHIPS, pickFeatured, type Category } from '../lib/featured'
import { SearchBar } from './SearchBar'

type Props = {
  onSelect: (id: string) => void
  onOpenQuery: (query: string) => void
}

const TITLE_1 = ['검색', '한', '번이면']
const TITLE_2 = ['세상이', '연결돼요']

/** 첫 화면: 단어별로 떠오르는 제목, 큰 검색창, 분야 탭, 오늘의 관계 카드, 추천 탐험 */
export function Hero({ onSelect, onOpenQuery }: Props) {
  const [tab, setTab] = useState<Category | '전체'>('전체')
  const cards = useMemo(() => pickFeatured(new Date(), tab), [tab])
  let w = 0
  const word = (text: string, grad = false) => (
    <span key={`${text}-${w}`} className={grad ? 'word grad' : 'word'} style={{ animationDelay: `${120 + w++ * 160}ms` }}>
      {text}
    </span>
  )

  return (
    <section className="hero">
      <h1 aria-label="검색 한 번이면 세상이 연결돼요">
        <span className="line">{TITLE_1.map((t) => word(t))}</span>
        <span className="line">{TITLE_2.map((t) => word(t, true))}</span>
      </h1>
      <p className="hero-sub rise" style={{ animationDelay: '900ms' }}>
        인물·역사·장소·작품, 위키의 지식이 별자리처럼 이어집니다
      </p>
      <div className="hero-search rise" style={{ animationDelay: '1050ms' }}>
        <SearchBar onSelect={onSelect} size="large" />
      </div>

      <div className="tabs rise" role="tablist" aria-label="분야" style={{ animationDelay: '1200ms' }}>
        {(['전체', ...CATEGORIES] as const).map((c) => (
          <button key={c} type="button" role="tab" aria-selected={tab === c} className={tab === c ? 'tab on' : 'tab'} onClick={() => setTab(c)}>
            {c}
          </button>
        ))}
      </div>

      <div className="sec-head rise" style={{ animationDelay: '1300ms' }}>
        <h2>오늘의 관계</h2>
        <span>매일 다른 이야기</span>
      </div>
      <div className="cards" key={tab}>
        {cards.map((f, i) => (
          <button
            key={f.query}
            type="button"
            className="card rise"
            style={{ animationDelay: `${1350 + i * 140}ms` }}
            onClick={() => onOpenQuery(f.query)}
            aria-label={f.title}
          >
            <span className="card-art" style={{ background: `linear-gradient(135deg, ${f.colors[0]}, ${f.colors[1]})` }}>
              <span>{f.query}</span>
            </span>
            <span className="card-title">{f.title}</span>
            <span className="card-tag">{f.tagline}</span>
          </button>
        ))}
      </div>

      <div className="sec-head rise" style={{ animationDelay: '1900ms' }}>
        <h2>추천 탐험</h2>
      </div>
      <div className="chips rise" style={{ animationDelay: '1950ms' }}>
        {EXPLORE_CHIPS.map((c) => (
          <button key={c} type="button" className="chip" onClick={() => onOpenQuery(c)}>
            {c}
          </button>
        ))}
      </div>
    </section>
  )
}
