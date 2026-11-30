import { describe, expect, it } from 'vitest'
import { findInTable, guessFromFileName, guessLevel } from './companyFromFile'

describe('파일 이름으로 고객사 찾기', () => {
  it('법인 표기를 떼고 고객사와 프로젝트를 나눈다', () => {
    expect(guessFromFileName('(주)한빛전자_2026 하반기 팀장 역량진단.xlsx')).toEqual({
      company: '한빛전자',
      project: '2026 하반기 팀장 역량진단',
    })
    expect(guessFromFileName('누리상사㈜_임원 평가결과.csv').company).toBe('누리상사')
  })

  it('연도·일반 낱말은 고객사로 보지 않는다', () => {
    expect(guessFromFileName('2026_평가결과_가람물산_최종.xlsx').company).toBe('가람물산')
    expect(guessFromFileName('scores-sample.xlsx').company).toBe('')
  })

  it('고객사 낱말 하나만 있어도 찾는다', () => {
    expect(guessFromFileName('다온테크.pdf')).toEqual({ company: '다온테크', project: '' })
  })
})

describe('표 안에서 고객사 찾기', () => {
  it('[고객사][이름] 칸과 "프로젝트명: …" 칸을 읽는다', () => {
    const table = [
      ['고객사', '한빛전자', null],
      ['프로젝트명: 2026 팀장 역량진단'],
      ['이름', '유형', '경청'],
    ]
    expect(findInTable(table)).toEqual({ company: '한빛전자', project: '2026 팀장 역량진단' })
  })

  it('라벨이 없으면 빈 값', () => {
    expect(findInTable([['이름', '유형'], ['대상자 A', '개인']])).toEqual({ company: '', project: '' })
  })
})

describe('진단 대상', () => {
  it('"임원"이 있으면 임원급, 아니면 팀장급', () => {
    expect(guessLevel('2026 임원 역량진단')).toBe('임원급')
    expect(guessLevel('2026 팀장 역량진단')).toBe('팀장급')
  })
})

describe('평가표·코멘트 파일 이름에서 엉뚱한 고객사를 만들지 않는다', () => {
  it('평가표 PDF', () => {
    expect(guessFromFileName('01-1. 평가표_Case Presentation(CP)_고객사A.pdf')).toEqual({ company: '고객사A', project: '' })
    expect(guessFromFileName('01-2. 평가표_역량인터뷰(BEI)_고객사A.pdf')).toEqual({ company: '고객사A', project: '' })
  })
  it('코멘트·가이드 파일', () => {
    expect(guessFromFileName('코멘트초안_고객사A.json').company).toBe('고객사A')
    expect(guessFromFileName('자기개발가이드_고객사A.json').company).toBe('고객사A')
  })
  it('채점 엑셀은 그대로', () => {
    expect(guessFromFileName('고객사A_2026 하반기 팀장 역량진단.xlsx')).toEqual({ company: '고객사A', project: '2026 하반기 팀장 역량진단' })
  })
})
