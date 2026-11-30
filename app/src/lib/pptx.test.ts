import { unzipSync, strFromU8 } from 'fflate'
import { describe, expect, it } from 'vitest'
import { commentKey, type CommentEntry, type GuideEntry, type ScoreRow } from '../types/domain'
import type { CompetencyStats, EnteredItem, RowStats } from '../types/api'
import { buildReportPptxBytes } from './pptx'
import { buildReportModel } from './reportModel'

// 테스트용 가짜 서버 값
const item = (competency: string, name: string, score: number): EnteredItem => ({ competency, item: name, score, max: 5, ratio: score / 5 })
const comp = (name: string, scores: [string, number][]): CompetencyStats => {
  const items = scores.map(([n, s]) => item(name, n, s))
  const sum = items.reduce((a, e) => a + e.score, 0)
  return { name, sum, max: items.length * 5, n: items.length, total: items.length, pct: 0, level: '보통', items }
}
const comps = [
  comp('의사소통', [['경청', 4.5], ['양방향 소통', 4]]),
  comp('문제해결', [['문제 파악', 3], ['대안 비교', 3.5]]),
  comp('협업', [['정보 공유', 2], ['갈등 조정', 2.5]]),
  comp('리더십', [['목표 제시', 1.5], ['동기부여', 2]]),
  comp('전략적 의사결정', [['결단력', 3.5], ['대안 비교', 3]]),
  comp('고객지향', [['니즈 파악', 4], ['가치 제안', 4]]),
]
const stats: RowStats = { sum: 0, max: 0, rubricMax: 0, missing: 0, total: 0, complete: true, pct: 0, avgOn5: 3, level: '보통', comps, top: [], bottom: [], hash: 'h' }
const row: ScoreRow = { id: 'r1', name: '대상자 A', type: 'individual', scores: {} }
const comment = (text: string): CommentEntry => ({
  paragraphs: [
    { kind: '수준', sentences: [{ text: '의사소통 역량은 우수한 수준으로 나타났습니다.', sources: [] }] },
    { kind: '강점', sentences: [{ text, sources: ['CP+1'] }] },
  ],
  unused: [], missing: [], status: 'confirmed', origin: 'file',
})
const guide: GuideEntry = { definition: '구성원을 이끈다.', actions: ['주 1회 1:1 면담'], tasks: ['팀 목표 수립'], origin: 'manual' }

describe('보고서 PPT 파일', () => {
  it('육각 그래프(진짜 레이더 차트), 역량 코멘트, 자기개발 가이드가 들어간 쪽으로 만들어진다', async () => {
    const model = buildReportModel({
      companyName: '예시 고객사', projectTitle: '예시 프로젝트',
      rubric: { name: 'r', bei: false, items: comps.map((c, i) => ({ id: `i${i}`, competency: c.name, name: c.name, max: 5 })) },
      row, stats,
      overallStats: { ...stats, comps: comps.map((c) => ({ ...c, sum: c.max * 0.6 })) }, // 전체 평균 행: 모든 역량 3.00점
      comments: {
        [commentKey('r1', '의사소통')]: comment('질문의 의도를 정확히 파악하였습니다.'),
        [commentKey('r1', '문제해결')]: { ...comment('대안을 비교하였습니다.'), status: 'draft' }, // 확정 전 초안
      },
      guides: { [commentKey('r1', '협업')]: guide },
    })
    const bytes = new Uint8Array(await buildReportPptxBytes(model))
    expect(bytes[0]).toBe(0x50) // zip ("PK")
    const files = unzipSync(bytes)
    const names = Object.keys(files)
    const slides = names.filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n))
    // 종합 1 + 역량 코멘트 3(6개 역량, 쪽당 2개) + 자기개발 가이드 1(2.5점 미만 협업·리더십)
    expect(slides).toHaveLength(5)
    expect(names.some((n) => /^ppt\/charts\/chart\d+\.xml$/.test(n))).toBe(true)
    const chart = strFromU8(files[names.find((n) => /^ppt\/charts\/chart\d+\.xml$/.test(n))!])
    expect(chart).toContain('radarChart')
    expect(chart).toContain('전략적 의사결정')
    // 막대그래프: 역량마다 본인과 전체 평균이 나란히, 첫 역량이 위에
    const charts = names.filter((n) => /^ppt\/charts\/chart\d+\.xml$/.test(n)).map((n) => strFromU8(files[n]))
    const bar = charts.find((c) => c.includes('barChart'))!
    expect(bar).toBeDefined()
    expect(bar).toContain('<c:barDir val="bar"/>')
    expect(bar).toContain('전체 평균')
    expect(bar).toContain('의사소통 · 우수')
    expect(bar).toContain('<c:orientation val="maxMin"/>')
    const all = slides.map((n) => strFromU8(files[n])).join('\n')
    // 역량별 코멘트 쪽은 글로만 되어 있어서 14pt로 키운다. (종합·가이드 쪽의 글씨는 그대로)
    const commentSlide = slides.map((n) => strFromU8(files[n])).find((x) => x.includes('<a:t>역량별 코멘트</a:t>'))!
    expect(commentSlide).toContain('sz="1400"')
    expect(commentSlide).toContain('sz="1800"') // 역량 이름
    // 코멘트 본문 글자 자체가 14pt (12pt가 아니다)
    expect(commentSlide).toMatch(/sz="1400"[^>]*>(?:(?!<a:r>).)*?<a:t>질문의 의도를 정확히 파악하였습니다\./s)
    expect(all).toContain('대상자 A 역량 진단 결과')
    expect(all).toContain('질문의 의도를 정확히 파악하였습니다.')
    expect(all).toContain('주 1회 1:1 면담')
    expect(all).toContain('자기개발 가이드')
    expect(all).toContain('강점 근거')
    expect(all).toContain('미확정 초안') // 확정하지 않은 코멘트는 표시를 붙인다
    expect(all.match(/미확정 초안/g)).toHaveLength(1) // 확정한 코멘트에는 붙이지 않는다
    expect(all).not.toContain('순위') // 보고서에는 순위를 넣지 않는다
  })
})
