import { describe, expect, it } from 'vitest'
import { labelFor, restoreNames } from './anonymize'

describe('이름 비식별화', () => {
  it('라벨은 A..Z, AA.. 순서로 만든다', () => {
    expect([0, 1, 25, 26, 27].map(labelFor)).toEqual(['대상자 A', '대상자 B', '대상자 Z', '대상자 AA', '대상자 AB'])
  })

  it('응답 속 라벨을 실명으로 복원한다 (중첩 객체 포함)', () => {
    const data = { competencies: { 변화혁신: '대상자 A는 우수함.' }, overall: '대상자 A의 종합. 대상자 A.' }
    expect(restoreNames(data, '대상자 A', '김철수')).toEqual({
      competencies: { 변화혁신: '김철수는 우수함.' },
      overall: '김철수의 종합. 김철수.',
    })
  })

  it('"대상자 AB"는 "대상자 A"로 오인해 바꾸지 않는다', () => {
    expect(restoreNames('대상자 AB와 대상자 A', '대상자 A', '철수')).toBe('대상자 AB와 철수')
  })

  it('실명에 $ 같은 특수문자가 있어도 그대로 들어간다', () => {
    expect(restoreNames('대상자 A', '대상자 A', "$& 김'철수")).toBe("$& 김'철수")
  })

  it('문자열이 아닌 값은 그대로 둔다', () => {
    expect(restoreNames({ n: 3, a: null }, '대상자 A', 'x')).toEqual({ n: 3, a: null })
  })
})
