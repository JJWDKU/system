import { describe, expect, it } from 'vitest'
import type { Company, EvaluationProject, ScoreRow } from '../types/domain'
import { findPeople, matchCompanies, matchRange } from './peopleSearch'

const companies: Company[] = [
  { id: 'a', name: '가나 상사', createdAt: '2026-01-01' },
  { id: 'b', name: '다라 전자', createdAt: '2026-01-01' },
]
const row = (id: string, name: string, type: ScoreRow['type'] = 'individual'): ScoreRow => ({ id, name, type, scores: {} })
const project = (id: string, companyId: string, rows: ScoreRow[]) => ({ id, companyId, title: id, rows }) as unknown as EvaluationProject
const projects = [
  project('p1', 'a', [row('r1', '김하나'), row('r2', '이하나'), row('r3', '평가위원 평균', 'rater_avg')]),
  project('p2', 'a', [row('r4', '박둘')]),
  project('p3', 'b', [row('r5', '김하나')]),
]

describe('matchCompanies', () => {
  it('빈 검색어면 전부, 띄어쓰기는 무시하고 이름 일부로 찾는다', () => {
    expect(matchCompanies(companies, '  ')).toHaveLength(2)
    expect(matchCompanies(companies, '다라전자').map((c) => c.id)).toEqual(['b'])
  })
})

describe('findPeople', () => {
  it('고객사를 고르기 전이나 검색어가 없으면 이름을 돌려주지 않는다', () => {
    expect(findPeople(projects, null, '김')).toEqual([])
    expect(findPeople(projects, 'a', ' ')).toEqual([])
  })

  it('고른 고객사 안에서만 찾는다', () => {
    const hits = findPeople(projects, 'a', '김하나')
    expect(hits.map((h) => `${h.project.id}/${h.row.id}`)).toEqual(['p1/r1'])
  })

  it('여러 프로젝트를 함께 찾고, 평균 행은 넣지 않는다', () => {
    expect(findPeople(projects, 'a', '하나').map((h) => h.row.id)).toEqual(['r1', 'r2'])
    expect(findPeople(projects, 'a', '평균')).toEqual([])
    expect(findPeople(projects, 'a', '둘').map((h) => h.project.id)).toEqual(['p2'])
  })
})

describe('matchRange', () => {
  it('띄어쓰기·대소문자를 무시하고 원래 글자 위치를 돌려준다', () => {
    expect(matchRange('예시 고객사 A', '고객사a')).toEqual([3, 8])
    expect(matchRange('예시 고객사 A', '시 고')).toEqual([1, 4])
  })
  it('빈 검색어나 없는 말이면 null', () => {
    expect(matchRange('예시 고객사 A', ' ')).toBeNull()
    expect(matchRange('예시 고객사 A', '전자')).toBeNull()
  })
})
