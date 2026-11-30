// 대시보드의 "대상자 찾기": 고객사를 먼저 고르고, 그 고객사 안에서만 대상자 이름을 찾는다.
// 고객사를 고르기 전에는 이름을 돌려주지 않는다. (다른 고객사의 대상자 이름이 섞여 보이면 안 된다)
import type { Company, EvaluationProject, ScoreRow } from '../types/domain'

const norm = (s: string) => s.replace(/\s+/g, '').toLowerCase()

/** 고객사 이름으로 거르기. 빈 검색어면 전부 */
export function matchCompanies(companies: readonly Company[], q: string): Company[] {
  const n = norm(q)
  return n ? companies.filter((c) => norm(c.name).includes(n)) : [...companies]
}

export interface PersonHit {
  project: EvaluationProject
  row: ScoreRow
}

/** 고른 고객사의 프로젝트에서 개인 행(평균 행 제외)만 이름으로 찾는다. 고객사가 없거나 검색어가 비면 빈 목록 */
export function findPeople(projects: readonly EvaluationProject[], companyId: string | null, q: string): PersonHit[] {
  const n = norm(q)
  if (!companyId || !n) return []
  return projects
    .filter((p) => p.companyId === companyId)
    .flatMap((p) => p.rows.filter((r) => r.type === 'individual' && norm(r.name).includes(n)).map((row) => ({ project: p, row })))
}

/** 연관검색어에서 굵게 보일 부분. 띄어쓰기·대소문자를 무시하고 찾은 범위를 원래 글자 위치로 돌려준다 */
export function matchRange(text: string, q: string): [number, number] | null {
  const n = norm(q)
  if (!n) return null
  const idx: number[] = []
  let flat = ''
  for (let i = 0; i < text.length; i++) {
    if (/\s/.test(text[i])) continue
    idx.push(i)
    flat += text[i].toLowerCase()
  }
  const at = flat.indexOf(n)
  return at < 0 ? null : [idx[at], idx[at + n.length - 1] + 1]
}
