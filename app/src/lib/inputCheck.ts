// 입력 검증·점수-근거 검증에서 "바로가기"와 "수정하기"에 쓰는 위치 찾기.
// 검증 자체(오류·경고 판단과 건수)는 서버(/api/score의 issues)가 한다. 서버 문장에는 어느 행·칸인지가 없어서,
// 같은 규칙으로 평가 기록에서 문제 칸의 위치만 찾는다. 점수 합계·평균은 계산하지 않는다.
// TODO(서버 연결 후): 서버 issues에 행 id·항목 id가 들어오면 이 파일 대신 그 값을 쓴다.
import type { AnalysisResult } from '../types/pipeline'
import type { Rubric, ScoreRow } from '../types/domain'
import { isNum } from './scoreRules'

export type ProblemKind = 'name-empty' | 'name-dup' | 'over' | 'missing' | 'target'

export interface InputProblem {
  /** 목록에서 같은 문제를 알아보는 키 */
  key: string
  kind: ProblemKind
  level: 'error' | 'warn'
  rowId: string
  /** 문제가 있는 평가 항목 (점수 칸). 이름 문제는 빈 배열 */
  itemIds: string[]
  text: string
}

const fmt = (v: number) => String(Math.round(v * 100) / 100)

/** 평가 기록에서 문제 칸의 위치를 찾는다. 순서: 오류(이름 → 배점 초과) → 경고(미입력 → 대상자 불일치) */
export function inputProblems(rubric: Rubric, rows: readonly ScoreRow[]): InputProblem[] {
  const errors: InputProblem[] = []
  const warns: InputProblem[] = []
  const count = new Map<string, number>()
  for (const r of rows) if (r.type === 'individual' && r.name.trim()) count.set(r.name.trim(), (count.get(r.name.trim()) ?? 0) + 1)
  const people = new Set(count.keys())

  rows.forEach((r, i) => {
    const label = r.name.trim() || `${i + 1}번째 행`
    if (!r.name.trim()) errors.push({ key: `name-empty|${r.id}`, kind: 'name-empty', level: 'error', rowId: r.id, itemIds: [], text: `${label}: 이름이 비어 있습니다.` })
    else if (r.type === 'individual' && (count.get(r.name.trim()) ?? 0) > 1)
      errors.push({ key: `name-dup|${r.id}`, kind: 'name-dup', level: 'error', rowId: r.id, itemIds: [], text: `"${r.name.trim()}" 이름이 중복됩니다.` })

    for (const it of rubric.items) {
      const v = r.scores[it.id]
      if (isNum(v) && (v < 0 || v > it.max))
        errors.push({ key: `over|${r.id}|${it.id}`, kind: 'over', level: 'error', rowId: r.id, itemIds: [it.id], text: `${label}: "${it.name}" 점수 ${fmt(v)}가 배점(0~${fmt(it.max)})을 벗어납니다.` })
    }

    if (r.type === 'individual') {
      const blank = rubric.items.filter((it) => !isNum(r.scores[it.id])).map((it) => it.id)
      if (blank.length) warns.push({ key: `missing|${r.id}`, kind: 'missing', level: 'warn', rowId: r.id, itemIds: blank, text: `${label}: ${blank.length}개 항목 미입력` })
    }
    if (r.type === 'rater_avg' && r.target && !people.has(r.target))
      warns.push({ key: `target|${r.id}`, kind: 'target', level: 'warn', rowId: r.id, itemIds: [], text: `"${label}"에 해당하는 대상자 "${r.target}"가 없습니다. (이름 불일치?)` })
  })
  return [...errors, ...warns]
}

/** 역량·하위요소 이름으로 평가 기준(평가표) 항목을 찾는다. 하위요소가 여러 역량에 있으면 역량까지 맞는 것 */
export function rubricItemFor(rubric: Rubric, r: { 역량: string; 하위요소: string }): string | null {
  const same = rubric.items.filter((it) => it.name.trim() === r.하위요소.trim())
  const item = same.find((it) => it.competency.trim() === r.역량.trim()) ?? (same.length === 1 ? same[0] : undefined)
  return item?.id ?? null
}

/** 점수-근거 검증 항목이 가리키는 평가 기록 칸: 대상자 이름이 같은 개인 행 + 하위요소 이름이 같은 평가 항목 */
export function cellFor(rubric: Rubric, rows: readonly ScoreRow[], r: Pick<AnalysisResult, '대상자' | '역량' | '하위요소'>): { rowId: string; itemId: string | null } | null {
  const row = rows.find((x) => x.type === 'individual' && x.name.trim() === r.대상자.trim())
  if (!row) return null
  return { rowId: row.id, itemId: rubricItemFor(rubric, r) }
}
