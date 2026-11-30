import type { StoreState } from '../store/context'
import type { EvaluationProject } from '../types/domain'

// 서버 저장용: 직전에 저장한 작업 공간(prev)과 지금(next)을 비교해 바뀐 것만 고른다.
// 서버(/api/workspace/changes, server/app/store.py apply_changes)는 이것만 그 테이블의 그 줄에 반영한다.
// - upsert: 새로 생기거나 내용·순서가 바뀐 것 (sort = 목록 안 순서)
// - delete: 없어진 것. 지워진 프로젝트에 딸린 항목·점수·코멘트·가이드는 서버가 함께 지우므로 따로 보내지 않는다.
// 비교는 JSON 문자열로 한다. 같은 내용인데 칸 순서만 다르면 upsert가 한 번 더 갈 뿐 데이터는 틀리지 않는다.

type Obj = Record<string, unknown>

export interface Ops<U, D> {
  upsert: U[]
  delete: D[]
}

export interface WorkspaceChanges {
  companies: Ops<{ sort: number; data: Obj }, string>
  projects: Ops<{ sort: number; data: Obj }, string>
  rubricItems: Ops<{ projectId: string; sort: number; data: Obj }, { projectId: string; id: string }>
  scoreRows: Ops<{ projectId: string; sort: number; data: Obj }, { projectId: string; id: string }>
  comments: Ops<{ projectId: string; key: string; data: Obj }, { projectId: string; key: string }>
  guides: Ops<{ projectId: string; key: string; data: Obj }, { projectId: string; key: string }>
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

/** 프로젝트 표에 들어가는 부분: 딸린 목록(항목·점수·코멘트·가이드)을 뺀 나머지 */
export function projectMeta(p: EvaluationProject): Obj {
  const { rows: _r, comments: _c, guides: _g, rubric, ...rest } = p
  void _r
  void _c
  void _g
  return { ...rest, rubric: { name: rubric.name, bei: rubric.bei } }
}

/** id가 있는 목록: 순서(sort)까지 같아야 같은 것으로 본다 */
function diffList<T extends { id: string }>(prev: T[], next: T[]) {
  const before = new Map(prev.map((x, i) => [x.id, { x, i }]))
  const upsert: { sort: number; data: Obj }[] = []
  next.forEach((x, i) => {
    const b = before.get(x.id)
    if (!b || b.i !== i || !same(b.x, x)) upsert.push({ sort: i, data: x as unknown as Obj })
  })
  const ids = new Set(next.map((x) => x.id))
  return { upsert, delete: prev.filter((x) => !ids.has(x.id)).map((x) => x.id) }
}

function diffMap(prev: Record<string, unknown>, next: Record<string, unknown>) {
  const upsert = Object.entries(next)
    .filter(([k, v]) => !(k in prev) || !same(prev[k], v))
    .map(([key, data]) => ({ key, data: data as Obj }))
  const del = Object.keys(prev).filter((k) => !(k in next))
  return { upsert, delete: del }
}

/** 바뀐 것이 없으면 null */
export function diffWorkspace(prev: StoreState, next: StoreState): WorkspaceChanges | null {
  const ch: WorkspaceChanges = {
    companies: { upsert: [], delete: [] },
    projects: { upsert: [], delete: [] },
    rubricItems: { upsert: [], delete: [] },
    scoreRows: { upsert: [], delete: [] },
    comments: { upsert: [], delete: [] },
    guides: { upsert: [], delete: [] },
  }
  const co = diffList(prev.companies, next.companies)
  ch.companies = { upsert: co.upsert, delete: co.delete }

  const metaPrev = prev.projects.map((p) => ({ ...projectMeta(p), id: p.id }))
  const metaNext = next.projects.map((p) => ({ ...projectMeta(p), id: p.id }))
  const pr = diffList(metaPrev, metaNext)
  ch.projects = { upsert: pr.upsert, delete: pr.delete }

  const oldById = new Map(prev.projects.map((p) => [p.id, p]))
  for (const p of next.projects) {
    const o = oldById.get(p.id)
    const items = diffList(o?.rubric.items ?? [], p.rubric.items)
    ch.rubricItems.upsert.push(...items.upsert.map((x) => ({ projectId: p.id, ...x })))
    ch.rubricItems.delete.push(...items.delete.map((id) => ({ projectId: p.id, id })))
    const rows = diffList(o?.rows ?? [], p.rows)
    ch.scoreRows.upsert.push(...rows.upsert.map((x) => ({ projectId: p.id, ...x })))
    ch.scoreRows.delete.push(...rows.delete.map((id) => ({ projectId: p.id, id })))
    const cm = diffMap(o?.comments ?? {}, p.comments)
    ch.comments.upsert.push(...cm.upsert.map((x) => ({ projectId: p.id, ...x })))
    ch.comments.delete.push(...cm.delete.map((key) => ({ projectId: p.id, key })))
    const gd = diffMap(o?.guides ?? {}, p.guides)
    ch.guides.upsert.push(...gd.upsert.map((x) => ({ projectId: p.id, ...x })))
    ch.guides.delete.push(...gd.delete.map((key) => ({ projectId: p.id, key })))
  }

  const empty = Object.values(ch).every((o) => !o.upsert.length && !o.delete.length)
  return empty && prev.activeProjectId === next.activeProjectId ? null : ch
}

/** 서버(apply_changes)가 하는 일을 화면에서 그대로: 이전 상태 + 바뀐 것 → 저장된 상태.
 *  공동 작업에서 저장이 409로 거절되면, 남이 먼저 저장한 최신 내용 위에 내 변경을 다시 얹을 때 쓴다. */
export function applyChanges(prev: StoreState, ch: WorkspaceChanges, active: string | null): StoreState {
  const companies = new Map(prev.companies.map((c, i) => [c.id, { sort: i, data: c as unknown as Obj }]))
  const metas = new Map(prev.projects.map((p, i) => [p.id, { sort: i, data: projectMeta(p) }]))
  const items = new Map<string, Map<string, { sort: number; data: Obj }>>()
  const rows = new Map<string, Map<string, { sort: number; data: Obj }>>()
  const comments = new Map<string, Map<string, Obj>>()
  const guides = new Map<string, Map<string, Obj>>()
  const sub = <V,>(m: Map<string, Map<string, V>>, pid: string) => m.get(pid) ?? m.set(pid, new Map()).get(pid)!
  for (const p of prev.projects) {
    p.rubric.items.forEach((x, i) => sub(items, p.id).set(x.id, { sort: i, data: x as unknown as Obj }))
    p.rows.forEach((x, i) => sub(rows, p.id).set(x.id, { sort: i, data: x as unknown as Obj }))
    Object.entries(p.comments).forEach(([k, v]) => sub(comments, p.id).set(k, v as unknown as Obj))
    Object.entries(p.guides).forEach(([k, v]) => sub(guides, p.id).set(k, v as unknown as Obj))
  }
  ch.companies.upsert.forEach((x) => companies.set(String(x.data.id), x))
  ch.projects.upsert.forEach((x) => metas.set(String(x.data.id), x))
  ch.rubricItems.upsert.forEach((x) => sub(items, x.projectId).set(String(x.data.id), x))
  ch.scoreRows.upsert.forEach((x) => sub(rows, x.projectId).set(String(x.data.id), x))
  ch.comments.upsert.forEach((x) => sub(comments, x.projectId).set(x.key, x.data))
  ch.guides.upsert.forEach((x) => sub(guides, x.projectId).set(x.key, x.data))
  ch.rubricItems.delete.forEach((x) => sub(items, x.projectId).delete(x.id))
  ch.scoreRows.delete.forEach((x) => sub(rows, x.projectId).delete(x.id))
  ch.comments.delete.forEach((x) => sub(comments, x.projectId).delete(x.key))
  ch.guides.delete.forEach((x) => sub(guides, x.projectId).delete(x.key))
  ch.projects.delete.forEach((id) => {
    metas.delete(id)
    items.delete(id)
    rows.delete(id)
    comments.delete(id)
    guides.delete(id)
  })
  ch.companies.delete.forEach((id) => companies.delete(id))
  const bySort = <V extends { sort: number }>(m?: Map<string, V>) => [...(m?.values() ?? [])].sort((a, b) => a.sort - b.sort)
  return {
    companies: bySort(companies).map((x) => x.data) as unknown as StoreState['companies'],
    projects: bySort(metas).map(({ data }) => {
      const id = String(data.id)
      const r = data.rubric as { name: string; bei: boolean }
      return {
        ...data,
        rubric: { ...r, items: bySort(items.get(id)).map((x) => x.data) },
        rows: bySort(rows.get(id)).map((x) => x.data),
        comments: Object.fromEntries(comments.get(id) ?? []),
        guides: Object.fromEntries(guides.get(id) ?? []),
      } as unknown as EvaluationProject
    }),
    activeProjectId: active,
  }
}

