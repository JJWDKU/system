// 점수 표시: 5점 척도와 8개 수준 구간. 고객(fn이노에듀)이 2026-11-06 회신으로 확정한 양식이다.
// 100점 환산은 쓰지 않는다. 구간·문구·색을 바꿀 때는 이 파일 한 곳만 고친다.
//
// TODO(서버 연결 후): 서버(/api/score)가 역량별 5점 점수와 수준을 직접 주면 compScore5·pctToScore5 대신 그 값을 쓴다.
// 지금 서버는 100점 환산(pct)과 우수·보통·보완 필요(level)만 줘서, 화면은 서버가 준 합계(sum/max)를 5점으로 맞춰 쓴다.

export type GradeId = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8

export interface Grade {
  id: GradeId
  /** 배지·표에 쓰는 짧은 말 */
  label: string
  /** 첫 문장 끝부분: "○○ 역량은 {tail}" */
  tail: string
  min: number
  max: number
}

/** 낮은 수준 → 높은 수준. 경계는 소수 둘째 자리로 반올림한 뒤 비교한다. */
export const GRADES: Grade[] = [
  { id: 1, label: '시급한 개발 필요', tail: '시급한 개발이 필요한 것으로 나타났습니다.', min: 1.0, max: 1.5 },
  { id: 2, label: '개발 필요', tail: '개발이 필요한 것으로 나타났습니다.', min: 1.51, max: 2.0 },
  { id: 3, label: '보완 필요', tail: '보완이 필요한 수준으로 나타났습니다.', min: 2.01, max: 2.5 },
  { id: 4, label: '다소 보완 필요', tail: '다소 보완이 필요한 수준으로 나타났습니다.', min: 2.51, max: 2.99 },
  { id: 5, label: '보통', tail: '보통 수준으로 나타났습니다.', min: 3.0, max: 3.5 },
  { id: 6, label: '보통을 약간 상회', tail: '보통을 약간 상회하는 수준으로 나타났습니다.', min: 3.51, max: 3.75 },
  { id: 7, label: '보통을 상회', tail: '보통을 상회하는 수준으로 나타났습니다.', min: 3.76, max: 3.99 },
  { id: 8, label: '우수', tail: '우수한 수준으로 나타났습니다.', min: 4.0, max: 5.0 },
]

/**
 * 수준 색. 비슷한 수준끼리 같은 색 계열에서 명암만 달리한다.
 * 파랑(좋음 3단계) → 회색(보통) → 노랑·주황·빨강(보완 4단계). 글자색/배경색 대비는 모두 4.5:1 이상.
 * styles/tokens.css의 --color-grade-N, --color-grade-N-soft와 같은 값이다. (scale5.test.ts가 일치를 확인한다)
 */
export const GRADE_COLORS: Record<GradeId, { text: string; soft: string }> = {
  8: { text: '#0b4a9e', soft: '#d4e4f8' },
  7: { text: '#0b62b3', soft: '#d9eafa' },
  6: { text: '#0a6a90', soft: '#d8eff8' },
  5: { text: '#4b5762', soft: '#e6eaee' },
  4: { text: '#8a5a00', soft: '#fbefd0' },
  3: { text: '#9c470a', soft: '#fde2cd' },
  2: { text: '#ad2f28', soft: '#fad8d4' },
  1: { text: '#8c1224', soft: '#f4c3ca' },
}

/** 소수 둘째 자리 반올림(0.5는 올림). 2.995 → 3.00 이 되도록 부동소수 오차를 보정한다. */
export const round2 = (n: number) => Math.floor(n * 100 + 0.5 + 1e-9) / 100

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)

/** 5점 점수의 수준. 1~5 범위 밖이거나 점수가 없으면 null */
export function gradeOf(score: number | null | undefined): Grade | null {
  if (!isNum(score)) return null
  const s = round2(score)
  return GRADES.find((g) => s >= g.min && s <= g.max) ?? null
}

/** 역량 코멘트의 첫 문장. 예: "의사소통 역량은 우수한 수준으로 나타났습니다." */
export function levelSentence(competency: string, score: number | null | undefined): string {
  const g = gradeOf(score)
  return g ? `${competency} 역량은 ${g.tail}` : ''
}

/** 서버가 준 역량 합계(입력분 점수 합 / 입력분 만점 합)를 5점 척도로 맞춘다. */
export const compScore5 = (c: { sum: number; max: number }) => (c.max > 0 ? round2((c.sum / c.max) * 5) : null)

/** 서버의 100점 환산 값을 5점 척도로 맞춘다. (평균선 등 서버가 100점 값만 주는 곳에 쓴다) */
export const pctToScore5 = (pct: number | null | undefined) => (isNum(pct) ? round2((pct / 100) * 5) : null)

/** 자기개발 가이드 대상: 2.5점 미만 역량 (2.50은 대상이 아니다) */
export const GUIDE_BELOW = 2.5
export const needsGuide = (score: number | null | undefined) => isNum(score) && round2(score) < GUIDE_BELOW

/** 5점 점수 표시 (소수 둘째 자리). 수준 구간과 같은 반올림을 쓴다. 점수가 없으면 – */
export const showScore5 = (score: number | null | undefined) => (isNum(score) ? round2(score).toFixed(2) : '–')
