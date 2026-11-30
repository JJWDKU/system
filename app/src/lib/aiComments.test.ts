import { describe, expect, it } from 'vitest'
import { feedbackToEntries, splitSentences } from './aiComments'

describe('AI 코멘트 → 3문단', () => {
  it('문장을 나눈다', () => {
    expect(splitSentences('가. 나! 다?  라')).toEqual(['가.', '나!', '다?', '라'])
  })

  it('수준은 점수 표 문장, 나머지는 강점과 보완·발전으로 나누고 라벨을 실명으로 되돌린다', () => {
    const res = {
      data: {
        competencies: { 의사소통: '의사소통 역량은 보통입니다. 대상자 A는 핵심을 먼저 말했습니다. 다만 근거 제시를 보완할 필요가 있습니다.' },
        strengths: '',
        development: '',
        overall: '',
        guides: { 의사소통: { actions: ['결론부터 말하기'], tasks: ['주간 보고 결론-근거 순서'] } },
      },
      source: 'ai',
      warning: '',
    }
    const out = feedbackToEntries(res, ['의사소통'], () => '의사소통 역량은 보통 수준으로 나타났습니다.', '대상자 A', '홍길동')
    const p = out.comments['의사소통'].paragraphs
    expect(p[0].sentences.map((s) => s.text)).toEqual(['의사소통 역량은 보통 수준으로 나타났습니다.'])
    expect(p[1].sentences.map((s) => s.text)).toEqual(['홍길동는 핵심을 먼저 말했습니다.'])
    expect(p[2].sentences.map((s) => s.text)).toEqual(['다만 근거 제시를 보완할 필요가 있습니다.'])
    expect(out.comments['의사소통'].origin).toBe('ai')
    expect(out.guides['의사소통'].actions).toEqual(['결론부터 말하기'])
  })

  it('"필요성"이 들어간 강점 문장은 강점에 남는다', () => {
    const res = { data: { competencies: { 변화혁신: '변화의 필요성을 인식하고 실행에 옮겼습니다. 다만 분위기 조성은 보완할 필요가 있습니다.' }, strengths: '', development: '', overall: '' }, source: 'm', warning: '' }
    const p = feedbackToEntries(res, ['변화혁신'], () => '', '대상자 A', '가').comments['변화혁신'].paragraphs
    expect(p[1].sentences).toHaveLength(1)
    expect(p[2].sentences).toHaveLength(1)
  })
})
