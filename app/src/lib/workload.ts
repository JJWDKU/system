import { commentKey, type EvaluationProject } from '../types/domain'
import { competenciesOf, unresolvedMissing } from './comments'

// 대시보드의 "처리할 일". 저장된 데이터만 세고 점수 합계·평균은 계산하지 않는다. (점수 규칙: 계산은 서버)
// 자기개발 가이드 대상(2.5점 미만)은 서버 점수가 있어야 알 수 있어서 여기서는 세지 않는다.

export type TaskLevel = 'block' | 'review' | 'todo' | 'done'

export interface Task {
  projectId: string
  /** 할 일 한 줄 */
  label: string
  /** 건수 (없으면 0) */
  count: number
  /** 갈 화면 */
  to: string
  /** block = 확정을 막는 것, review = 검토 대기, todo = 입력할 것, done = 끝남 */
  level: TaskLevel
  /** 프로젝트 마감일 (YYYY-MM-DD) */
  dueDate?: string
}

export interface ProjectLoad {
  people: number
  items: number
  /** 개인 행의 빈 칸 수 */
  blanks: number
  /** 대상자 × 역량 코멘트 칸 수 */
  commentSlots: number
  noComment: number
  drafts: number
  confirmed: number
  /** "근거 없음, 검토 필요"가 남은 코멘트 수 */
  missingEvidence: number
  /** 빈 점수 칸이 없는 대상자 수 */
  peopleScored: number
  /** 모든 역량 코멘트를 확정한 대상자 수 */
  peopleConfirmed: number
  tasks: Task[]
}

export function projectLoad(p: EvaluationProject): ProjectLoad {
  const people = p.rows.filter((r) => r.type === 'individual')
  const comps = competenciesOf(p.rubric)
  let blanks = 0
  let peopleScored = 0
  let peopleConfirmed = 0
  for (const r of people) {
    const missing = p.rubric.items.filter((it) => r.scores[it.id] == null).length
    blanks += missing
    if (!missing) peopleScored++
    if (comps.length && comps.every((c) => p.comments[commentKey(r.id, c)]?.status === 'confirmed')) peopleConfirmed++
  }

  let noComment = 0
  let drafts = 0
  let confirmed = 0
  let missingEvidence = 0
  for (const r of people)
    for (const c of comps) {
      const e = p.comments[commentKey(r.id, c)]
      if (!e) noComment++
      else if (e.status === 'confirmed') confirmed++
      else {
        drafts++
        if (unresolvedMissing(e) > 0) missingEvidence++
      }
    }

  const tasks: Task[] = []
  const add = (label: string, count: number, to: string, level: TaskLevel) => tasks.push({ projectId: p.id, label, count, to, level, dueDate: p.dueDate })
  if (!p.rubric.items.length) add('평가 기준 만들기', 0, '/criteria', 'todo')
  else if (!people.length) add('평가 데이터 넣기', 0, '/upload', 'todo')
  else {
    if (blanks) add('빈 점수 칸 확인', blanks, '/validation', 'todo')
    if (missingEvidence) add('근거 없음, 검토 필요', missingEvidence, '/comments', 'block')
    if (drafts - missingEvidence > 0) add('코멘트 검토·확정', drafts - missingEvidence, '/comments', 'review')
    if (noComment) add('코멘트 초안 가져오기·작성', noComment, '/comments', 'todo')
    if (!noComment && !drafts && confirmed) add('보고서 받기', 0, '/reports', 'done')
  }

  return {
    people: people.length,
    items: p.rubric.items.length,
    blanks,
    commentSlots: people.length * comps.length,
    noComment,
    drafts,
    confirmed,
    missingEvidence,
    peopleScored,
    peopleConfirmed,
    tasks,
  }
}

const ORDER: Record<TaskLevel, number> = { block: 0, review: 1, todo: 2, done: 3 }

const dueOrder = (d?: string) => d ?? '9999-12-31'

/** 모든 프로젝트의 할 일. 확정을 막는 것 → 검토 대기 → 입력할 것 → 끝난 것, 같은 분류 안에서는 마감이 가까운 순 */
export function allTasks(projects: EvaluationProject[]): Task[] {
  return projects
    .flatMap((p) => projectLoad(p).tasks)
    .sort((a, b) => ORDER[a.level] - ORDER[b.level] || dueOrder(a.dueDate).localeCompare(dueOrder(b.dueDate)) || b.count - a.count)
}

/** 마감까지 남은 날 (오늘 = 0, 지났으면 음수). 날짜는 YYYY-MM-DD */
export function daysLeft(due: string, today: string): number {
  return Math.round((Date.parse(`${due}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86400000)
}

/** D-day 글자와 급한 정도 */
export function dueBadge(due: string | undefined, today: string): { text: string; tone: 'over' | 'soon' | 'ok' } | null {
  if (!due) return null
  const n = daysLeft(due, today)
  if (n < 0) return { text: `${-n}일 지남`, tone: 'over' }
  if (n === 0) return { text: 'D-day', tone: 'soon' }
  return { text: `D-${n}`, tone: n <= 3 ? 'soon' : 'ok' }
}

export interface CheckItem {
  label: string
  ok: boolean
  /** 아직이면 얼마나 남았는지 */
  detail: string
  to: string
}

/** 마감 전 확인 목록. 저장된 데이터로 자동으로 체크한다. (벤치마킹: roothr 인사평가 도입 체크리스트) */
export function checklist(p: EvaluationProject): CheckItem[] {
  const l = projectLoad(p)
  return [
    { label: '평가 기준 만들기', ok: l.items > 0, detail: '평가 항목 없음', to: '/criteria' },
    { label: '평가 데이터 넣기', ok: l.people > 0, detail: '대상자 없음', to: '/upload' },
    { label: '빈 점수 칸 없애기', ok: l.people > 0 && l.blanks === 0, detail: l.people ? `빈 칸 ${l.blanks}개` : '데이터 없음', to: '/validation' },
    { label: '근거 없음 해결', ok: l.drafts + l.confirmed > 0 && l.missingEvidence === 0, detail: l.missingEvidence ? `${l.missingEvidence}건 남음` : '코멘트 없음', to: '/comments' },
    { label: '코멘트 모두 확정', ok: l.commentSlots > 0 && l.confirmed === l.commentSlots, detail: `${l.confirmed}/${l.commentSlots} 확정`, to: '/comments' },
  ]
}
