import { describe, expect, it } from 'vitest'
import type { CompetencyStats, EnteredItem, RowStats } from '../types/api'
import { commentKey, type CommentEntry, type GuideEntry, type Rubric, type ScoreRow } from '../types/domain'
import { buildReportModel, chunk, planSlides } from './reportModel'

// 테스트용 가짜 서버 값
const item = (competency: string, name: string, score: number): EnteredItem => ({ competency, item: name, score, max: 5, ratio: score / 5 })
const comp = (name: string, scores: [string, number][]): CompetencyStats => {
  const items = scores.map(([n, s]) => item(name, n, s))
  const sum = items.reduce((a, e) => a + e.score, 0)
  return { name, sum, max: items.length * 5, n: items.length, total: items.length, pct: (sum / (items.length * 5)) * 100, level: '보통', items }
}
const stats = (comps: CompetencyStats[]): RowStats => ({
  sum: 0, max: 0, rubricMax: 0, missing: 0, total: 0, complete: true, pct: 0, avgOn5: 3, level: '보통', comps, top: [], bottom: [], hash: 'h',
})
const rubric: Rubric = {
  name: 'r', bei: false,
  items: ['의사소통', '문제해결', '협업', '리더십'].map((c, i) => ({ id: `i${i}`, competency: c, name: `${c} 항목`, max: 5 })),
}
const row: ScoreRow = { id: 'r1', name: '대상자 A', type: 'individual', scores: {} }
const comps = [
  comp('의사소통', [['경청', 4.5], ['양방향 소통', 4], ['명확한 자기표현', 4.5], ['요약', 3.5]]),
  comp('문제해결', [['문제 파악', 3], ['대안 비교', 3.5]]),
  comp('협업', [['정보 공유', 2], ['갈등 조정', 2.5]]),
  comp('리더십', [['목표 제시', 1.5], ['동기부여', 2]]),
]
const confirmed = (text: string): CommentEntry => ({
  paragraphs: [
    { kind: '수준', sentences: [{ text: '의사소통 역량은 우수한 수준으로 나타났습니다.', sources: [] }] },
    { kind: '강점', sentences: [{ text, sources: ['CP+1'] }, { text: '   ', sources: [] }] },
  ],
  unused: [], missing: [], status: 'confirmed', origin: 'file',
})
const build = (over: object = {}) =>
  buildReportModel({ companyName: '고객사', projectTitle: '프로젝트', rubric, row, stats: stats(comps), comments: {}, guides: {}, ...over })

describe('보고서 내용 구성', () => {
  it('역량마다 5점 점수와 수준이 붙고, 육각 그래프 값이 같은 순서로 만들어진다', () => {
    const m = build()
    expect(m.competencies.map((c) => [c.name, c.score, c.grade?.label])).toEqual([
      ['의사소통', 4.13, '우수'],
      ['문제해결', 3.25, '보통'],
      ['협업', 2.25, '보완 필요'],
      ['리더십', 1.75, '개발 필요'],
    ])
    expect(m.radar.labels).toEqual(['의사소통', '문제해결', '협업', '리더십'])
    expect(m.radar.values).toEqual([4.13, 3.25, 2.25, 1.75])
  })

  it('전체 평균 행이 있으면 역량마다 전체 평균(5점 척도)이 붙고, 없으면 본인 점수만 낸다', () => {
    const avgComps = comps.map((c, i) => ({ ...c, sum: c.max * (0.5 + i * 0.1) })) // 2.50, 3.00, 3.50, 4.00
    const m = build({ overallStats: stats(avgComps) })
    expect(m.hasAverage).toBe(true)
    expect(m.competencies.map((c) => c.average)).toEqual([2.5, 3, 3.5, 4])
    const none = build()
    expect(none.hasAverage).toBe(false)
    expect(none.competencies.every((c) => c.average === null)).toBe(true)
    // 전체 평균에 없는 역량은 null (0점으로 만들지 않는다)
    const partial = build({ overallStats: stats(avgComps.slice(0, 2)) })
    expect(partial.competencies.map((c) => c.average)).toEqual([2.5, 3, null, null])
  })

  it('가장 높은 강점 부문, 그 부문에서 점수가 높은 하위요소, 강점 문장과 출처를 근거로 낸다', () => {
    const m = build({ comments: { [commentKey('r1', '의사소통')]: confirmed('질문의 의도를 정확히 파악하였습니다.') } })
    expect(m.strength).toMatchObject({ names: ['의사소통'], score: 4.13 })
    expect(m.strength?.grade.label).toBe('우수')
    expect(m.strength?.topItems.map((t) => [t.name, t.score])).toEqual([['경청', 4.5], ['명확한 자기표현', 4.5], ['양방향 소통', 4]])
    expect(m.strength?.sentences).toEqual([{ text: '질문의 의도를 정확히 파악하였습니다.', sources: ['CP+1'] }])
  })

  it('코멘트가 없으면 강점 근거는 하위요소 점수만 보여 준다', () => {
    const m = build()
    expect(m.strength?.sentences).toEqual([])
    expect(m.strength?.topItems).toHaveLength(3)
  })

  it('가장 높은 점수가 같은 역량이 여럿이면 모두 강점으로 적는다', () => {
    const tie = [comp('의사소통', [['경청', 4]]), comp('문제해결', [['문제 파악', 4]]), comp('협업', [['정보 공유', 3]])]
    const m = build({ stats: stats(tie) })
    expect(m.strength?.names).toEqual(['의사소통', '문제해결'])
  })

  it('2.5점 미만 역량만 자기개발 가이드 대상이고, 확정되지 않은 코멘트를 알려 준다', () => {
    const guide: GuideEntry = { definition: '정의', actions: ['행동'], tasks: ['과제'], origin: 'manual' }
    const m = build({ guides: { [commentKey('r1', '협업')]: guide }, comments: { [commentKey('r1', '의사소통')]: confirmed('x') } })
    expect(m.guides.map((g) => [g.competency, g.guide ? '있음' : '없음'])).toEqual([['협업', '있음'], ['리더십', '없음']])
    expect(m.unconfirmed).toEqual(['문제해결', '협업', '리더십'])
  })

  it('점수가 있는 역량이 없으면 강점 근거는 없다', () => {
    const none = [{ ...comp('의사소통', []), sum: 0, max: 0, pct: null }]
    expect(build({ stats: stats(none) }).strength).toBeNull()
  })

  it('쪽 구성은 종합 1쪽, 역량 코멘트 쪽당 2개, 자기개발 가이드 쪽당 3개다', () => {
    expect(chunk([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]])
    const plan = planSlides(build())
    expect(plan.map((p) => p.kind)).toEqual(['summary', 'comments', 'comments', 'guide'])
    expect(planSlides(build({ stats: stats([comps[0]]) })).map((p) => p.kind)).toEqual(['summary', 'comments'])
  })
})
