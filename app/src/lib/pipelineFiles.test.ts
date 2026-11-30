import { describe, expect, it } from 'vitest'
import {
  analysisGap,
  analysisStats,
  effectiveWarnings,
  groupIssues,
  hasUnconfirmedAlias,
  isMismatch,
  issueTone,
  linkKey,
  parseAnalysis,
  parseLinkReview,
  parsePreprocessReview,
  showGap,
  sortByGap,
  taskSummary,
  linkTargets,
} from './pipelineFiles'
import type { LinkReviewTask } from '../types/pipeline'

// 테스트용 가짜 데이터. 파일 모양은 기준 연결·전처리·점수 검증 도구의 결과 파일과 같다.
const ALIAS = '확인 전 별칭으로 연결됨(부하육성) — 고객사 확인 후 aliases 파일에서 "confirmed": true 로 바꾸면 ✓'
const review = (items: unknown[]) =>
  JSON.stringify({
    고객사: 'client-a',
    과제들: [
      {
        과제: 'BEI',
        pdf: 'rubric.pdf',
        요약: { ok: 1, warning: 2 },
        개수_검사: { 엑셀_하위요소: 3, pdf_기준묶음: 3, pdf_요약표: 3, 일치: true },
        쓰이지_않은_pdf묶음: [{ id: 'G9', 하위요소: '남은 항목' }],
        항목: items,
      },
    ],
  })
const item = (sub: string, warnings: string[], extra: object = {}) => ({
  역량: '리더십',
  하위요소: sub,
  pdf_역량: '리더십',
  pdf_하위요소: sub,
  pdf_묶음: 'G1',
  출처: ['p1-t1-r1'],
  연결방법: '이름 일치',
  상태: warnings.length ? 'warning' : 'ok',
  경고: warnings,
  ...extra,
})

describe('기준 연결 결과 읽기', () => {
  const text = review([item('경청', []), item('부하육성 의지', [ALIAS]), item('결단력', [ALIAS, '5점 기준 없음'])])

  it('과제와 항목을 읽는다', () => {
    const res = parseLinkReview(text)
    expect(res.ok).toBe(true)
    if (!res.ok) return
    expect(res.data.고객사).toBe('client-a')
    expect(res.data.과제들[0].항목).toHaveLength(3)
    expect(res.data.과제들[0].쓰이지_않은_pdf묶음).toEqual([{ id: 'G9', 하위요소: '남은 항목' }])
  })

  it('다른 파일을 넣으면 어떤 파일이 필요한지 알려 준다', () => {
    const res = parseLinkReview(JSON.stringify([{ 유형: '누락', 사유: 'x' }]))
    expect(res).toMatchObject({ ok: false })
    expect(!res.ok && res.error).toContain('review.json')
    expect(parseLinkReview('{깨진 json')).toMatchObject({ ok: false, error: expect.stringContaining('JSON') })
  })

  it('"고객사 확인함"으로 표시하면 별칭 경고만 빠지고 다른 경고는 남는다', () => {
    const res = parseLinkReview(text)
    if (!res.ok) throw new Error('읽기 실패')
    const [ok, alias, both] = res.data.과제들[0].항목
    expect(hasUnconfirmedAlias(alias)).toBe(true)
    expect(effectiveWarnings(alias, true)).toEqual([])
    expect(effectiveWarnings(both, true)).toEqual(['5점 기준 없음'])
    expect(effectiveWarnings(ok, true)).toEqual([])
  })

  it('요약은 확인한 별칭을 반영해 다시 센다', () => {
    const res = parseLinkReview(text)
    if (!res.ok) throw new Error('읽기 실패')
    const task = res.data.과제들[0]
    expect(taskSummary(task, {})).toMatchObject({ total: 3, ok: 1, warning: 2, aliasPending: 2, aliasConfirmed: 0 })
    const confirmed = { [linkKey('BEI', task.항목[1])]: true }
    expect(taskSummary(task, confirmed)).toMatchObject({ ok: 2, warning: 1, aliasPending: 1, aliasConfirmed: 1 })
  })
})

describe('전처리 결과 읽기와 묶기', () => {
  const issues = [
    { 유형: '참고', 위치: 'CP결과 5행 대상자 A / 의사소통', 사유: '개선점(-) 근거 없음' },
    { 유형: '참고', 위치: 'CP결과 9행 대상자 B / 의사소통', 사유: '개선점(-) 근거 없음' },
    { 유형: '누락', 위치: 'CP결과 6행 대상자 A / 경청', 사유: '점수 빈칸' },
    { 유형: '이름 불일치 의심', 위치: 'BEI에만 있음', 사유: '대상자 C' },
  ]

  it('배열 모양의 파일만 받는다', () => {
    expect(parsePreprocessReview(JSON.stringify(issues))).toMatchObject({ ok: true })
    const wrong = parsePreprocessReview(JSON.stringify({ 과제들: [] }))
    expect(!wrong.ok && wrong.error).toContain('preprocess_review.json')
  })

  it('유형마다 색을 정한다', () => {
    expect(issueTone('누락')).toBe('error')
    expect(issueTone('형식 오류')).toBe('error')
    expect(issueTone('평가자 엄격도 차이')).toBe('warn')
    expect(issueTone('참고')).toBe('info')
  })

  it('같은 사유는 한 줄로 묶고, 오류가 먼저 온다', () => {
    const groups = groupIssues(issues)
    expect(groups).toHaveLength(3)
    expect(groups[0]).toMatchObject({ 유형: '누락', tone: 'error' })
    const ref = groups.find((g) => g.유형 === '참고')
    expect(ref).toMatchObject({ 건수: 2 })
    expect(ref?.위치).toHaveLength(2)
    expect(groups.at(-1)?.tone).toBe('info')
  })
})

describe('점수-근거 검증 결과', () => {
  const result = (name: string, given: number | null, ai: number | null, reasons: string[] = []) => ({
    대상자: name,
    평가자: '평가자1',
    역량: '의사소통',
    하위요소: '경청',
    평가자_점수: given,
    AI_판단: ai,
    가까운_기준: '3점',
    판단_이유: '근거에 따라 판단함',
    근거_인용: [{ 구분: '+', 원문: '상대 말을 끝까지 들음' }],
    확신도: 0.8,
    사유: reasons,
    상태: reasons.length ? 'warning' : 'ok',
  })
  const file = (results: unknown[]) => JSON.stringify({ 과제: 'CP', 모델: 'test/model', results, 건너뜀: ['대상자 Z / 협업: 기준 없음'] })
  const rows = [
    result('대상자 A', 4, 3.5),
    result('대상자 B', 4.5, 2.5, ['평가자 점수(4.5)와 AI 판단(2.5) 차이 큼 → 점수-근거 불일치 의심']),
    result('대상자 C', 3, null, ['AI가 근거 부족으로 판단하지 못함']),
  ]

  it('결과와 건너뛴 항목을 읽는다', () => {
    const res = parseAnalysis(file(rows))
    expect(res.ok).toBe(true)
    if (!res.ok) return
    expect(res.data).toMatchObject({ 과제: 'CP', 모델: 'test/model' })
    expect(res.data.results).toHaveLength(3)
    expect(res.data.건너뜀).toHaveLength(1)
    expect(res.data.results[0].근거_인용[0].원문).toBe('상대 말을 끝까지 들음')
  })

  it('다른 파일을 넣으면 어떤 파일이 필요한지 알려 준다', () => {
    const res = parseAnalysis(JSON.stringify([]))
    expect(!res.ok && res.error).toContain('analysis_<과제>.json')
  })

  it('차이는 AI 판단 − 평가자 점수이고, 한쪽이 없으면 알 수 없다', () => {
    expect(analysisGap({ 평가자_점수: 4.5, AI_판단: 2.5 })).toBe(-2)
    expect(analysisGap({ 평가자_점수: 3, AI_판단: null })).toBeNull()
    expect(showGap(-2)).toBe('-2')
    expect(showGap(1.5)).toBe('+1.5')
    expect(showGap(0)).toBe('0')
    expect(showGap(null)).toBe('–')
  })

  it('차이가 큰 순으로 정렬하고 알 수 없는 항목은 맨 뒤에 둔다', () => {
    const res = parseAnalysis(file(rows))
    if (!res.ok) throw new Error('읽기 실패')
    expect(sortByGap(res.data.results).map((r) => r.대상자)).toEqual(['대상자 B', '대상자 A', '대상자 C'])
  })

  it('불일치 의심·판단 못 함을 센다', () => {
    const res = parseAnalysis(file(rows))
    if (!res.ok) throw new Error('읽기 실패')
    expect(isMismatch(res.data.results[1])).toBe(true)
    expect(analysisStats(res.data.results)).toEqual({ total: 3, warning: 2, mismatch: 1, undecided: 1 })
  })
})

describe('linkTargets', () => {
  it('연결 도구가 찾은 기준과 아직 연결되지 않은 기준을 겹치지 않게 모은다', () => {
    const t = {
      과제: 'CP', pdf: 'x.pdf', 요약: { ok: 0, warning: 0 }, 개수_검사: { 엑셀_하위요소: 2, pdf_기준묶음: 3, pdf_요약표: 3, 일치: true },
      쓰이지_않은_pdf묶음: [{ id: 'G9', 하위요소: '조직문화' }, { id: 'G1', 하위요소: '경청' }],
      항목: [
        { 역량: '소통', 하위요소: '경청', pdf_역량: '소통', pdf_하위요소: '경청', pdf_묶음: 'G1', 출처: [], 연결방법: '이름 일치', 상태: 'ok', 경고: [] },
        { 역량: '소통', 하위요소: '전달', pdf_역량: null, pdf_하위요소: null, pdf_묶음: null, 출처: [], 연결방법: null, 상태: 'warning', 경고: ['못 찾음'] },
      ],
    } as LinkReviewTask
    expect(linkTargets(t)).toEqual([
      { pdf_역량: '소통', pdf_하위요소: '경청', pdf_묶음: 'G1' },
      { pdf_역량: null, pdf_하위요소: '조직문화', pdf_묶음: 'G9' },
    ])
  })
})
