# Front_FNiedu 데모6(dev공유버전) — FN이노에듀 역량평가 시스템 프론트엔드

> **이 폴더 (데모6, dev 공유용)**: 정지원 브랜치의 `Front_FNiedu_데모_Tailwind(shadcn)`(커밋 683b177)을 가져와, 미리보기에서 확인한 아래 변경을 더한 버전입니다. 기능·데이터·테스트는 "데모 UX 디자인 변경버전"과 같습니다. 보고서 화면과 보고서 글씨 크기는 바꾸지 않았습니다.
>
> | 데모6에서 더한 것 | 파일 |
> | --- | --- |
> | 로그인 화면 왼쪽: 안내 문구 3줄과 "역량평가 운영자 전용 화면입니다." 삭제, "FN이노에듀 / 평가 시스템"을 한데 묶어 왼쪽 위에 배치 | `src/pages/LoginPage.tsx` |
> | 시작(로딩) 화면 색: 숯색 바탕 → 하양 바탕 + 고객사 파랑 진행 막대 | `src/styles/app.css` |
> | 화면 움직임을 부드럽게: 전환 220ms + 끝에서 천천히 멈추는 곡선, 기존 화면 움직임 시간 조정, 메가메뉴 열림 300ms와 분류 바꿀 때 흐리게 나타남, 바로가기 부드러운 스크롤, 움직임 줄이기 설정 존중 | `src/styles/app.css`, `src/styles/tokens.css`, `src/components/layout/AppLayout.tsx`, `src/pages/UploadPage.tsx`, `src/pages/CriteriaPage.tsx` |
> | 맨 위 검색창 고객사별 검색: 고객사를 고르면 그 고객사의 평가 프로젝트 목록(결과 비교 · 보고서)이 바로 뜸. 이름을 입력하면 지금처럼 그 고객사 안에서 대상자를 찾음 | `src/components/layout/PeopleSearch.tsx` |
> | 대시보드: "평가 파일 넣기"를 "처리할 일" 위로 옮기고, 평가 파일 넣기 점선을 조금 진하게 (다른 화면의 파일 넣기 상자는 그대로) | `src/pages/DashboardPage.tsx`, `src/components/ui/FileImport.tsx` |
> | (정지원) 로그인과 대시보드 사이에 시작 화면 추가 (손그림 시안): 새 프로젝트를 평가 파일 → 고객사 · 이름 → 기간 → 확인 단계로 등록(단계 표시, 오른쪽 등록 정보에 등록 운영자 · 등록일 · 기간), 최근 고객사(프로젝트별 기간 · D-day · 진행 막대 · 다음 할 일 버튼). 프로젝트에 시작일 · 등록 운영자 저장 | `src/pages/StartPage.tsx`, `src/app/App.tsx`, `src/lib/startPage.ts`, `src/store/AuthProvider.tsx`, `src/store/ProjectStoreProvider.tsx`, `src/types/domain.ts` |
> | (정지원) 메가메뉴를 칸으로 나눔(묶음 이름 칸 + 세로선으로 나뉜 화면 칸, 전체메뉴는 여섯 열), 위 메뉴는 마우스를 올린 메뉴만 강조(지금 묶음 파란색이 남지 않게) | `src/components/layout/AppLayout.tsx` |
> | (정지원) **공동 작업**: 서버 DB 저장(dev eval-board와 같은 로그인·작업 공간 API) + 공동 작업 공간(5초마다 남의 변경 불러오기, 409면 최신 위에 내 변경 다시 얹기, 헤더 저장 상태). 서버 변경은 `server-patch/` | `src/store/ProjectStoreProvider.tsx`, `src/lib/workspaceDiff.ts`, `src/api/client.ts`, `src/store/AuthProvider.tsx`, `src/pages/LoginPage.tsx`, `src/components/ui/SyncStatus.tsx`, `server-patch/` |
> | (정지원) 시작 화면 파일을 실제로 넣기(채점 엑셀 → 항목+점수, 평가표 → 평가 기준 AI 초안), 대시보드 "평가 파일 넣기" 대신 "새 프로젝트", 평가표·코멘트 파일 이름으로 가짜 고객사가 생기던 것 수정 | `src/pages/StartPage.tsx`, `src/lib/importers.ts`, `src/lib/handoff.ts`, `src/lib/companyFromFile.ts`, `src/pages/DashboardPage.tsx`, `src/pages/CriteriaPage.tsx` |
> | (정지원) 코멘트: AI로 초안 만들기 · 거르기 · 한 사람 모두 확정 / 보고서: 전원 PPT ZIP / 결과 비교: 사람별 보기 / 가이드: 대상자만 / 프로젝트 정보 고치기 / 날짜 "2026.12.16" / 지금 프로젝트 카드 / 안내 팝업 한 번 / 둥근 버튼이 표를 가리지 않게 | `src/pages/CommentsPage.tsx`, `src/lib/aiComments.ts`, `src/pages/ReportsPage.tsx`, `src/pages/ResultsPage.tsx`, `src/pages/GuidePage.tsx`, `src/components/ui/ProjectInfoDialog.tsx`, `src/components/ui/DateField.tsx`, `src/lib/notice.ts` |
> | (정지원) 대시보드: 전체 프로젝트 표를 처리할 일 아래(왼쪽 칸)로 옮겨 빈 공간을 없앰. 표를 좁게(진행 단계·점수·확정을 한 칸으로, 삭제는 휴지통 아이콘). 1024~1279px에서 헤더가 넘치던 것 수정 | `src/pages/DashboardPage.tsx`, `src/components/layout/AppLayout.tsx`, `src/components/ui/SyncStatus.tsx` |
> | (정지원) 대상자 목록(코멘트 검토 · 자기개발 가이드 · 보고서): 60명이 아래로 길게 늘어서던 것을 화면 높이 상자 안 스크롤 + 따라오는 목록 + 이름 찾기로, 작은 화면은 드롭다운 | `src/components/ui/PeoplePicker.tsx`, `src/pages/CommentsPage.tsx`, `src/pages/GuidePage.tsx`, `src/pages/ReportsPage.tsx` |
> | shadcn 부품 17개가 외부 npm 패키지 `cn`에서 가져오던 함수를 프로젝트의 `@/lib/utils`로 바꾸고, `cn` 패키지를 뺌 | `src/components/ui/*.tsx`, `package.json` |
>
> 아래는 정지원 브랜치 Tailwind 폴더의 설명 그대로입니다.
>
> **1단계 (완료)**: 공통 틀(헤더 · 메가메뉴 · 통합 검색 · 작은 화면 메뉴(Sheet) · 오른쪽 아래 버튼 · 단계 탭 · 이전/다음 단계 · 푸터), 안내 팝업 · 이용 안내 · 확인창(Dialog), 로그인 · 대시보드 · 고객사 관리, 공통 부품(PageHead · FileImport · NoProject)
>
> **2단계 (남음)**: 평가 기준 · 기준 연결 확인 · 평가 데이터 · 입력 검증 · 점수-근거 검증 · 결과 비교 · 개인 순위 · 코멘트 검토 · 자기개발 가이드 · 보고서. 그동안 이 화면들은 기존 CSS(`base.css` · `components.css`)를 낮은 층(`@layer legacy`)으로 불러와 예전 모양 그대로 동작합니다.
>
> 색은 shadcn 기본(neutral)에 주 색만 고객사 파랑(`#0076c9`). 점수 수준 8색 · 상태 색은 `tokens.css` 그대로입니다.

기업 고객사가 평가 기준을 만들고 채점 엑셀을 올리면, 서버가 점수를 계산하고 AI가 역량별 코멘트 초안을 써서 고객사 담당자가 검수·확정한 뒤 **고객사별 인재진단 보고서(PPT)**를 만드는 B2B 시스템의 프론트엔드입니다. 점수는 고객이 확정한 **5점 척도와 8구간 수준**으로 보입니다.

데모1(`../Front_FNiedu`)의 구조(React + TypeScript + 라우터, 고객사 디자인 토큰)를 기준으로 한 데모2(`../Front_FNiedu_데모2(도윤 성재 브랜치 검토 후 수정본)`, 도윤 서버 연결과 AI 파트 결과 화면)에, **고객 회신(2026-11-06)을 반영**한 버전입니다. 데모1·데모2는 올려 둔 그대로 두었습니다.

| 바뀐 점 | 데모1 | 데모2 | 데모3 (이 폴더) |
| --- | --- | --- | --- |
| 데이터 | 화면 안의 예시 데이터 | 도윤 백엔드 서버가 점수 계산 | 같음 |
| 평가 기준 | 역량 Pool에서 고르기 | **역량 Pool 뺌** (카톡 회의 결정). 평가표 직접 입력 또는 PDF·Word로 AI 초안 | 같음 |
| 동작하는 화면 | 대시보드 1개 | 9개 | **12개** (개인 순위, 코멘트 검토, 자기개발 가이드 추가) |
| 점수 표시 | — | 100점 환산, 우수·보통·보완 필요 | **5점 척도 + 8구간 수준 색** (고객 확정) |
| 코멘트 | — | 서버 규칙 기반 문장 | **검토·확정·수정하기**, 근거 없음·반영 안 된 근거 표시 |
| 순위 | — | 결과 비교 안 | **개인 순위 화면으로 분리**, 보고서에는 안 넣음 |
| 보고서 | — | .docx | **PPT** (육각 그래프, 강점 근거, 자기개발 가이드) |
| 저장 | 없음 | 이 브라우저(localStorage) | 같음 (저장 키는 데모3용으로 따로) |
| 테스트 | 없음 | 단위 테스트 27개 | **61개** (vitest) |

## 기술 스택

| 구분 | 사용 |
| --- | --- |
| 화면 | React 19 + TypeScript, Vite, React Router |
| 스타일 | Tailwind CSS v4 + shadcn/ui (Radix UI, lucide 아이콘). 옮기지 않은 화면은 기존 CSS(`@layer legacy`) |
| 엑셀 읽기 | read-excel-file (브라우저) |
| 테스트·린트 | vitest, oxlint |
| 백엔드 (도윤) | Python FastAPI — 이 폴더에는 없음 |

## 실행 방법

점수 계산은 백엔드가 하므로 **백엔드를 먼저 켭니다.** Node.js 22 이상, Python 3.10 이상이 필요합니다.

**1. 백엔드 (도윤 브랜치 `eval-board_도윤`의 `eval-board/` 폴더에서)**
```bash
npm install
npm run setup:api    # Python 가상환경 만들고 서버 패키지 설치 (처음 한 번)
npm run start:api    # http://127.0.0.1:8799
```
AI 키가 없어도 규칙 기반 문장으로 동작합니다. AI 키는 **백엔드의 `.env`에만** 넣습니다. 서버는 추후 OpenRouter로 연결 예정입니다.

**2. 프론트 (이 폴더에서)**
```bash
npm install
cp .env.example .env.local   # 백엔드 포트를 바꿨다면 API_PORT를 맞춤
npm run dev                  # http://localhost:5173
```
화면의 `/api` 요청은 Vite 프록시가 백엔드로 넘깁니다. (백엔드에 CORS 설정이 없어서 프록시를 씁니다)

| 명령 | 하는 일 |
| --- | --- |
| `npm run dev` | 개발 서버 실행 |
| `npm test` | 단위 테스트 (비식별화·점수 규칙·5점 척도·엑셀 읽기·AI 파트 파일 읽기·코멘트·육각 그래프·보고서 구성·PPT 파일) |
| `npm run build` | 타입 검사 + 배포용 빌드 |
| `npm run lint` | 코드 검사 |

### 처음 써 볼 때
1. **고객사 관리**에서 고객사를 등록하고 평가 프로젝트를 만듭니다.
2. **평가 기준**에서 항목을 추가하거나 평가표 파일(PDF·Word)을 올립니다. (파일 읽기는 백엔드의 AI 연결이 필요합니다. 서버는 추후 OpenRouter로 연결 예정입니다)
3. **평가 데이터**에서 채점 엑셀을 가져옵니다. 이 폴더에는 가상 데이터를 넣지 않았습니다. 시험용 파일은 도윤 브랜치의 `eval-board/samples/scores-sample.xlsx`(가상 이름)를 쓰면 됩니다. 평가 항목이 그 파일의 열 이름과 같아야 합니다.
4. **기준 연결 확인**, **입력 검증**(아래쪽), **점수-근거 검증**에서는 AI 파트 도구가 만든 결과 파일(JSON)을 가져와 봅니다. 아래 "AI 파트 결과 파일" 참고.

## 환경변수 (`.env.local`, 커밋하지 않음)

| 이름 | 설명 |
| --- | --- |
| `API_PORT` | 개발 서버가 `/api`를 넘길 백엔드 포트. 기본 8799 |
| `VITE_API_BASE_URL` | 배포할 때 백엔드 주소가 화면과 다를 때만. 비우면 같은 주소의 `/api` |

> `VITE_`로 시작하는 값은 브라우저에 그대로 보입니다. AI 키 같은 비밀 값은 프론트에 두지 않습니다.

## 폴더 구조

```
src/
├─ app/          라우팅 (App.tsx)
├─ pages/        화면 12개 (XxxPage.tsx)
├─ components/
│  ├─ layout/    헤더·가로 메뉴·메가메뉴
│  ├─ charts/    육각 그래프(RadarChart)
│  ├─ pipeline/  AI 파트 결과 보기 (엑셀 전처리 검증)
│  ├─ report/    보고서 쪽 미리보기(SlideView)
│  └─ ui/        제목, 수준 배지, 계산 상태, 프로젝트 없음 안내, 파일 가져오기
├─ api/          백엔드 호출 (client.ts)
├─ store/        고객사·프로젝트 저장 (localStorage)
├─ lib/          5점 척도·수준(scale5) · 점수 규칙 · 비식별화 · 엑셀 읽기 · 코멘트 · 육각 그래프 도형 · 보고서 구성 · PPT 생성 · 서버 계산 받기 · AI 파트 파일 읽기 (+ 테스트)
├─ types/        도메인 타입(domain.ts) · API 응답 타입(api.ts) · AI 파트 결과 파일 타입(pipeline.ts)
└─ styles/       디자인 토큰, 공통 스타일
```

## 화면 현황

| 경로 | 화면 | 상태 |
| --- | --- | --- |
| (로그인) | 운영자 로그인·등록 (운영자마다 작업 공간 분리), 데모용 바로 들어가기 | 동작. 계정·데이터는 이 브라우저에 저장, 서버 로그인은 추후 |
| (주소 없음) | 시작 화면: 로그인 뒤 한 번. 새 프로젝트 단계별 등록(파일 → 고객사 · 이름 → 기간 → 확인) · 최근 고객사(진행 단계 · 다음 할 일) | 동작 |
| `/` | 대시보드 (처리할 일과 건수 탭·D-day, 이어서 하기, 마감 전 확인, 평가 파일 넣기, 전체 프로젝트 표: 마감일·완료 인원·마지막 수정·검색·CSV·삭제) | 동작 |
| `/companies` | 고객사 관리 (평가 파일로 고객사·프로젝트 등록, 이름 고치기, 마감일, 삭제) | 동작 |
| `/criteria` | 평가 기준 (평가표 편집, PDF·Word → AI 초안, 다른 프로젝트 기준 복사) | 동작. 파일 읽기는 서버의 AI 연결 필요 (추후 OpenRouter로 연결 예정) |
| `/rubric-link` | 기준 연결 확인 (엑셀 하위요소 ↔ 평가표 기준, 별칭 "고객사 확인함" 표시, 검토함 · 바로가기 · 수정하기) | 동작. `review.json` 가져오기 (API 전) |
| `/upload` | 평가 데이터 (엑셀 가져오기, 평가 기록 편집) | 동작 |
| `/validation` | 입력 검증 (서버 규칙 기반 검증 + 엑셀 전처리 결과, 항목마다 바로가기 · 수정하기) | 동작. 전처리 결과는 `preprocess_review.json` 가져오기 |
| `/score-check` | 점수-근거 검증 (평가자 점수 ↔ AI 판단, 근거 원문, 차이 큰 순, 사람이 검토함 · 바로가기 · 수정하기) | 동작. `analysis_<과제>.json` 가져오기 (API 전) |
| `/results` | 결과 비교 (평균 참고표, 항목별 점수, 5점 척도) | 동작 |
| `/ranking` | 개인 순위 (평가자용 참고 화면, 보고서에는 넣지 않음) | 동작 |
| `/comments` | 코멘트 검토 (근거 없음·반영 안 된 근거, 수정하기, 고객사 담당자 확정) | 동작. 초안은 파일 가져오기(제안 형식) 또는 직접 작성 |
| `/guide` | 자기개발 가이드 (2.5점 미만 역량, 보기·편집) | 동작. 초안은 파일 가져오기(제안 형식) 또는 직접 작성 |
| `/reports` | 보고서 (쪽 미리보기, 육각 그래프, 본인·전체 평균 막대그래프, 강점 근거, PPT 받기) | 동작. 고객 PPT 템플릿 파일은 아직 없어 임시 양식 |

공통: 들어올 때 뜨는 안내 팝업(24시간 동안 보지 않기 · 닫기) → 누르면 이용 가이드. 헤더의 "이용 가이드", 단계 화면 아래 이전·다음 단계 단추.

## 도윤 브랜치에서 옮긴 것

| 단계 | 내용 | 도윤 원본 → 데모2·3 |
| --- | --- | --- |
| 1 | 서버 연결 | `lib/api.js`, `lib/rubricApi.js` → `api/client.ts` + Vite 프록시 + 응답 타입 `types/api.ts` |
| 2 | 로직 | `anonymize.js`, `importers.js`, `useScoring.js` → `lib/*.ts` (+ 단위 테스트). `docx.js`는 PPT 보고서로 바꾸면서 뺌 |
| 3 | 저장 | `App.jsx`의 localStorage 저장 → `store/` (고객사 1곳 : 프로젝트 여러 개) |
| 4 | 디자인 | 상태색(성공·경고·오류) → `styles/tokens.css`. 점수 수준 색은 고객 확정 8구간으로 새로 정함 |
| 5 | 화면 | `tabs/*Tab.jsx` 4개 → `pages/` 5개 (평가 데이터와 입력 검증을 나눔) |

옮기지 않은 것: 역량 Pool(카톡 회의에서 제외로 결정), 가상 샘플 데이터(`samples/`, `lib/sample.js`).

## 고객 회신 반영 (2026-11-06 회신, 전성재 브랜치 문서)

| 고객이 정한 것 | 화면에 반영한 것 |
| --- | --- |
| 5점 척도 + 8구간 수준 문구 (100점 환산 안 씀) | 모든 점수를 5점 척도와 수준 배지로 표시, 수준 색은 비슷한 수준끼리 같은 색 계열의 명암 (파랑 → 회색 → 노랑·주황·빨강) |
| 코멘트는 3문단, 평가자가 근거를 안 쓰면 AI가 채우지 않음 | 코멘트 검토: 근거 없음 알림, 반영 안 된 근거, 고객사 담당자 확정, 수정하기 |
| 2.5점 미만 역량의 자기개발 가이드 | 자기개발 가이드 화면 (보기·편집), 보고서 별도 쪽 |
| 보고서는 고객 PPT 템플릿 | 보고서를 PPT로: 육각 그래프, 강점 근거, 역량별 코멘트, 자기개발 가이드. 템플릿 파일은 없어 임시 양식 |
| 개인 순위는 고객 문서에 없음 | 평가자용 개인 순위 화면으로 분리, 보고서에는 넣지 않음 |

코멘트·자기개발 가이드의 초안은 AI 파트가 아직 만들지 않아서, 화면이 읽을 파일 형식을 제안했습니다. ([docs.md](docs.md) 5.2) 파일이 없어도 직접 작성할 수 있습니다.

## AI 파트 결과 파일 (전성재·엄지혜 브랜치)

서버를 추후 OpenRouter로 연결할 예정이라, 그 전까지는 AI 파트 도구가 만든 결과 파일을 화면에서 직접 가져와 봅니다. 파일은 이 브라우저 안에서만 읽고 저장하며 서버로 보내지 않습니다.

| 화면 | 가져올 파일 | 만드는 도구 |
| --- | --- | --- |
| 기준 연결 확인 | `review.json` | `rubric_pipeline/run.py` (전성재, 엄지혜가 고객사별 별칭 추가) |
| 코멘트 검토 | 코멘트 초안 파일 (제안 형식) | AI 파트 — 아직 없음 |
| 자기개발 가이드 | 자기개발 가이드 파일 (제안 형식) | AI 파트 — 아직 없음 |
| 입력 검증 (아래쪽) | `preprocess_review.json` | `ai_work/preprocess.py` (엄지혜) |
| 점수-근거 검증 | `analysis_<과제>.json` (과제마다 하나) | `ai_work/analyze.py` (엄지혜) |

- 기준 연결 확인의 "고객사 확인함"은 화면에만 남습니다. 연결 도구의 별칭 사전(`aliases/<고객사>.json`)에는 서버 연결(추후 OpenRouter로 연결 예정) 후 함께 저장합니다.
- 점수-근거 검증 파일에는 대상자 이름이 들어 있습니다. 실제 파일은 저장소에 올리지 않습니다.
- 역량 체크박스 화면(`library`)은 역량 Pool 제외 결정에 따라 만들지 않습니다.

## 문서

| 문서 | 내용 |
| --- | --- |
| [docs.md](docs.md) | 화면별 요구사항, 데이터 구조, API, 점수 규칙, 이름 비식별화, 디자인, 팀 결정이 필요한 것 |
| [CONTRIBUTING.md](CONTRIBUTING.md) | 브랜치·커밋·PR 규칙 |
| [CLAUDE.md](CLAUDE.md) | Claude Code로 작업할 때 지키는 규칙 |
