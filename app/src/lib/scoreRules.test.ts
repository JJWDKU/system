import { describe, expect, it } from 'vitest'
import { missingLabel, parseScoreInput, rankLabel, showScore } from './scoreRules'

describe('점수 규칙 (화면 표시)', () => {
  it('빈 칸은 0점이 아니라 미입력(null)이다', () => {
    expect(parseScoreInput('')).toBeNull()
    expect(parseScoreInput('   ')).toBeNull()
    expect(parseScoreInput('0')).toBe(0)
  })

  it('숫자는 그대로, 쉼표 소수점도 읽고, 숫자가 아니면 무시한다', () => {
    expect(parseScoreInput('3.5')).toBe(3.5)
    expect(parseScoreInput('3,5')).toBe(3.5)
    expect(parseScoreInput('abc')).toBeUndefined()
  })

  it('미입력은 0이 아니라 –로 보인다', () => {
    expect(showScore(null)).toBe('–')
    expect(showScore(undefined)).toBe('–')
    expect(showScore(0)).toBe('0')
  })

  it('동점은 공동 순위로 표시한다', () => {
    expect(rankLabel({ id: 'a', rank: 1, tied: true })).toBe('공동 1위')
    expect(rankLabel({ id: 'c', rank: 3, tied: false })).toBe('3위')
    expect(rankLabel(undefined)).toBe('순위 제외')
  })

  it('미입력 배지는 미입력이 있을 때만 붙는다', () => {
    expect(missingLabel({ missing: 6 })).toBe('6개 미입력')
    expect(missingLabel({ missing: 0 })).toBe('')
  })
})
