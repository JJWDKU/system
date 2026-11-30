// 코멘트·자기개발 가이드를 다루는 보조 함수. 고객 확정 규칙(전성재 docs/comment_rules.md)을 화면에서 확인하는 데 쓴다.
import type { CommentEntry, CommentParagraph, GuideEntry, Rubric } from '../types/domain'
import { levelSentence } from './scale5'

/** 분량 경고 기준(공백 포함): 200자 미만 또는 360자 초과. 목표는 230~330자. */
export const LENGTH_WARN_MIN = 200
export const LENGTH_WARN_MAX = 360
export const LENGTH_TARGET = '230~330자'

/** 평가표의 역량 이름. 처음 나온 순서대로, 중복 없이 */
export const competenciesOf = (rubric: Rubric): string[] => [...new Set(rubric.items.map((it) => it.competency))]

export const paragraphText = (p: CommentParagraph) =>
  p.sentences
    .map((s) => s.text.trim())
    .filter(Boolean)
    .join(' ')

/** 코멘트 전체 글. 문단 사이는 줄바꿈 */
export const commentText = (e: CommentEntry) =>
  e.paragraphs
    .map(paragraphText)
    .filter(Boolean)
    .join('\n')

/** 코멘트 글자 수 (공백 포함, 줄바꿈 제외) */
export const commentLength = (e: CommentEntry) => commentText(e).replace(/\n/g, ' ').length

/** 분량이 기준을 벗어나면 안내 문장, 아니면 빈 문자열 */
export function lengthWarning(n: number): string {
  if (n === 0) return ''
  if (n < LENGTH_WARN_MIN) return `${LENGTH_WARN_MIN}자 미만입니다. (목표 ${LENGTH_TARGET})`
  if (n > LENGTH_WARN_MAX) return `${LENGTH_WARN_MAX}자를 넘었습니다. (목표 ${LENGTH_TARGET})`
  return ''
}

export const unresolvedMissing = (e: CommentEntry) => e.missing.filter((m) => !m.resolved).length

/** 확정할 수 없는 이유. 확정할 수 있으면 빈 문자열 */
export function confirmBlocker(e: CommentEntry): string {
  if (!commentText(e)) return '코멘트 문장이 없습니다.'
  const n = unresolvedMissing(e)
  if (n > 0) return `"근거 없음, 검토 필요" ${n}건을 먼저 처리해야 합니다.`
  return ''
}

/** 직접 작성 시작: 첫 문장은 점수 구간 표에서 정하고, 강점·보완은 비워 둔다. */
export function newManualComment(competency: string, score: number | null): CommentEntry {
  const first = levelSentence(competency, score)
  return {
    paragraphs: [
      { kind: '수준', sentences: first ? [{ text: first, sources: [] }] : [] },
      { kind: '강점', sentences: [] },
      { kind: '보완·발전', sentences: [] },
    ],
    unused: [],
    missing: [],
    status: 'draft',
    origin: 'manual',
  }
}

export const emptyGuide = (definition = ''): GuideEntry => ({ definition, actions: [], tasks: [], origin: 'manual' })

/** 가이드 글자 수 (역량 1개당 A4 세로 1/3 분량을 가늠하는 용도) */
export const guideLength = (g: GuideEntry) => [g.definition, ...g.actions, ...g.tasks].join('').replace(/\s/g, '').length
