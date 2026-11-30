// 백엔드 API 응답 타입. 값은 모두 서버(server/app/scoring.py 등)가 계산한다.
import type { RubricItem } from './domain'

/** 서버가 주는 옛 수준(100점 환산 기준). 화면은 쓰지 않고 5점 척도 8구간(lib/scale5.ts)을 쓴다. */
export type Level = '우수' | '보통' | '보완 필요' | '-'

export interface EnteredItem {
  competency: string
  item: string
  score: number
  max: number
  ratio: number
}

export interface CompetencyStats {
  name: string
  sum: number
  max: number
  /** 입력된 항목 수 */
  n: number
  /** 전체 항목 수 */
  total: number
  pct: number | null
  level: Level
  items: EnteredItem[]
}

/** 점수 행 하나의 통계 */
export interface RowStats {
  /** 입력된 항목의 점수 합계 */
  sum: number
  /** 입력된 항목의 만점 합계 */
  max: number
  rubricMax: number
  missing: number
  total: number
  complete: boolean
  /** 입력분 기준 100점 환산 */
  pct: number | null
  avgOn5: number | null
  level: Level
  comps: CompetencyStats[]
  top: EnteredItem[]
  bottom: EnteredItem[]
  /** 이름·점수·배점이 같으면 같은 값. 피드백을 다시 만들지 판단할 때 쓴다. */
  hash: string
}

export interface RankEntry {
  id: string
  rank: number
  /** 공동 순위 여부 */
  tied: boolean
}

export interface InputIssue {
  level: 'error' | 'warn'
  text: string
}

/** POST /api/score */
export interface ScoreResult {
  rows: Record<string, RowStats>
  /** 개인만, 높은 순. 동점은 같은 순위 */
  ranking: RankEntry[]
  /** 순위에서 빠진 개인 행 id */
  excluded: string[]
  individualsMean: number | null
  overallPct: number | null
  /** 개인 행 id → 그 사람의 평가위원 평균 행 id */
  raterAvg: Record<string, string>
  issues: InputIssue[]
}

/** POST /api/rubric/extract */
export interface RubricDraft {
  rubric: { name: string; items: Omit<RubricItem, 'id'>[] }
  itemCount: number
  totalMax: number
  warnings: string[]
  source: string
}

/** GET /api/health. 키 값은 오지 않고 설정 여부(hasKey)만 온다. */
export interface Health {
  ok: boolean
  provider: string
  model: string | null
  hasKey: boolean
  /** 서버에 DB가 연결돼 있으면 true. 그때는 운영자 계정·작업 공간을 서버에 저장한다. */
  db?: boolean
  /** 운영자 등록: code = 등록 코드가 있어야 함, closed = 닫힘, open = 코드 없이(테스트용). 코드 값은 오지 않는다. */
  signup?: 'open' | 'code' | 'closed'
  /** 공동 작업 공간(서버 SHARED_WORKSPACE=1): 모든 운영자가 같은 고객사·프로젝트를 함께 본다. */
  shared?: boolean
}

/** /api/feedback 응답 (서버 feedback.py FeedbackResult). 대상자는 라벨("대상자 A")로만 오간다. */
export interface FeedbackResult {
  data: {
    /** 역량 이름 → 코멘트 문단 */
    competencies: Record<string, string>
    strengths: string
    development: string
    overall: string
    /** 2.5점 미만 역량의 자기개발 가이드 */
    guides?: Record<string, { actions?: string[]; tasks?: string[]; courses?: string[] }>
  }
  /** 모델 이름 = AI가 씀, local = 규칙 기반 문장(AI 키가 없거나 AI 응답을 못 씀. 그 이유는 warning) */
  source: string
  warning: string
}
