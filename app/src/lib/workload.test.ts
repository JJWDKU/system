import { describe, expect, it } from 'vitest'
import { commentKey, type CommentEntry, type EvaluationProject } from '../types/domain'
import { allTasks, checklist, daysLeft, dueBadge, projectLoad } from './workload'

const base = (over: Partial<EvaluationProject> = {}): EvaluationProject => ({
  id: 'p1',
  companyId: 'c1',
  title: '테스트 프로젝트',
  targetLevel: '팀장급',
  rubric: { name: '평가표', bei: false, items: [] },
  rows: [],
  comments: {},
  guides: {},
  rankPolicy: 'convert',
  pipeline: {},
  createdAt: '2026-11-08',
  ...over,
})

const entry = (status: CommentEntry['status'], missing = false): CommentEntry => ({
  paragraphs: [],
  unused: [],
  missing: missing ? [{ note: '근거 없음', resolved: false }] : [],
  status,
  origin: 'manual',
})

const rubric = {
  name: '평가표',
  bei: false,
  items: [
    { id: 'i1', competency: '의사소통', name: '경청', max: 5 },
    { id: 'i2', competency: '변화혁신', name: '민감성', max: 5 },
  ],
}

describe('처리할 일', () => {
  it('기준이 없으면 기준 만들기, 데이터가 없으면 데이터 넣기만 보인다', () => {
    expect(projectLoad(base()).tasks.map((t) => t.label)).toEqual(['평가 기준 만들기'])
    expect(projectLoad(base({ rubric })).tasks.map((t) => t.label)).toEqual(['평가 데이터 넣기'])
  })

  it('빈 칸·근거 없음·검토 대기·코멘트 없음을 센다 (평균 행은 빼고)', () => {
    const p = base({
      rubric,
      rows: [
        { id: 'a', name: '대상자 A', type: 'individual', scores: { i1: 4, i2: null } },
        { id: 'b', name: '대상자 B', type: 'individual', scores: { i1: 3, i2: 3 } },
        { id: 'avg', name: '전체 평균', type: 'overall_avg', scores: {} },
      ],
      comments: {
        [commentKey('a', '의사소통')]: entry('draft', true),
        [commentKey('a', '변화혁신')]: entry('draft'),
        [commentKey('b', '의사소통')]: entry('confirmed'),
      },
    })
    const load = projectLoad(p)
    expect(load).toMatchObject({ people: 2, blanks: 1, commentSlots: 4, noComment: 1, drafts: 2, confirmed: 1, missingEvidence: 1 })
    expect(load.tasks.map((t) => [t.label, t.count])).toEqual([
      ['빈 점수 칸 확인', 1],
      ['근거 없음, 검토 필요', 1],
      ['코멘트 검토·확정', 1],
      ['코멘트 초안 가져오기·작성', 1],
    ])
  })

  it('모든 코멘트가 확정되면 보고서 받기, 정렬은 확정을 막는 일이 먼저', () => {
    const done = base({
      id: 'done',
      rubric: { ...rubric, items: [rubric.items[0]] },
      rows: [{ id: 'a', name: '대상자 A', type: 'individual', scores: { i1: 4 } }],
      comments: { [commentKey('a', '의사소통')]: entry('confirmed') },
    })
    const blocked = base({
      id: 'blocked',
      rubric: { ...rubric, items: [rubric.items[0]] },
      rows: [{ id: 'a', name: '대상자 A', type: 'individual', scores: { i1: 4 } }],
      comments: { [commentKey('a', '의사소통')]: entry('draft', true) },
    })
    expect(projectLoad(done).tasks.map((t) => t.label)).toEqual(['보고서 받기'])
    expect(allTasks([done, blocked]).map((t) => t.level)).toEqual(['block', 'done'])
  })
})

describe('마감일과 마감 전 확인', () => {
  it('D-day를 센다', () => {
    expect(daysLeft('2026-11-12', '2026-11-09')).toBe(3)
    expect(dueBadge('2026-11-12', '2026-11-09')).toEqual({ text: 'D-3', tone: 'soon' })
    expect(dueBadge('2026-11-09', '2026-11-09')).toEqual({ text: 'D-day', tone: 'soon' })
    expect(dueBadge('2026-11-07', '2026-11-09')).toEqual({ text: '2일 지남', tone: 'over' })
    expect(dueBadge('2026-11-30', '2026-11-09')?.tone).toBe('ok')
    expect(dueBadge(undefined, '2026-11-09')).toBeNull()
  })

  it('같은 분류에서는 마감이 가까운 프로젝트가 먼저, 마감일이 없으면 뒤로', () => {
    const mk = (id: string, dueDate?: string) => base({ id, dueDate })
    expect(allTasks([mk('later', '2026-12-01'), mk('none'), mk('soon', '2026-11-10')]).map((t) => t.projectId)).toEqual(['soon', 'later', 'none'])
  })

  it('진행 인원과 체크리스트를 데이터로 정한다', () => {
    const p = base({
      rubric: { ...rubric, items: [rubric.items[0]] },
      rows: [
        { id: 'a', name: '대상자 A', type: 'individual', scores: { i1: 4 } },
        { id: 'b', name: '대상자 B', type: 'individual', scores: { i1: null } },
      ],
      comments: { [commentKey('a', '의사소통')]: entry('confirmed'), [commentKey('b', '의사소통')]: entry('draft', true) },
    })
    expect(projectLoad(p)).toMatchObject({ peopleScored: 1, peopleConfirmed: 1 })
    expect(checklist(p).map((c) => [c.label, c.ok])).toEqual([
      ['평가 기준 만들기', true],
      ['평가 데이터 넣기', true],
      ['빈 점수 칸 없애기', false],
      ['근거 없음 해결', false],
      ['코멘트 모두 확정', false],
    ])
  })
})
