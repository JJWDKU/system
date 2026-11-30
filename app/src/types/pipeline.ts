// AI 파트(엄지혜 ai_work, 전성재 rubric_pipeline)가 만드는 결과 파일의 모양.
// 파일의 키가 한글이라 타입도 파일 그대로 한글 키를 쓴다.
// 서버를 추후 OpenRouter로 연결할 예정이라, 그 전까지는 이 파일들을 화면에서 직접 가져온다. 파일은 브라우저 안에서만 읽고 서버로 보내지 않는다.

export type PipelineStatus = 'ok' | 'warning'

/** rubric_pipeline/run.py → review.json: 엑셀 하위요소 ↔ 평가표(PDF) 기준 연결 결과 */
export interface LinkReviewItem {
  역량: string
  하위요소: string
  pdf_역량: string | null
  pdf_하위요소: string | null
  pdf_묶음: string | null
  /** PDF 기준을 찾은 칸 번호 (쪽-표-줄) */
  출처: string[]
  /** 이름 일치 / 별칭 사전 / 남은 하나끼리 연결 / AI. 못 찾았으면 null */
  연결방법: string | null
  상태: PipelineStatus
  경고: string[]
}

/** 사람이 고친 연결: 평가표(PDF)의 어느 기준과 잇는지. 셋 다 null이면 "평가표에 없음" */
export interface LinkFix {
  pdf_역량: string | null
  pdf_하위요소: string | null
  pdf_묶음: string | null
  by: string
  at: string
}

export interface LinkReviewTask {
  과제: string
  pdf: string
  요약: { ok: number; warning: number }
  개수_검사: { 엑셀_하위요소: number; pdf_기준묶음: number; pdf_요약표: number; 일치: boolean }
  쓰이지_않은_pdf묶음: { id: string; 하위요소: string }[]
  항목: LinkReviewItem[]
}

export interface LinkReview {
  고객사: string
  과제들: LinkReviewTask[]
}

/** ai_work/preprocess.py → preprocess_review.json: 평가결과 엑셀 전처리에서 찾은 문제 */
export interface PreprocessIssue {
  /** 누락 / 형식 오류 / 평가자 엄격도 차이 / 이름 불일치 의심 / 참고 */
  유형: string
  위치: string
  사유: string
}

/** ai_work/analyze.py → analysis_<과제>.json: 평가자 점수와 AI가 근거만 보고 판단한 수준의 비교 */
export interface EvidenceQuote {
  /** (+) 강점, (-) 부족한 점 */
  구분: string
  원문: string
}

export interface AnalysisResult {
  대상자: string
  평가자: string
  역량: string
  하위요소: string
  평가자_점수: number | null
  /** AI가 근거와 기준만 보고 판단한 수준 (1~5, 0.5 단위). 판단하지 못했으면 null */
  AI_판단: number | null
  가까운_기준: string | null
  판단_이유: string | null
  근거_인용: EvidenceQuote[]
  확신도: number | null
  사유: string[]
  상태: PipelineStatus
}

export interface AnalysisFile {
  과제: string
  모델: string
  results: AnalysisResult[]
  건너뜀: string[]
}

// ── 코멘트 초안·자기개발 가이드 파일 (제안 형식) ─────────────────────────
// 고객 확정 코멘트 규칙(전성재 docs/comment_rules.md)을 화면에서 검토하려면 문장마다 출처 번호,
// 반영하지 않은 근거, 근거 없음 표시가 필요하다. 아직 AI 파트가 이 파일을 만들지 않으므로,
// 화면이 읽을 형식을 이렇게 제안한다. AI 파트와 맞춘 뒤 확정한다. (README 논의 목록 참고)

export interface CommentDraftSentence {
  내용: string
  /** 출처 번호. 예: "CP+1", "BEI−2", "기준: 실행전략 제시 5점" */
  출처: string[]
}

export interface CommentDraftParagraph {
  /** 수준 / 강점 / 보완·발전 */
  구분: string
  문장: CommentDraftSentence[]
}

export interface CommentDraftUnused {
  출처: string
  /** + 강점, - 부족한 점 */
  구분: string
  원문: string
  사유: string
}

export interface CommentDraftCompetency {
  역량: string
  단락: CommentDraftParagraph[]
  /** AI가 쓰지 않은 평가자 근거 */
  반영_안_된_근거: CommentDraftUnused[]
  /** 평가자가 근거를 쓰지 않아 AI가 채우지 않은 곳. 예: "BEI 평가자 2: 근거 없음" */
  근거_없음: string[]
}

export interface CommentDraftPerson {
  대상자: string
  역량별: CommentDraftCompetency[]
}

export interface CommentDraftFile {
  대상자별: CommentDraftPerson[]
}

export interface GuideDraftItem {
  역량: string
  역량_정의: string
  실천_행동: string[]
  현업_적용_과제: string[]
}

export interface GuideDraftPerson {
  대상자: string
  가이드: GuideDraftItem[]
}

export interface GuideDraftFile {
  대상자별: GuideDraftPerson[]
}

/** 프로젝트에 붙여 두는 AI 파트 결과. 이 브라우저(localStorage)에만 저장한다. */
export interface PipelineData {
  linkReview?: LinkReview
  /** 화면에서 "고객사 확인함"으로 표시한 연결. 키는 linkKey() */
  confirmedLinks?: Record<string, boolean>
  preprocessReview?: PreprocessIssue[]
  /** 과제 → 점수-근거 검증 결과 */
  analyses?: Record<string, AnalysisFile>
  /** 기준 연결 확인에서 사람이 "검토함"으로 표시한 연결. 키는 linkKey() */
  linkChecked?: Record<string, { by: string; at: string }>
  /** 기준 연결 확인에서 사람이 고친 연결 (연결 도구 결과 대신 보여 준다). 키는 linkKey() */
  linkFixes?: Record<string, LinkFix>
  /** 점수-근거 검증에서 사람이 "검토함"으로 표시한 항목. 키는 analysisKey() */
  scoreChecked?: Record<string, { by: string; at: string }>
}
