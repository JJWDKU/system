import { describe, expect, it } from 'vitest'
import type { Rubric } from '../types/domain'
import { importScores, parseCsv } from './importers'

const rubric: Rubric = {
  name: '테스트 평가표',
  bei: false,
  items: [
    { id: 'i1', competency: '의사소통', name: '경청', max: 5 },
    { id: 'i2', competency: '의사소통', name: '양방향 소통', max: 5 },
  ],
}

describe('CSV 읽기', () => {
  it('따옴표 안의 쉼표·줄바꿈과 빈 줄을 처리한다', () => {
    expect(parseCsv('이름,경청\r\n"가, 나",3\n\n"다""라",4')).toEqual([
      ['이름', '경청'],
      ['가, 나', '3'],
      ['다"라', '4'],
    ])
  })
})

describe('점수 가져오기', () => {
  it('"역량 · 항목" 헤더도 평가표 항목과 맞추고, 없는 열은 따로 알려 준다', () => {
    const res = importScores(rubric, [
      ['이름', '의사소통 · 경청', '양방향 소통', '비고'],
      ['대상자 A', 4, '3.5', 'x'],
    ])
    expect(res.matched).toBe(2)
    expect(res.unmatched).toEqual(['비고'])
    expect(res.rows[0].scores).toEqual({ i1: 4, i2: 3.5 })
  })

  it('빈 칸은 0점이 아니라 미입력(null)이다', () => {
    const res = importScores(rubric, [
      ['이름', '경청', '양방향 소통'],
      ['대상자 B', '', 0],
    ])
    expect(res.rows[0].scores).toEqual({ i1: null, i2: 0 })
  })

  it('평균 행은 개인과 분리하고, 평가위원 평균은 대상자를 연결한다', () => {
    const res = importScores(rubric, [
      ['이름', '유형', '경청'],
      ['대상자 A', '개인', 4],
      ['대상자 A 평가위원 평균', '', 3.8],
      ['전체 대상자 평균', '전체 평균', 3.5],
    ])
    expect(res.rows.map((r) => r.type)).toEqual(['individual', 'rater_avg', 'overall_avg'])
    expect(res.rows[1].target).toBe('대상자 A')
  })
})

describe('rubricFromHeader: 채점 엑셀 머리줄로 평가 항목 만들기', () => {
  it('"역량 · 항목" 열만 항목이 되고, 배점은 들어 있는 점수로 정한다', async () => {
    const { rubricFromHeader } = await import('./importers')
    const r = rubricFromHeader([
      ['이름', '유형', '의사소통 · 경청(CP)', '의사소통 · 경청(인터뷰)', '비고'],
      ['가', '개인', 4.5, 3, ''],
      ['나', '개인', 7, null, ''],
    ])!
    expect(r.items.map((i) => [i.competency, i.name, i.max])).toEqual([
      ['의사소통', '경청(CP)', 10],
      ['의사소통', '경청(인터뷰)', 5],
    ])
    expect(r.bei).toBe(true)
  })
  it('"역량 · 항목" 열이 없으면 null', async () => {
    const { rubricFromHeader } = await import('./importers')
    expect(rubricFromHeader([['이름', '점수'], ['가', 3]])).toBeNull()
  })
})
