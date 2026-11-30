import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { GRADES, GRADE_COLORS, compScore5, gradeOf, levelSentence, needsGuide, pctToScore5, round2, showScore5 } from './scale5'

describe('5점 척도 수준 구간 (고객 확정)', () => {
  it('1.00~5.00의 모든 점수(0.01 단위)가 정확히 한 구간에 들어간다', () => {
    for (let i = 100; i <= 500; i++) {
      const v = i / 100
      expect(GRADES.filter((g) => round2(v) >= g.min && round2(v) <= g.max), `${v}`).toHaveLength(1)
      expect(gradeOf(v), `${v}`).not.toBeNull()
    }
  })

  it('구간 경계가 고객이 보낸 표와 같다', () => {
    const at = (s: number) => gradeOf(s)?.label
    expect(at(1.5)).toBe('시급한 개발 필요')
    expect(at(1.51)).toBe('개발 필요')
    expect(at(2.0)).toBe('개발 필요')
    expect(at(2.5)).toBe('보완 필요')
    expect(at(2.51)).toBe('다소 보완 필요')
    expect(at(2.99)).toBe('다소 보완 필요')
    expect(at(3.0)).toBe('보통')
    expect(at(3.5)).toBe('보통')
    expect(at(3.51)).toBe('보통을 약간 상회')
    expect(at(3.75)).toBe('보통을 약간 상회')
    expect(at(3.76)).toBe('보통을 상회')
    expect(at(3.99)).toBe('보통을 상회')
    expect(at(4.0)).toBe('우수')
    expect(at(5.0)).toBe('우수')
  })

  it('소수 둘째 자리 반올림 뒤에 비교한다 (2.995 → 3.00)', () => {
    expect(round2(2.995)).toBe(3)
    expect(round2(3.505)).toBe(3.51)
    expect(round2(3.755)).toBe(3.76)
    expect(round2(1.505)).toBe(1.51)
    expect(gradeOf(2.995)?.label).toBe('보통')
  })

  it('점수가 없거나 1~5 밖이면 수준이 없다', () => {
    expect(gradeOf(null)).toBeNull()
    expect(gradeOf(undefined)).toBeNull()
    expect(gradeOf(0.5)).toBeNull()
    expect(gradeOf(5.5)).toBeNull()
  })

  it('첫 문장은 고객이 확정한 문구다', () => {
    expect(levelSentence('의사소통', 4.2)).toBe('의사소통 역량은 우수한 수준으로 나타났습니다.')
    expect(levelSentence('전략적 의사결정', 3.7)).toBe('전략적 의사결정 역량은 보통을 약간 상회하는 수준으로 나타났습니다.')
    expect(levelSentence('리더십', 2.2)).toBe('리더십 역량은 보완이 필요한 수준으로 나타났습니다.')
    expect(levelSentence('협업', 1.2)).toBe('협업 역량은 시급한 개발이 필요한 것으로 나타났습니다.')
    expect(levelSentence('협업', null)).toBe('')
  })

  it('서버 값(합계, 100점 환산)을 5점 척도로 맞춘다', () => {
    expect(compScore5({ sum: 12.5, max: 15 })).toBe(4.17)
    expect(compScore5({ sum: 0, max: 0 })).toBeNull()
    expect(pctToScore5(75)).toBe(3.75)
    expect(pctToScore5(null)).toBeNull()
  })

  it('자기개발 가이드는 2.5점 미만 역량만 대상이다', () => {
    expect(needsGuide(2.49)).toBe(true)
    expect(needsGuide(2.5)).toBe(false)
    expect(needsGuide(3)).toBe(false)
    expect(needsGuide(null)).toBe(false)
  })

  it('점수는 소수 둘째 자리로 보인다', () => {
    expect(showScore5(4)).toBe('4.00')
    expect(showScore5(3.755)).toBe('3.76')
    expect(showScore5(null)).toBe('–')
  })
})

describe('수준 색', () => {
  it('8구간 모두 색이 있고, tokens.css의 값과 같다', () => {
    const css = readFileSync(new URL('../styles/tokens.css', import.meta.url), 'utf8')
    for (const g of GRADES) {
      expect(css).toContain(`--color-grade-${g.id}: ${GRADE_COLORS[g.id].text};`)
      expect(css).toContain(`--color-grade-${g.id}-soft: ${GRADE_COLORS[g.id].soft};`)
    }
  })

  it('글자색과 배경색의 대비가 4.5:1 이상이다', () => {
    const lum = (hex: string) => {
      const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4))
      return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]
    }
    const ratio = (a: string, b: string) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05)
    for (const g of GRADES) expect(ratio(GRADE_COLORS[g.id].text, GRADE_COLORS[g.id].soft), g.label).toBeGreaterThanOrEqual(4.5)
  })
})
