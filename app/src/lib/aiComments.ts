import type { FeedbackResult } from '../types/api'
import type { CommentEntry, CommentSentence, GuideEntry } from '../types/domain'
import { restoreNames } from './anonymize'

// 서버 AI(/api/feedback)가 쓴 문장을 코멘트 3문단(수준 · 강점 · 보완·발전)으로 나눈다.
// - 수준 문장은 AI가 아니라 점수 구간 표(scale5 levelSentence)에서 정한다. (고객 확정 규칙)
// - 역량 문단의 나머지 문장은 보완을 권하는 말(다만 · 보완 · 필요가 있 · 요구 · 한다면 · 바랍니다 등)이 있으면 보완·발전, 아니면 강점.
// - 대상자는 라벨로만 보냈으므로 받은 문장 속 라벨을 실명으로 되돌린다.
// AI는 점수만 보고 쓴다(평가자 근거를 받지 않음). 그래서 출처 번호는 비워 두고, 검수할 때 근거와 맞는지 꼭 확인해야 한다.
// "필요성"처럼 강점 문장에도 나오는 낱말은 빼고, 보완을 권하는 말투만 고른다
const DEV = /^(다만|그러나|하지만|반면|앞으로|향후)|보완|필요(가|합니다|할|해|함)|요구|바랍니다|한다면|권장|개선이/

export function splitSentences(text: string): string[] {
  return text
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter(Boolean)
}

export function feedbackToEntries(
  res: FeedbackResult,
  comps: string[],
  level: (competency: string) => string,
  label: string,
  name: string,
): { comments: Record<string, CommentEntry>; guides: Record<string, GuideEntry> } {
  const data = restoreNames(res.data, label, name)
  const comments: Record<string, CommentEntry> = {}
  const guides: Record<string, GuideEntry> = {}
  for (const c of comps) {
    const first = level(c)
    const rest = splitSentences(data.competencies?.[c] ?? '').filter((s) => !first || !s.startsWith(`${c} 역량은`))
    const toS = (text: string): CommentSentence => ({ text, sources: [] })
    comments[c] = {
      paragraphs: [
        { kind: '수준', sentences: first ? [toS(first)] : [] },
        { kind: '강점', sentences: rest.filter((s) => !DEV.test(s)).map(toS) },
        { kind: '보완·발전', sentences: rest.filter((s) => DEV.test(s)).map(toS) },
      ],
      unused: [],
      missing: [],
      status: 'draft',
      origin: 'ai',
    }
    const g = data.guides?.[c]
    if (g && ((g.actions?.length ?? 0) > 0 || (g.tasks?.length ?? 0) > 0)) {
      guides[c] = { definition: '', actions: g.actions ?? [], tasks: g.tasks ?? [], origin: 'ai' }
    }
  }
  return { comments, guides }
}
