// AI 파트 결과 파일(review.json, preprocess_review.json, analysis_<과제>.json)을 읽고 화면용으로 가공한다.
// 파일 내용은 신뢰하지 않는다. 모양이 맞는지 확인하고, 없는 값은 기본값으로 채운다.
import type { CommentEntry, CommentParagraph, GuideEntry, ParagraphKind, ScoreRow } from '../types/domain'
import { commentKey } from '../types/domain'
import type {
  AnalysisFile,
  AnalysisResult,
  CommentDraftFile,
  CommentDraftPerson,
  GuideDraftFile,
  GuideDraftPerson,
  LinkReview,
  LinkReviewItem,
  LinkReviewTask,
  PipelineStatus,
  PreprocessIssue,
} from '../types/pipeline'

export type Parsed<T> = { ok: true; data: T } | { ok: false; error: string }

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const str = (v: unknown) => (typeof v === 'string' ? v : '')
const strOrNull = (v: unknown) => (typeof v === 'string' ? v : null)
const numOrNull = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null)
const strList = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [])
const count = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : 0)

function parseJson(text: string): Parsed<unknown> {
  try {
    return { ok: true, data: JSON.parse(text.replace(/^﻿/, '')) }
  } catch {
    return { ok: false, error: 'JSON 파일이 아니거나 내용이 깨져 있습니다.' }
  }
}

/** 경고가 있거나 파일이 warning이라고 하면 warning */
const statusOf = (raw: unknown, warnings: string[]): PipelineStatus => (warnings.length > 0 || raw === 'warning' ? 'warning' : 'ok')

// ── 기준 연결 결과 (review.json) ─────────────────────────────────────────
export function parseLinkReview(text: string): Parsed<LinkReview> {
  const j = parseJson(text)
  if (!j.ok) return j
  const wrong = { ok: false as const, error: '기준 연결 결과가 아닙니다. 기준 연결 도구(rubric_pipeline의 run.py)가 만든 review.json이 필요합니다.' }
  if (!isObj(j.data) || !Array.isArray(j.data['과제들'])) return wrong

  const tasks: LinkReviewTask[] = []
  for (const t of j.data['과제들']) {
    if (!isObj(t) || !Array.isArray(t['항목'])) return wrong
    const items: LinkReviewItem[] = []
    for (const it of t['항목']) {
      if (!isObj(it) || !str(it['하위요소'])) return wrong
      const warnings = strList(it['경고'])
      items.push({
        역량: str(it['역량']),
        하위요소: str(it['하위요소']),
        pdf_역량: strOrNull(it['pdf_역량']),
        pdf_하위요소: strOrNull(it['pdf_하위요소']),
        pdf_묶음: strOrNull(it['pdf_묶음']),
        출처: strList(it['출처']),
        연결방법: strOrNull(it['연결방법']),
        상태: statusOf(it['상태'], warnings),
        경고: warnings,
      })
    }
    const check = isObj(t['개수_검사']) ? t['개수_검사'] : {}
    const leftover = Array.isArray(t['쓰이지_않은_pdf묶음']) ? t['쓰이지_않은_pdf묶음'] : []
    tasks.push({
      과제: str(t['과제']),
      pdf: str(t['pdf']),
      요약: { ok: items.filter((i) => i.상태 === 'ok').length, warning: items.filter((i) => i.상태 === 'warning').length },
      개수_검사: {
        엑셀_하위요소: count(check['엑셀_하위요소']),
        pdf_기준묶음: count(check['pdf_기준묶음']),
        pdf_요약표: count(check['pdf_요약표']),
        일치: check['일치'] === true,
      },
      쓰이지_않은_pdf묶음: leftover.filter(isObj).map((g) => ({ id: str(g['id']), 하위요소: str(g['하위요소']) })),
      항목: items,
    })
  }
  return { ok: true, data: { 고객사: str(j.data['고객사']), 과제들: tasks } }
}

/** 화면에서 "고객사 확인함"을 표시하는 연결의 키 */
export const linkKey = (task: string, item: Pick<LinkReviewItem, '역량' | '하위요소'>) => `${task}|${item.역량}|${item.하위요소}`

const isAliasWarning = (w: string) => w.includes('확인 전 별칭')

/** 확인 전 별칭으로 연결된 항목인지 */
export const hasUnconfirmedAlias = (item: Pick<LinkReviewItem, '경고'>) => item.경고.some(isAliasWarning)

/** 화면에서 확인한 별칭은 경고에서 뺀다. 다른 경고는 그대로 남는다. */
export const effectiveWarnings = (item: Pick<LinkReviewItem, '경고'>, confirmed: boolean) => (confirmed ? item.경고.filter((w) => !isAliasWarning(w)) : item.경고)

/** 연결을 고칠 때 고를 수 있는 평가표(PDF) 기준: 연결 도구가 찾은 기준 + 어느 항목과도 연결되지 않은 기준 */
export function linkTargets(task: LinkReviewTask): { pdf_역량: string | null; pdf_하위요소: string; pdf_묶음: string | null }[] {
  const out = new Map<string, { pdf_역량: string | null; pdf_하위요소: string; pdf_묶음: string | null }>()
  for (const it of task.항목) {
    if (it.pdf_하위요소) out.set(`${it.pdf_역량 ?? ''}|${it.pdf_하위요소}`, { pdf_역량: it.pdf_역량, pdf_하위요소: it.pdf_하위요소, pdf_묶음: it.pdf_묶음 })
  }
  for (const g of task.쓰이지_않은_pdf묶음) {
    if (g.하위요소 && ![...out.values()].some((x) => x.pdf_하위요소 === g.하위요소)) out.set(`|${g.하위요소}`, { pdf_역량: null, pdf_하위요소: g.하위요소, pdf_묶음: g.id })
  }
  return [...out.values()]
}

export function taskSummary(task: LinkReviewTask, confirmed: Record<string, boolean>) {
  let ok = 0
  let warning = 0
  let aliasPending = 0
  let aliasConfirmed = 0
  for (const it of task.항목) {
    const isConfirmed = confirmed[linkKey(task.과제, it)] === true
    if (effectiveWarnings(it, isConfirmed).length === 0) ok++
    else warning++
    if (hasUnconfirmedAlias(it)) {
      if (isConfirmed) aliasConfirmed++
      else aliasPending++
    }
  }
  return { total: task.항목.length, ok, warning, aliasPending, aliasConfirmed }
}

// ── 전처리 결과 (preprocess_review.json) ─────────────────────────────────
export function parsePreprocessReview(text: string): Parsed<PreprocessIssue[]> {
  const j = parseJson(text)
  if (!j.ok) return j
  if (!Array.isArray(j.data) || j.data.some((x) => !isObj(x) || !str(x['사유']))) {
    return { ok: false, error: '전처리 결과가 아닙니다. 전처리 도구(ai_work의 preprocess.py)가 만든 preprocess_review.json이 필요합니다.' }
  }
  return { ok: true, data: j.data.filter(isObj).map((x) => ({ 유형: str(x['유형']) || '기타', 위치: str(x['위치']), 사유: str(x['사유']) })) }
}

export type IssueTone = 'error' | 'warn' | 'info'

/** 누락·형식 오류는 고쳐야 하는 오류, 참고는 알림, 나머지는 확인할 경고 */
export function issueTone(type: string): IssueTone {
  if (type === '누락' || type === '형식 오류') return 'error'
  if (type === '참고') return 'info'
  return 'warn'
}

export interface IssueGroup {
  유형: string
  사유: string
  tone: IssueTone
  /** 같은 유형·사유가 나온 횟수 */
  건수: number
  /** 같은 유형·사유가 나온 위치 */
  위치: string[]
}

const TONE_ORDER: Record<IssueTone, number> = { error: 0, warn: 1, info: 2 }

/** 같은 유형·사유를 하나로 묶는다. (같은 참고 항목이 평가자·역량마다 반복되어 중요한 경고가 묻히지 않게) */
export function groupIssues(issues: PreprocessIssue[]): IssueGroup[] {
  const map = new Map<string, IssueGroup>()
  for (const x of issues) {
    const key = `${x.유형}\u0000${x.사유}`
    const g = map.get(key) ?? { 유형: x.유형, 사유: x.사유, tone: issueTone(x.유형), 건수: 0, 위치: [] }
    g.건수 += 1
    if (x.위치) g.위치.push(x.위치)
    map.set(key, g)
  }
  return [...map.values()].sort((a, b) => TONE_ORDER[a.tone] - TONE_ORDER[b.tone] || b.건수 - a.건수)
}

// ── 점수-근거 검증 결과 (analysis_<과제>.json) ───────────────────────────
export function parseAnalysis(text: string): Parsed<AnalysisFile> {
  const j = parseJson(text)
  if (!j.ok) return j
  const wrong = { ok: false as const, error: '점수-근거 검증 결과가 아닙니다. 검증 도구(ai_work의 analyze.py)가 만든 analysis_<과제>.json이 필요합니다.' }
  if (!isObj(j.data) || !Array.isArray(j.data['results']) || !str(j.data['과제'])) return wrong

  const results: AnalysisResult[] = []
  for (const r of j.data['results']) {
    if (!isObj(r) || !str(r['하위요소'])) return wrong
    const reasons = strList(r['사유'])
    results.push({
      대상자: str(r['대상자']),
      평가자: str(r['평가자']),
      역량: str(r['역량']),
      하위요소: str(r['하위요소']),
      평가자_점수: numOrNull(r['평가자_점수']),
      AI_판단: numOrNull(r['AI_판단']),
      가까운_기준: strOrNull(r['가까운_기준']),
      판단_이유: strOrNull(r['판단_이유']),
      근거_인용: Array.isArray(r['근거_인용']) ? r['근거_인용'].filter(isObj).map((q) => ({ 구분: str(q['구분']), 원문: str(q['원문']) })) : [],
      확신도: numOrNull(r['확신도']),
      사유: reasons,
      상태: statusOf(r['상태'], reasons),
    })
  }
  return { ok: true, data: { 과제: str(j.data['과제']), 모델: str(j.data['모델']), results, 건너뜀: strList(j.data['건너뜀']) } }
}

/** AI 판단 − 평가자 점수. 둘 중 하나라도 없으면 null */
export const analysisGap = (r: Pick<AnalysisResult, '평가자_점수' | 'AI_판단'>) => (r.평가자_점수 !== null && r.AI_판단 !== null ? r.AI_판단 - r.평가자_점수 : null)

/** 검증 도구가 "점수-근거 불일치 의심"으로 표시한 항목인지 */
export const isMismatch = (r: Pick<AnalysisResult, '사유'>) => r.사유.some((s) => s.includes('불일치'))

/** 사람이 봐야 하는 항목: 불일치 의심이거나 확인 필요(AI 판단 못 함 포함) */
export const needsReview = (r: Pick<AnalysisResult, '사유' | '상태'>) => isMismatch(r) || r.상태 === 'warning'

/** "검토함" 표시를 저장하는 키 */
export const analysisKey = (task: string, r: Pick<AnalysisResult, '대상자' | '평가자' | '역량' | '하위요소'>) => `${task}|${r.대상자}|${r.평가자}|${r.역량}|${r.하위요소}`

export function analysisStats(results: AnalysisResult[]) {
  return {
    total: results.length,
    warning: results.filter((r) => r.상태 === 'warning').length,
    mismatch: results.filter(isMismatch).length,
    undecided: results.filter((r) => r.AI_판단 === null).length,
  }
}

/** 차이가 큰 순. 차이를 알 수 없는 항목은 맨 뒤 */
export function sortByGap(results: AnalysisResult[]): AnalysisResult[] {
  const abs = (r: AnalysisResult) => {
    const g = analysisGap(r)
    return g === null ? -1 : Math.abs(g)
  }
  return [...results].sort((a, b) => abs(b) - abs(a))
}

/** 점수를 소수 한 자리까지만 보인다. (4 → 4, 2.5 → 2.5) */
export const showLevel = (v: number | null) => (v === null ? '–' : String(v))

/** 차이를 부호와 함께 (+1.5 / -1 / 0) */
export function showGap(gap: number | null): string {
  if (gap === null) return '–'
  return gap > 0 ? `+${gap}` : String(gap)
}

// ── 코멘트 초안 파일 (제안 형식) ─────────────────────────────────────────
const KIND: Record<string, ParagraphKind> = { 수준: '수준', 강점: '강점', '보완·발전': '보완·발전', 보완: '보완·발전', 발전: '보완·발전', '보완과 발전': '보완·발전' }

const SIGN = (v: unknown): '+' | '-' => (v === '+' ? '+' : '-')

export function parseCommentDrafts(text: string): Parsed<CommentDraftFile> {
  const j = parseJson(text)
  if (!j.ok) return j
  const wrong = { ok: false as const, error: '코멘트 초안 파일이 아닙니다. 형식은 docs.md 5.2의 "코멘트 초안 파일"을 보세요. (최상위에 "대상자별"이 있어야 합니다)' }
  if (!isObj(j.data) || !Array.isArray(j.data['대상자별'])) return wrong

  const people: CommentDraftPerson[] = []
  for (const p of j.data['대상자별']) {
    if (!isObj(p) || !str(p['대상자']) || !Array.isArray(p['역량별'])) return wrong
    const comps = []
    for (const c of p['역량별']) {
      if (!isObj(c) || !str(c['역량']) || !Array.isArray(c['단락'])) return wrong
      const paragraphs = []
      for (const para of c['단락']) {
        if (!isObj(para) || !Array.isArray(para['문장'])) return wrong
        const kind = KIND[str(para['구분'])]
        if (!kind) return { ok: false as const, error: `단락 구분은 수준·강점·보완·발전 중 하나여야 합니다. (받은 값: "${str(para['구분'])}")` }
        paragraphs.push({
          구분: kind,
          문장: para['문장'].filter(isObj).map((x) => ({ 내용: str(x['내용']), 출처: strList(x['출처']) })),
        })
      }
      comps.push({
        역량: str(c['역량']),
        단락: paragraphs,
        반영_안_된_근거: Array.isArray(c['반영_안_된_근거'])
          ? c['반영_안_된_근거'].filter(isObj).map((x) => ({ 출처: str(x['출처']), 구분: SIGN(str(x['구분']).replace('−', '-')), 원문: str(x['원문']), 사유: str(x['사유']) }))
          : [],
        근거_없음: strList(c['근거_없음']),
      })
    }
    people.push({ 대상자: str(p['대상자']), 역량별: comps })
  }
  return { ok: true, data: { 대상자별: people } }
}

const byName = (rows: ScoreRow[]) => new Map(rows.filter((r) => r.type === 'individual').map((r) => [r.name.trim(), r.id]))

/** 파일의 대상자 이름을 평가 기록의 개인 행과 맞춰 코멘트로 바꾼다. 맞는 행이 없는 이름은 unmatched로 돌려준다. */
export function commentDraftsToEntries(file: CommentDraftFile, rows: ScoreRow[]) {
  const ids = byName(rows)
  const entries: Record<string, CommentEntry> = {}
  const unmatched: string[] = []
  for (const p of file.대상자별) {
    const id = ids.get(p.대상자.trim())
    if (!id) {
      unmatched.push(p.대상자)
      continue
    }
    for (const c of p.역량별) {
      const paragraphs: CommentParagraph[] = c.단락.map((x) => ({
        kind: x.구분 as ParagraphKind,
        sentences: x.문장.map((m) => ({ text: m.내용, sources: m.출처 })),
      }))
      entries[commentKey(id, c.역량)] = {
        paragraphs,
        unused: c.반영_안_된_근거.map((u) => ({ source: u.출처, sign: SIGN(u.구분), text: u.원문, reason: u.사유 })),
        missing: c.근거_없음.map((note) => ({ note, resolved: false })),
        status: 'draft',
        origin: 'file',
      }
    }
  }
  return { entries, unmatched }
}

// ── 자기개발 가이드 파일 (제안 형식) ─────────────────────────────────────
export function parseGuideDrafts(text: string): Parsed<GuideDraftFile> {
  const j = parseJson(text)
  if (!j.ok) return j
  const wrong = { ok: false as const, error: '자기개발 가이드 파일이 아닙니다. 형식은 docs.md 5.2의 "자기개발 가이드 파일"을 보세요. (최상위에 "대상자별"이 있어야 합니다)' }
  if (!isObj(j.data) || !Array.isArray(j.data['대상자별'])) return wrong

  const people: GuideDraftPerson[] = []
  for (const p of j.data['대상자별']) {
    if (!isObj(p) || !str(p['대상자']) || !Array.isArray(p['가이드'])) return wrong
    const guides = []
    for (const g of p['가이드']) {
      if (!isObj(g) || !str(g['역량'])) return wrong
      guides.push({ 역량: str(g['역량']), 역량_정의: str(g['역량_정의']), 실천_행동: strList(g['실천_행동']), 현업_적용_과제: strList(g['현업_적용_과제']) })
    }
    people.push({ 대상자: str(p['대상자']), 가이드: guides })
  }
  return { ok: true, data: { 대상자별: people } }
}

export function guideDraftsToEntries(file: GuideDraftFile, rows: ScoreRow[]) {
  const ids = byName(rows)
  const entries: Record<string, GuideEntry> = {}
  const unmatched: string[] = []
  for (const p of file.대상자별) {
    const id = ids.get(p.대상자.trim())
    if (!id) {
      unmatched.push(p.대상자)
      continue
    }
    for (const g of p.가이드) {
      entries[commentKey(id, g.역량)] = { definition: g.역량_정의, actions: g.실천_행동, tasks: g.현업_적용_과제, origin: 'file' }
    }
  }
  return { entries, unmatched }
}
