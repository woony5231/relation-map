# 검색 관계맵 사이트 개발 계획

> **실행하는 사람에게:** superpowers:executing-plans(또는 subagent-driven-development)로 작업 단위마다 진행한다. 체크박스(`- [ ]`)로 진행 상황을 표시한다.

**목표:** 한국어로 유명 대상을 검색하면 위키데이터 관계를 관계 이름이 붙은 관계맵으로 그리고, 노드를 눌러 상세 정보를 보고 한 단계씩 펼칠 수 있는 사이트를 만든다.

**구조:** React 화면은 Cloudflare Pages에 올린다. 위키 호출은 같은 프로젝트의 Pages Functions(`functions/api/*`, Cloudflare Worker로 실행됨)가 대신한다. Functions가 User-Agent를 붙이고 결과를 캐시한다. 관계 추출과 그래프 합치기는 순수 함수(`src/lib`)로 분리해 테스트한다.

**기술:** React 18 + Vite + TypeScript, ECharts 5 (`echarts`, `echarts-for-react`), Vitest, Cloudflare Pages + Pages Functions, wrangler(로컬 실행용)

**설계서:** [검색 관계맵 사이트 설계서](https://claude.ai/artifact/1cR2Qnvh4YM8MZ8pvtBBmd)

## 전체 제약 (모든 작업에 적용)

- 한 번에 그리는 연결 노드: 최대 **20개** (가운데 노드 제외)
- 펼치기: 최대 **3단계** (처음 검색 = 1단계)
- 관계 종류 5가지와 속성 36개 (Task 0 시험 결과로 확정):
  - 인물 `people`: P22 아버지, P25 어머니, P26 배우자, P40 자녀, P3373 형제자매, P3342 주요 인물, P737 영향 받은 인물
  - 장소 `place`: P19 출생지, P20 사망지, P119 매장지, P27 국적, P131 위치한 지역, P17 국가, P276 위치, P361 ~의 일부
  - 소속·직업 `org`: P69 학교, P108 소속 기관, P39 직위, P463 회원, P106 직업
  - 업적·사건 `work`: P800 대표 작품, P166 수상, P607 참전한 전쟁·전투, P793 주요 사건, P1441 등장 작품, P50 저자
  - 만든 이·관리 `maker`: P84 건축가, P631 구조 설계자, P88 의뢰인, P170 만든 사람, P57 감독, P112 설립자, P127 소유자, P137 운영자, P749 모회사, P138 이름의 유래
- 상세 패널 태그로만 보여줄 속성(선 없음): P31 분류, P366 용도, P186 재료, P1435 문화재 지정. P140 종교, P509 사인은 쓰지 않는다.
- 검색 결과에서 설명이 "위키미디어 목록 항목"인 것은 뺀다. 설명이 없으면 "설명 없음"으로 표시하고 목록 뒤로 보낸다.
- 위키백과 요약은 `sitelinks.kowiki.title`로 가져온다 (이름 "조선 세종" ≠ 문서 "세종").
- 이름: 한국어 → 없으면 영어 → 둘 다 없으면 그 노드는 뺀다. Q번호를 화면에 그대로 보여주지 않는다.
- 캐시: 검색 후보 **3600초**, 관계·이름 **86400초**, 요약 **86400초**
- API 경로는 3개뿐이다: `/api/search`, `/api/entity`, `/api/summary`
- User-Agent: `RelationMap/0.1 (${CONTACT})`. `CONTACT`는 환경변수이며 코드·GitHub에 넣지 않는다.
- 검색 기록을 저장하지 않는다.
- 화면 하단과 상세 패널에 출처(위키데이터, 위키백과)와 원문 링크를 표시한다.
- 터미널 명령은 **PC(PowerShell)**에서 한 줄씩 실행한다. npm은 핫스팟 프록시 설정이 필요할 수 있다.

## 리뷰 집중 항목

1. **검색 결과 0건:** 맵을 비워 두지 않고 "찾는 대상이 없어요. 다른 이름으로 검색해 보세요"를 보여준다. → Task 5 테스트
2. **관계 0개인 대상:** 가운데 노드만 그리고 "연결된 정보가 아직 없어요"를 보여준다. → Task 2 테스트
3. **위키 API가 429·5xx로 실패:** Functions는 `{ error: "upstream" }`와 상태 502를 돌려주고 캐시하지 않는다. 화면은 [다시 시도] 버튼을 보여준다. → Task 3 테스트
4. **같은 대상을 다른 경로로 펼침:** 노드·선이 중복되지 않고 합쳐진다. → Task 2 테스트
5. **이상한 입력:** 빈 검색어, 100자 넘는 검색어, `Q1&x=y` 같은 id는 Functions가 400으로 막는다. → Task 3 테스트

---

## 파일 구조

| 파일 | 역할 |
|---|---|
| `src/lib/relations.ts` | 속성 표(`RELATION_PROPS`), 엔티티에서 관계 뽑기 |
| `src/lib/graph.ts` | 관계 → 그래프 만들기, 펼친 그래프 합치기 |
| `src/lib/types.ts` | 공통 타입 |
| `functions/api/search.ts` | 위키데이터 검색 대행 |
| `functions/api/entity.ts` | 관계 + 연결 대상 이름 대행 |
| `functions/api/summary.ts` | 한국어 위키백과 요약 대행 |
| `functions/_shared/wiki.ts` | User-Agent, 캐시, 입력 검사 공통 함수 |
| `src/api/client.ts` | 화면에서 `/api/*` 부르기 |
| `src/components/SearchBar.tsx` | 검색창 + 자동완성 |
| `src/components/RelationGraph.tsx` | ECharts 관계맵 |
| `src/components/DetailPanel.tsx` | 상세 패널(모바일은 바텀시트) |
| `src/components/Legend.tsx` | 범례 겸 관계 종류 필터 |
| `src/App.tsx` | 화면 조립, URL 공유, 추천 검색어 |
| `tests/fixtures/*.json` | Task 0에서 받은 실제 위키 응답 |

---

### Task 0: 스파이크 — 실제 위키 응답 받아 보기 (버리는 작업)

목적은 설계의 가정 3가지를 확인하는 것이다. 첫째, 속성 번호가 맞는지 본다. 둘째, 한국어 이름이 얼마나 있는지 본다. 셋째, 관계가 몇 개나 나오는지 본다. 이 작업 환경에서는 위키에 접속이 안 되므로 초보님 PC에서 받는다.

- [ ] **Step 1: 프로젝트 폴더 만들기** — PC(PowerShell): `mkdir C:\dev\relation-map\tests\fixtures`
- [ ] **Step 2: 세종대왕 검색 응답 저장** — PC(PowerShell):
  `curl.exe -A "RelationMap/0.1 (실제 연락처로 바꾸세요)" -o C:\dev\relation-map\tests\fixtures\search-sejong.json "https://www.wikidata.org/w/api.php?action=wbsearchentities&search=세종대왕&language=ko&uselang=ko&type=item&limit=7&format=json"`
- [ ] **Step 3: 검색 결과의 첫 번째 `id`(Q번호)로 엔티티 응답 저장** — 같은 방식으로 `action=wbgetentities&ids=<Q번호>&props=labels|descriptions|claims|sitelinks&languages=ko|en&format=json` → `entity-sejong.json`
- [ ] **Step 4: 이순신, 에펠탑도 Step 2~3 반복**
- [ ] **Step 5: Claude에게 파일 6개를 보여주고 확인 결과 기록** — 확인할 항목은 3가지다. 위 속성 표에서 실제로 나온 속성, 관계 개수, 연결 대상 중 한국어 이름 비율. 결과를 설계서 '데이터' 섹션에 덧붙인다. 속성 표를 바꿔야 하면 여기서 바꾼다.

---

### Task 1: 프로젝트 뼈대 + 관계 뽑기

**Files:**
- Create: 프로젝트 뼈대(Vite React TS), `src/lib/types.ts`, `src/lib/relations.ts`
- Test: `tests/relations.test.ts`

**Interfaces:**
- Produces:
  - `type RelationGroup = 'people' | 'place' | 'org' | 'work' | 'maker'`
  - `type Relation = { prop: string; label: string; group: RelationGroup; targetId: string }`
  - `RELATION_PROPS: Record<string, { label: string; group: RelationGroup }>` (전체 제약의 36개)
  - `extractRelations(entity: WikidataEntity, max = 20): Relation[]`
  - `WikidataEntity` = 위키데이터 `entities[Q]` 객체 중 `labels`, `descriptions`, `claims`, `sitelinks`만 타입으로 정의

- [ ] **Step 1: 뼈대 만들기** — PC(PowerShell), `C:\dev\relation-map`에서: `npm create vite@latest . -- --template react-ts` → `npm install` → `npm install echarts echarts-for-react` → `npm install -D vitest`. `package.json`에 `"test": "vitest run"` 추가. (create가 프록시로 실패하면 오답노트의 블로그 때 방법대로 수동 설치)
- [ ] **Step 2: 실패하는 테스트 작성** — `tests/relations.test.ts`
  - `extracts only listed props`: `entity-sejong.json`에서 뽑은 관계의 `prop`이 모두 `RELATION_PROPS`의 키
  - `skips non-item values`: 값이 날짜·문자열인 claim(P569 생년월일 등)은 결과에 없음
  - `caps at 20 spread across groups`: 관계 30개짜리 가짜 엔티티 → 결과 20개, 관계가 있는 종류는 모두 1개 이상 포함 (세종 fixture: 81개 → 20개, 인물만 나오지 않음) (종류별로 돌아가며 하나씩 고름)
  - `dedupes same target and prop`: 같은 `prop`+`targetId`가 두 번 있으면 1개
- [ ] **Step 3: 실행해서 실패 확인** — `npm test` → `extractRelations is not a function` 등으로 FAIL
- [ ] **Step 4: `relations.ts` 구현** — `claims[P][i].mainsnak.datavalue.value.id`가 있는 것만 관계로 본다. 20개를 넘으면 종류별로 돌아가며(round-robin) 고른다.
- [ ] **Step 5: 실행해서 통과 확인** — `npm test` → PASS
- [ ] **Step 6: 커밋** — `git init` 후 `git add .` → `git commit -m "프로젝트 뼈대와 관계 추출"` (`.gitignore`에 `.dev.vars` 포함 확인)

---

### Task 2: 그래프 만들기와 합치기

**Files:**
- Create: `src/lib/graph.ts`
- Test: `tests/graph.test.ts`

**Interfaces:**
- Consumes: `Relation`, `RelationGroup` (Task 1)
- Produces:
  - `type GraphNode = { id: string; name: string; group: RelationGroup | 'center'; depth: number }`
  - `type GraphLink = { source: string; target: string; label: string; group: RelationGroup }`
  - `type Graph = { nodes: GraphNode[]; links: GraphLink[] }`
  - `buildGraph(center: { id: string; name: string }, relations: Relation[], names: Record<string, string>, depth = 1): Graph`
  - `mergeGraph(base: Graph, added: Graph): Graph`
  - `canExpand(graph: Graph, nodeId: string): boolean` (그 노드의 `depth` < 3)

- [ ] **Step 1: 실패하는 테스트 작성** — `tests/graph.test.ts`
  - `drops nodes without a name`: `names`에 없는 `targetId`는 노드·선 모두 없음
  - `center only when no relations`: 관계 0개 → 노드 1개(`group: 'center'`), 선 0개
  - `merge dedupes nodes and links`: 세종대왕 그래프에 태종을 펼친 그래프(세종대왕 포함)를 합치면 세종대왕 노드 1개, 같은 source+target+label 선 1개
  - `merge keeps smaller depth`: 같은 노드가 depth 1과 2로 오면 1을 유지
  - `canExpand false at depth 3`
- [ ] **Step 2: 실행해서 실패 확인** — `npm test` → FAIL
- [ ] **Step 3: `graph.ts` 구현** — 펼친 노드에서 나온 새 노드의 `depth` = 펼친 노드 `depth` + 1
- [ ] **Step 4: 실행해서 통과 확인** — `npm test` → PASS
- [ ] **Step 5: 커밋** — `git commit -am "그래프 만들기와 합치기"`

---

### Task 3: Pages Functions (위키 대행)

**Files:**
- Create: `functions/_shared/wiki.ts`, `functions/api/search.ts`, `functions/api/entity.ts`, `functions/api/summary.ts`, `.dev.vars.example`
- Test: `tests/functions.test.ts` (`fetch`와 `caches.default`를 가짜로 바꿔 테스트)

**Interfaces:**
- Consumes: `extractRelations` (Task 1)
- Produces (화면이 받는 JSON):
  - `GET /api/search?q=<1~100자>` → `{ results: { id: string; name: string; description: string }[] }` (최대 7개)
  - `GET /api/entity?id=<Q숫자>` → `{ id, name, description, wikiTitle: string | null, relations: Relation[], names: Record<string, string> }`
  - `GET /api/summary?title=<위키백과 제목>` → `{ extract: string; thumbnail: string | null; url: string }`
  - 실패: 입력 오류 400 `{ error: "bad_request" }`, 위키 실패 502 `{ error: "upstream" }`
- `wiki.ts`: `wikiFetch(url: string, env: { CONTACT: string }, ttl: number): Promise<Response>` — User-Agent를 붙이고, 성공 응답만 `ttl`초 캐시

- [ ] **Step 1: 실패하는 테스트 작성** — `tests/functions.test.ts`
  - `search rejects empty and >100 chars` → 400
  - `entity rejects bad id`: `Q1&x=y`, `P31`, `abc` → 400
  - `sets user agent`: 가짜 fetch가 받은 헤더가 `RelationMap/0.1 (test@example.com)`
  - `upstream 429 returns 502 and is not cached`
  - `second identical call hits cache`: 같은 요청 2번 → 가짜 fetch 호출 1번
  - `entity returns names for relation targets`: `entity-sejong.json` 고정 응답으로 `names`에 연결 대상 이름이 채워짐(한국어 우선, 없으면 영어)
- [ ] **Step 2: 실행해서 실패 확인** — `npm test` → FAIL
- [ ] **Step 3: 구현** — `entity.ts`는 대상 엔티티를 조회한 뒤, 연결 대상 Q번호를 모아 `wbgetentities&props=labels&languages=ko|en`로 한 번 더 조회한다(50개 단위로 나눔). 모든 위키 URL에 `format=json`을 넣는다.
- [ ] **Step 4: 실행해서 통과 확인** — `npm test` → PASS
- [ ] **Step 5: 로컬에서 실제 호출 확인** — `.dev.vars.example`을 `.dev.vars`로 복사하고 `CONTACT=실제 연락처로 바꾸세요`를 넣는다. PC(PowerShell): `npx wrangler pages dev -- npm run dev` → 브라우저에서 `http://localhost:8788/api/search?q=세종대왕` → JSON이 나오면 성공
- [ ] **Step 6: 커밋** — `git add functions tests .dev.vars.example` → `git commit -m "위키 대행 API"` (`.dev.vars`가 커밋 목록에 없는지 확인)

---

### Task 4: 관계맵과 범례

**Files:**
- Create: `src/components/RelationGraph.tsx`, `src/components/Legend.tsx`, `src/lib/chartOption.ts`
- Test: `tests/chartOption.test.ts`

**Interfaces:**
- Consumes: `Graph`, `RelationGroup` (Task 2)
- Produces:
  - `toChartOption(graph: Graph, hidden: Set<RelationGroup>, dark: boolean): EChartsOption`
  - `<RelationGraph graph={Graph} hidden={Set<RelationGroup>} onNodeClick={(id: string) => void} />`
  - `<Legend hidden={Set<RelationGroup>} onToggle={(g: RelationGroup) => void} />`
  - 색: people `#257de0`, place `#00b894`, org `#f2a600`, work `#f47230`, maker `#6a4ce2`, center = 진한 회색. 다크 모드는 이전 대화의 Cove 팔레트 어두운 값을 쓴다.

- [ ] **Step 1: 실패하는 테스트 작성**
  - `hidden group removes its links and orphan nodes`: `place`를 숨기면 place 선과 그 선에만 붙은 노드가 옵션에서 빠짐
  - `links carry relation label`: 선의 `label.formatter` 결과가 관계 이름
  - `center node is largest`
- [ ] **Step 2: 실행해서 실패 확인** — `npm test` → FAIL
- [ ] **Step 3: 구현** — 배치 방식은 force다. 마우스를 올리면 연결된 것만 강조(`emphasis.focus: 'adjacency'`)하고, 드래그와 확대를 허용한다.
- [ ] **Step 4: 실행해서 통과 확인** — `npm test` → PASS
- [ ] **Step 5: 커밋** — `git commit -am "관계맵과 범례"`

---

### Task 5: 검색창, 상세 패널, 화면 조립

**Files:**
- Create: `src/api/client.ts`, `src/components/SearchBar.tsx`, `src/components/DetailPanel.tsx`
- Modify: `src/App.tsx`, `src/index.css`
- Test: `tests/app.test.tsx` (`@testing-library/react`, `jsdom` 추가 설치)

**Interfaces:**
- Consumes: Task 2~4 전부, Task 3의 API 형식
- Produces:
  - `searchEntities(q: string): Promise<SearchResult[]>`, `getEntity(id: string): Promise<EntityResponse>`, `getSummary(title: string): Promise<Summary>` — 실패 시 `ApiError` throw
  - URL: `?q=<Q번호>`로 열면 그 대상의 맵을 바로 그림

- [ ] **Step 1: 실패하는 테스트 작성** — `tests/app.test.tsx` (client는 가짜로 바꿈)
  - `shows empty message when search has no results` → "찾는 대상이 없어요. 다른 이름으로 검색해 보세요"
  - `shows no-relation message` → "연결된 정보가 아직 없어요"
  - `shows retry button on ApiError` → [다시 시도]를 누르면 같은 요청을 다시 보냄
  - `expand button hidden at depth 3`
  - `opens graph from ?q= in URL`
  - `suggested chips shown on first screen`: 세종대왕, 이순신, 에펠탑, 아인슈타인, 해리 포터, 삼성전자
- [ ] **Step 2: 실행해서 실패 확인** — `npm test` → FAIL
- [ ] **Step 3: 구현** — 검색창은 300ms 디바운스(입력이 멈춘 뒤에 요청)로 자동완성한다. 상세 패널은 PC에서 오른쪽 360px, 768px 미만에서는 아래 바텀시트로 둔다. 패널에는 이름, 설명, 사진, 요약, [여기서 펼치기], [위키백과에서 보기], 출처를 넣는다. 화면 하단에 "데이터: 위키데이터(CC0) · 요약: 위키백과(CC BY-SA)"를 표시한다.
- [ ] **Step 4: 실행해서 통과 확인** — `npm test` → PASS
- [ ] **Step 5: 눈으로 확인** — PC(PowerShell): `npx wrangler pages dev -- npm run dev`. 세종대왕 검색, 태종 펼치기, 필터, 모바일 크기(개발자도구)를 확인하고 화면을 Claude에게 보여준다.
- [ ] **Step 6: 커밋** — `git commit -am "검색창, 상세 패널, 화면 조립"`

---

### Task 6: 배포

- [ ] **Step 1: GitHub 저장소 만들기** — github.com에서 `relation-map` 저장소(woony5231 계정)를 만들고 push한다. PC(PowerShell): `git remote add origin https://github.com/woony5231/relation-map.git` → `git push -u origin main`
- [ ] **Step 2: Cloudflare Pages 연결** — 블로그 때와 같은 방식이다. Git 가져오기, 빌드 명령 `npm run build`, 출력 폴더 `dist`, 환경변수 `NODE_VERSION=24`.
- [ ] **Step 3: 비밀 값 등록** — Pages 설정 → 환경변수에 `CONTACT=실제 연락처로 바꾸세요`를 **암호화(Secret)**로 추가하고 재배포한다.
- [ ] **Step 4: 요청 제한 걸기** — 남용을 막으려고 Cloudflare 대시보드의 보안 규칙에서 `/api/` 경로에 IP당 요청 제한(예: 10초에 30회, 실제 값은 배포 후 조정)을 건다. 사용자 정의 도메인이 없으면 이 단계는 도메인을 연결한 뒤로 미루고 기록해 둔다.
- [ ] **Step 5: 배포 확인** — `https://<프로젝트>.pages.dev/?q=<세종대왕 Q번호>`가 바로 맵을 그리면 성공. 같은 검색을 두 번 했을 때 두 번째가 빨라야 한다(캐시).
- [ ] **Step 6: 기록** — 작업 중 생긴 오류는 설계서의 '오답노트' 탭에, 설치 방법은 'PC 개발환경 세팅' 탭에 추가한다.
