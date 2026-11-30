import { describe, expect, it } from 'vitest'
import type { Rubric, ScoreRow } from '../types/domain'
import { cellFor, inputProblems, rubricItemFor } from './inputCheck'

const rubric = {
  name: '평가표',
  items: [
    { id: 'i1', competency: '소통', name: '경청', max: 5 },
    { id: 'i2', competency: '소통', name: '전달', max: 5 },
    { id: 'i3', competency: '문제해결', name: '경청', max: 5 },
  ],
} as unknown as Rubric
const row = (id: string, name: string, scores: Record<string, number | null>, type: ScoreRow['type'] = 'individual', target?: string): ScoreRow => ({ id, name, type, scores, target })

describe('inputProblems', () => {
  it('문제가 없으면 빈 목록', () => {
    expect(inputProblems(rubric, [row('a', '김', { i1: 3, i2: 4, i3: 5 })])).toEqual([])
  })

  it('이름 빈칸·중복, 배점 초과는 오류로 먼저, 미입력·대상자 불일치는 경고로', () => {
    const rows = [
      row('a', '김', { i1: 3, i2: 9, i3: 5 }),
      row('b', '김', { i1: 3, i2: null, i3: 5 }),
      row('c', '', { i1: 1, i2: 1, i3: 1 }),
      row('d', '평가위원 평균', { i1: 3 }, 'rater_avg', '박'),
    ]
    const p = inputProblems(rubric, rows)
    expect(p.map((x) => `${x.level}:${x.kind}:${x.rowId}:${x.itemIds.join('+')}`)).toEqual([
      'error:name-dup:a:',
      'error:over:a:i2',
      'error:name-dup:b:',
      'error:name-empty:c:',
      'warn:missing:b:i2',
      'warn:target:d:',
    ])
  })

  it('미입력은 0점으로 보지 않고, 개인 행만 센다', () => {
    const p = inputProblems(rubric, [row('a', '김', { i1: 0 }), row('d', '전체 평균', {}, 'overall_avg')])
    expect(p).toHaveLength(1)
    expect(p[0].itemIds).toEqual(['i2', 'i3'])
  })
})

describe('cellFor', () => {
  const rows = [row('a', '김', {}), row('d', '김', {}, 'rater_avg')]
  it('대상자 이름이 같은 개인 행 + 역량·하위요소가 같은 항목', () => {
    expect(cellFor(rubric, rows, { 대상자: '김', 역량: '문제해결', 하위요소: '경청' })).toEqual({ rowId: 'a', itemId: 'i3' })
    expect(cellFor(rubric, rows, { 대상자: '김', 역량: '다른 이름', 하위요소: '전달' })).toEqual({ rowId: 'a', itemId: 'i2' })
  })
  it('하위요소가 여러 역량에 있고 역량도 다르면 행까지만, 대상자가 없으면 null', () => {
    expect(cellFor(rubric, rows, { 대상자: '김', 역량: '다른 이름', 하위요소: '경청' })).toEqual({ rowId: 'a', itemId: null })
    expect(cellFor(rubric, rows, { 대상자: '이', 역량: '소통', 하위요소: '경청' })).toBeNull()
  })
})

describe('rubricItemFor', () => {
  it('하위요소 이름으로 평가 항목을 찾고, 같은 이름이 여러 역량에 있으면 역량까지 맞춘다', () => {
    expect(rubricItemFor(rubric, { 역량: '소통', 하위요소: '전달' })).toBe('i2')
    expect(rubricItemFor(rubric, { 역량: '문제해결', 하위요소: '경청' })).toBe('i3')
    expect(rubricItemFor(rubric, { 역량: '기타', 하위요소: '경청' })).toBeNull()
    expect(rubricItemFor(rubric, { 역량: '소통', 하위요소: '없음' })).toBeNull()
  })
})
