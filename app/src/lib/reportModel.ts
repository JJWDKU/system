// 보고서(PPT) 한 명분의 내용. 화면 미리보기와 PPT 파일이 같은 내용을 쓰도록 여기서 한 번만 만든다.
// 점수·평균은 서버 값, 수준은 lib/scale5.ts, 코멘트·가이드는 사람이 확정한 글이다. 순위는 보고서에 넣지 않는다.
import type { EnteredItem, RowStats } from '../types/api'
import { commentKey, type CommentEntry, type CommentSentence, type GuideEntry, type Rubric, type ScoreRow } from '../types/domain'
import { competenciesOf } from './comments'
import { compScore5, gradeOf, needsGuide, type Grade } from './scale5'

export interface ReportCompetency {
  name: string
  score: number | null
  grade: Grade | null
  /** 전체 평균 행의 같은 역량 점수 (5점 척도). 전체 평균 행이 없으면 null */
  average: number | null
  items: EnteredItem[]
  comment?: CommentEntry
}

/** 가장 높은 강점 부문과 그 근거 */
export interface StrengthBasis {
  /** 점수가 가장 높은 역량 (동점이면 모두) */
  names: string[]
  score: number
  grade: Grade
  /** 첫 번째 강점 역량에서 점수 비율이 높은 하위요소 (최대 3개) */
  topItems: { name: string; score: number; max: number }[]
  /** 코멘트의 강점 문단 문장과 출처 번호. 코멘트가 없으면 빈 목록 */
  sentences: CommentSentence[]
}

export interface ReportGuide {
  competency: string
  score: number | null
  guide?: GuideEntry
}

export interface ReportModel {
  companyName: string
  projectTitle: string
  personName: string
  competencies: ReportCompetency[]
  /** 전체 평균 행이 있어 역량별 전체 평균을 막대그래프에 함께 보일 수 있는지 */
  hasAverage: boolean
  radar: { labels: string[]; values: (number | null)[] }
  /** 점수가 있는 역량이 하나도 없으면 null */
  strength: StrengthBasis | null
  /** 2.5점 미만 역량의 자기개발 가이드 */
  guides: ReportGuide[]
  /** 확정되지 않은 역량 코멘트 */
  unconfirmed: string[]
}

export interface ReportInput {
  companyName: string
  projectTitle: string
  rubric: Rubric
  row: ScoreRow
  stats: RowStats
  /** 전체 평균 행의 서버 계산 값. 없으면 막대그래프에는 본인 점수만 나온다 */
  overallStats?: RowStats | null
  comments: Record<string, CommentEntry>
  guides: Record<string, GuideEntry>
}

export function buildReportModel(input: ReportInput): ReportModel {
  const { row, stats, rubric } = input
  const order = competenciesOf(rubric)
  const byName = new Map(stats.comps.map((c) => [c.name, c]))
  const avgByName = new Map((input.overallStats?.comps ?? []).map((c) => [c.name, c]))
  const names = [...order.filter((n) => byName.has(n)), ...stats.comps.map((c) => c.name).filter((n) => !order.includes(n))]

  const competencies: ReportCompetency[] = names.map((name) => {
    const c = byName.get(name)!
    const score = compScore5(c)
    const avg = avgByName.get(name)
    return { name, score, grade: gradeOf(score), average: avg ? compScore5(avg) : null, items: c.items, comment: input.comments[commentKey(row.id, name)] }
  })

  const scored = competencies.filter((c): c is ReportCompetency & { score: number; grade: Grade } => c.score !== null && c.grade !== null)
  let strength: StrengthBasis | null = null
  if (scored.length) {
    const best = Math.max(...scored.map((c) => c.score))
    const tops = scored.filter((c) => c.score === best)
    const first = tops[0]
    const topItems = [...first.items]
      .sort((a, b) => b.ratio - a.ratio)
      .slice(0, 3)
      .map((e) => ({ name: e.item, score: e.score, max: e.max }))
    const sentences = first.comment?.paragraphs.filter((p) => p.kind === '강점').flatMap((p) => p.sentences.filter((s) => s.text.trim())) ?? []
    strength = { names: tops.map((c) => c.name), score: best, grade: first.grade, topItems, sentences }
  }

  return {
    companyName: input.companyName,
    projectTitle: input.projectTitle,
    personName: row.name,
    competencies,
    hasAverage: competencies.some((c) => c.average !== null),
    radar: { labels: competencies.map((c) => c.name), values: competencies.map((c) => c.score) },
    strength,
    guides: competencies.filter((c) => needsGuide(c.score)).map((c) => ({ competency: c.name, score: c.score, guide: input.guides[commentKey(row.id, c.name)] })),
    unconfirmed: competencies.filter((c) => c.comment?.status !== 'confirmed').map((c) => c.name),
  }
}

export const chunk = <T,>(list: T[], size: number): T[][] => Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, i * size + size))

/** 쪽 구성: 종합 1쪽 → 역량 코멘트(쪽당 2개) → 자기개발 가이드(쪽당 3개, 별도 페이지) */
export type SlidePlan = { kind: 'summary' } | { kind: 'comments'; items: ReportCompetency[] } | { kind: 'guide'; items: ReportGuide[] }

export const COMMENTS_PER_SLIDE = 2
export const GUIDES_PER_SLIDE = 3

export function planSlides(model: ReportModel): SlidePlan[] {
  return [
    { kind: 'summary' },
    ...chunk(model.competencies, COMMENTS_PER_SLIDE).map((items): SlidePlan => ({ kind: 'comments', items })),
    ...chunk(model.guides, GUIDES_PER_SLIDE).map((items): SlidePlan => ({ kind: 'guide', items })),
  ]
}
