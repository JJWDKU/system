// 화면에서 쓰는 도메인 타입.
// 평가표(Rubric)와 점수 행(ScoreRow)은 백엔드(eval-board server/app/schemas.py)와 같은 모양이다.
import type { PipelineData } from './pipeline'

/** 고객사. 평가 프로젝트와 데이터는 고객사 단위로 나뉜다. */
export interface Company {
  id: string
  name: string
  createdAt: string
  /** 등록한 운영자 이름 (대시보드 최근 고객사에 보인다). 예전 데이터에는 없다. */
  createdBy?: string
}

/** 진단 대상 범위. 팀장급은 부하육성, 임원급은 조직 차원의 인재육성을 본다. */
export type TargetLevel = '팀장급' | '임원급'

export interface RubricItem {
  id: string
  competency: string
  name: string
  /** 배점(만점). 0보다 커야 한다. */
  max: number
}

/** 평가표. 직접 입력하거나 PDF·Word 평가표를 올려 AI 초안을 받아 만든다. */
export interface Rubric {
  name: string
  /** BEI(행동사건면접) 평가 포함 여부 */
  bei: boolean
  items: RubricItem[]
}

/** individual = 개인, rater_avg = 평가위원 평균, overall_avg = 전체 평균 */
export type RowType = 'individual' | 'rater_avg' | 'overall_avg'

export const ROW_TYPE_LABEL: Record<RowType, string> = {
  individual: '개인',
  rater_avg: '평가위원 평균',
  overall_avg: '전체 평균',
}

/** 평가 기록 한 행. 미입력은 null 또는 키 없음이다. 0은 "0점을 줬다"는 뜻이라 미입력과 다르다. */
export interface ScoreRow {
  id: string
  name: string
  type: RowType
  /** 평가위원 평균 행이 가리키는 대상자 이름 */
  target?: string | null
  scores: Record<string, number | null>
}

/** 코멘트의 한 문장. sources는 근거 출처 번호 (예: "CP+1", "BEI−2", "기준: 실행전략 제시 5점") */
export interface CommentSentence {
  text: string
  sources: string[]
}

/** 고객 확정 구성: 수준 → 강점 → 보완·발전 (3문단) */
export type ParagraphKind = '수준' | '강점' | '보완·발전'

export interface CommentParagraph {
  kind: ParagraphKind
  sentences: CommentSentence[]
}

/** AI가 쓰지 않은(반영하지 않은) 평가자 근거. 검토 화면에 보여 준다. */
export interface UnusedEvidence {
  source: string
  sign: '+' | '-'
  text: string
  reason: string
}

/** 평가자가 근거를 쓰지 않아 AI가 채우지 않은 곳. 컨설턴트가 근거를 추가하고 resolved로 표시해야 확정할 수 있다. */
export interface MissingEvidence {
  note: string
  resolved: boolean
}

export type CommentStatus = 'draft' | 'confirmed'

/** 대상자 × 역량 코멘트 한 개. 고객사 담당자가 검수한 뒤 확정한다. */
export interface CommentEntry {
  paragraphs: CommentParagraph[]
  unused: UnusedEvidence[]
  missing: MissingEvidence[]
  status: CommentStatus
  confirmedAt?: number
  /** file = AI 파트가 만든 초안 파일, ai = 이 화면에서 서버 AI로 만든 초안, manual = 직접 작성 */
  origin: 'file' | 'ai' | 'manual'
}

/** 자기개발 가이드 (2.5점 미만 역량): 실천 행동 + 현업 적용 과제 */
export interface GuideEntry {
  definition: string
  actions: string[]
  tasks: string[]
  origin: 'file' | 'ai' | 'manual'
}

/** 미입력이 있는 대상자의 순위 처리 방식. convert = 입력분 기준 환산, exclude = 순위에서 제외 */
export type RankPolicy = 'convert' | 'exclude'

/** 코멘트·가이드의 키: 대상자 행 id와 역량 이름 */
export const commentKey = (rowId: string, competency: string) => `${rowId}|${competency}`

/** 평가 프로젝트. 고객사 한 곳의 한 차례 평가. */
export interface EvaluationProject {
  id: string
  companyId: string
  title: string
  targetLevel: TargetLevel
  rubric: Rubric
  rows: ScoreRow[]
  /** 코멘트. 키는 commentKey(대상자 행 id, 역량 이름) */
  comments: Record<string, CommentEntry>
  /** 자기개발 가이드. 키는 commentKey(대상자 행 id, 역량 이름) */
  guides: Record<string, GuideEntry>
  rankPolicy: RankPolicy
  /** AI 파트 결과 파일에서 가져온 것 (기준 연결, 전처리, 점수-근거 검증) */
  pipeline: PipelineData
  createdAt: string
  /** 평가 시작일 (YYYY-MM-DD). 시작 화면에서 마감일과 함께 정한다. */
  startDate?: string
  /** 프로젝트를 등록한 운영자 이름. 예전 데이터에는 없다. */
  createdBy?: string
  /** 마감일 (YYYY-MM-DD). 대시보드에 D-day로 보이고, 처리할 일을 마감 가까운 순으로 정렬한다. */
  dueDate?: string
  /** 마지막으로 고친 시각(ms)과 운영자 이름 */
  updatedAt?: number
  updatedBy?: string
}

export type ProjectStatus = '기준 설정' | '데이터 입력' | '코멘트 검토' | '리포트 완료'
