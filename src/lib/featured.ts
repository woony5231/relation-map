/** 첫 화면의 '오늘의 관계' 카드와 '추천 탐험' 목록. 검색 기록을 쓰지 않는 고정 목록이다 */

export const CATEGORIES = ['인물', '역사', '장소', '작품', '기업'] as const
export type Category = (typeof CATEGORIES)[number]

export type Featured = {
  /** 검색창에 넣을 말 (첫 결과를 연다) */
  query: string
  title: string
  tagline: string
  category: Category
  /** 카드 위쪽 색 (두 색 그라디언트) */
  colors: [string, string]
}

export const FEATURED: Featured[] = [
  { query: '세종대왕', title: '세종대왕의 왕실 가계도', tagline: '배우자, 자녀, 형제가 한눈에', category: '역사', colors: ['#1d4ed8', '#7c3aed'] },
  { query: '이순신', title: '이순신이 싸운 바다', tagline: '옥포부터 노량까지 이어 보기', category: '인물', colors: ['#0f766e', '#22d3ee'] },
  { query: '에펠탑', title: '에펠탑을 만든 사람들', tagline: '에펠만 있는 게 아니었어요', category: '장소', colors: ['#9a3412', '#f59e0b'] },
  { query: '알베르트 아인슈타인', title: '아인슈타인의 인맥 지도', tagline: '스승, 동료, 수상까지', category: '인물', colors: ['#be185d', '#a855f7'] },
  { query: '해리 포터', title: '해리 포터의 세계', tagline: '작가, 영화, 등장인물', category: '작품', colors: ['#7f1d1d', '#d97706'] },
  { query: '삼성전자', title: '삼성전자의 뿌리', tagline: '설립자, 모회사, 계열사', category: '기업', colors: ['#1e3a8a', '#0ea5e9'] },
  { query: '나폴레옹 1세', title: '나폴레옹의 전쟁', tagline: '참전한 전투와 가족', category: '역사', colors: ['#312e81', '#ef4444'] },
  { query: '레오나르도 다빈치', title: '다빈치의 작품과 사람들', tagline: '대표 작품과 영향 관계', category: '작품', colors: ['#365314', '#eab308'] },
]

export const EXPLORE_CHIPS = ['광개토대왕', '경복궁', '훈민정음', '모나리자', 'BTS', '애플']

/** 서울 날짜 기준으로 하루마다 시작 위치를 바꿔 count개를 고른다. 같은 날이면 늘 같은 결과 */
export function pickFeatured(date: Date, category: Category | '전체', count = 4): Featured[] {
  const list = category === '전체' ? FEATURED : FEATURED.filter((f) => f.category === category)
  if (list.length <= count) return list
  const seoul = new Date(date.getTime() + 9 * 3600 * 1000)
  const day = Math.floor(seoul.getTime() / 86400000)
  const start = day % list.length
  return Array.from({ length: count }, (_, i) => list[(start + i) % list.length])
}
