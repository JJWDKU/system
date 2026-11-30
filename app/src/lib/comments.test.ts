import { describe, expect, it } from 'vitest'
import { projectStatus } from '../store/context'
import { commentKey, type CommentEntry, type EvaluationProject, type ScoreRow } from '../types/domain'
import {
  commentLength,
  commentText,
  competenciesOf,
  confirmBlocker,
  emptyGuide,
  guideLength,
  lengthWarning,
  newManualComment,
  unresolvedMissing,
} from './comments'
import { commentDraftsToEntries, guideDraftsToEntries, parseCommentDrafts, parseGuideDrafts } from './pipelineFiles'

// 테스트용 가짜 데이터
const rows: ScoreRow[] = [
  { id: 'r1', name: '대상자 A', type: 'individual', scores: {} },
  { id: 'r2', name: '대상자 B', type: 'individual', scores: {} },
  { id: 'ra', name: '대상자 A 평가위원 평균', type: 'rater_avg', target: '대상자 A', scores: {} },
]

const draftFile = (extra: object = {}) =>
  JSON.stringify({
    대상자별: [
      {
        대상자: '대상자 A',
        역량별: [
          {
            역량: '의사소통',
            단락: [
              { 구분: '수준', 문장: [{ 내용: '의사소통 역량은 우수한 수준으로 나타났습니다.', 출처: [] }] },
              { 구분: '강점', 문장: [{ 내용: '질문의 의도를 정확히 파악하였습니다.', 출처: ['CP+1', 'BEI+2'] }] },
              { 구분: '보완', 문장: [{ 내용: '다만 요약을 더하면 좋겠습니다.', 출처: ['CP−1'] }] },
            ],
            반영_안_된_근거: [{ 출처: 'CP+3', 구분: '+', 원문: '발표 자료가 깔끔함', 사유: '평가지표와 관련성이 낮아 반영하지 않음' }],
            근거_없음: ['BEI 평가자 2: 근거 없음'],
          },
        ],
      },
      { 대상자: '대상자 Z', 역량별: [] },
    ],
    ...extra,
  })

describe('코멘트 초안 파일 읽기', () => {
  it('문장, 출처 번호, 반영 안 된 근거, 근거 없음을 읽고 "보완"을 "보완·발전"으로 맞춘다', () => {
    const res = parseCommentDrafts(draftFile())
    expect(res.ok).toBe(true)
    if (!res.ok) return
    const c = res.data.대상자별[0].역량별[0]
    expect(c.단락.map((p) => p.구분)).toEqual(['수준', '강점', '보완·발전'])
    expect(c.단락[1].문장[0].출처).toEqual(['CP+1', 'BEI+2'])
    expect(c.반영_안_된_근거[0]).toMatchObject({ 출처: 'CP+3', 구분: '+' })
    expect(c.근거_없음).toEqual(['BEI 평가자 2: 근거 없음'])
  })

  it('모르는 단락 구분과 다른 파일은 안내와 함께 거절한다', () => {
    const bad = JSON.parse(draftFile())
    bad.대상자별[0].역량별[0].단락[0].구분 = '요약'
    expect(parseCommentDrafts(JSON.stringify(bad))).toMatchObject({ ok: false, error: expect.stringContaining('수준·강점·보완·발전') })
    expect(parseCommentDrafts(JSON.stringify({ 과제들: [] }))).toMatchObject({ ok: false, error: expect.stringContaining('코멘트 초안 파일이 아닙니다') })
  })

  it('이름이 맞는 대상자만 코멘트로 바꾸고, 맞는 행이 없는 이름은 알려 준다', () => {
    const res = parseCommentDrafts(draftFile())
    if (!res.ok) throw new Error('읽기 실패')
    const { entries, unmatched } = commentDraftsToEntries(res.data, rows)
    expect(unmatched).toEqual(['대상자 Z'])
    const e = entries[commentKey('r1', '의사소통')]
    expect(e).toMatchObject({ status: 'draft', origin: 'file' })
    expect(e.missing).toEqual([{ note: 'BEI 평가자 2: 근거 없음', resolved: false }])
    expect(e.unused[0]).toMatchObject({ source: 'CP+3', sign: '+' })
    expect(e.paragraphs[1].sentences[0]).toEqual({ text: '질문의 의도를 정확히 파악하였습니다.', sources: ['CP+1', 'BEI+2'] })
  })
})

describe('자기개발 가이드 파일 읽기', () => {
  const text = JSON.stringify({ 대상자별: [{ 대상자: '대상자 B', 가이드: [{ 역량: '리더십', 역량_정의: '구성원을 이끈다.', 실천_행동: ['주 1회 1:1 면담'], 현업_적용_과제: ['팀 목표 수립'] }] }, { 대상자: '없는 사람', 가이드: [] }] })

  it('대상자·역량별로 읽고 맞는 행에만 붙인다', () => {
    const res = parseGuideDrafts(text)
    if (!res.ok) throw new Error('읽기 실패')
    const { entries, unmatched } = guideDraftsToEntries(res.data, rows)
    expect(unmatched).toEqual(['없는 사람'])
    expect(entries[commentKey('r2', '리더십')]).toEqual({ definition: '구성원을 이끈다.', actions: ['주 1회 1:1 면담'], tasks: ['팀 목표 수립'], origin: 'file' })
  })

  it('다른 파일은 거절한다', () => {
    expect(parseGuideDrafts('[]')).toMatchObject({ ok: false, error: expect.stringContaining('자기개발 가이드 파일이 아닙니다') })
  })
})

describe('코멘트 확정·분량 규칙', () => {
  const entry = (over: Partial<CommentEntry> = {}): CommentEntry => ({
    paragraphs: [{ kind: '수준', sentences: [{ text: '의사소통 역량은 우수한 수준으로 나타났습니다.', sources: [] }] }],
    unused: [],
    missing: [],
    status: 'draft',
    origin: 'file',
    ...over,
  })

  it('"근거 없음"을 처리하기 전에는 확정할 수 없다', () => {
    const e = entry({ missing: [{ note: 'BEI 평가자 2: 근거 없음', resolved: false }] })
    expect(unresolvedMissing(e)).toBe(1)
    expect(confirmBlocker(e)).toContain('근거 없음')
    expect(confirmBlocker(entry({ missing: [{ note: 'x', resolved: true }] }))).toBe('')
  })

  it('문장이 없으면 확정할 수 없다', () => {
    expect(confirmBlocker(entry({ paragraphs: [] }))).toContain('문장이 없습니다')
    expect(confirmBlocker(entry())).toBe('')
  })

  it('분량은 공백 포함 글자 수이고, 200자 미만 또는 360자 초과면 경고한다', () => {
    expect(commentText(entry())).toBe('의사소통 역량은 우수한 수준으로 나타났습니다.')
    expect(commentLength(entry())).toBe('의사소통 역량은 우수한 수준으로 나타났습니다.'.length)
    expect(lengthWarning(0)).toBe('')
    expect(lengthWarning(199)).toContain('200자 미만')
    expect(lengthWarning(200)).toBe('')
    expect(lengthWarning(360)).toBe('')
    expect(lengthWarning(361)).toContain('360자를 넘었습니다')
  })

  it('직접 작성은 점수 구간에 맞는 첫 문장으로 시작한다', () => {
    const e = newManualComment('리더십', 3.7)
    expect(e.paragraphs.map((p) => p.kind)).toEqual(['수준', '강점', '보완·발전'])
    expect(e.paragraphs[0].sentences[0].text).toBe('리더십 역량은 보통을 약간 상회하는 수준으로 나타났습니다.')
    expect(e.status).toBe('draft')
    expect(newManualComment('리더십', null).paragraphs[0].sentences).toEqual([])
  })

  it('가이드 글자 수는 공백을 빼고 센다', () => {
    expect(guideLength({ ...emptyGuide('정의 문장'), actions: ['실천 하나'], tasks: ['과제 하나'] })).toBe('정의문장실천하나과제하나'.length)
  })
})

describe('프로젝트 진행 단계', () => {
  const base = (over: Partial<EvaluationProject>): EvaluationProject => ({
    id: 'p',
    companyId: 'c',
    title: 't',
    targetLevel: '팀장급',
    rubric: { name: 'r', bei: false, items: [{ id: 'i1', competency: '의사소통', name: '경청', max: 5 }, { id: 'i2', competency: '협업', name: '공유', max: 5 }] },
    rows,
    comments: {},
    guides: {},
    rankPolicy: 'convert',
    pipeline: {},
    createdAt: '2026-11-07',
    ...over,
  })
  const confirmed = { paragraphs: [], unused: [], missing: [], status: 'confirmed', origin: 'file' } as CommentEntry

  it('역량 이름은 처음 나온 순서대로 중복 없이 센다', () => {
    expect(competenciesOf(base({}).rubric)).toEqual(['의사소통', '협업'])
  })

  it('모든 대상자의 모든 역량 코멘트가 확정돼야 리포트 완료다', () => {
    expect(projectStatus(base({ rubric: { name: 'r', bei: false, items: [] } }))).toBe('기준 설정')
    expect(projectStatus(base({ rows: [] }))).toBe('데이터 입력')
    expect(projectStatus(base({}))).toBe('코멘트 검토')
    const all = Object.fromEntries(['r1', 'r2'].flatMap((id) => ['의사소통', '협업'].map((c) => [commentKey(id, c), confirmed])))
    expect(projectStatus(base({ comments: all }))).toBe('리포트 완료')
    const { [commentKey('r2', '협업')]: _drop, ...rest } = all
    expect(projectStatus(base({ comments: rest }))).toBe('코멘트 검토')
    expect(projectStatus(base({ comments: { ...all, [commentKey('r1', '협업')]: { ...confirmed, status: 'draft' } } }))).toBe('코멘트 검토')
  })
})
