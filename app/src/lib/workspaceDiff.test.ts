import { describe, expect, it } from 'vitest'
import type { StoreState } from '../store/context'
import type { EvaluationProject } from '../types/domain'
import { applyChanges as apply, diffWorkspace } from './workspaceDiff'

const project = (id: string, companyId: string): EvaluationProject => ({
  id,
  companyId,
  title: `프로젝트 ${id}`,
  targetLevel: '팀장급',
  rubric: { name: '평가표', bei: false, items: [{ id: `${id}-i1`, competency: '의사소통', name: '경청', max: 5 }] },
  rows: [{ id: `${id}-r1`, name: '대상자 A', type: 'individual', scores: { [`${id}-i1`]: 4 } }],
  comments: {},
  guides: {},
  rankPolicy: 'convert',
  pipeline: {},
  createdAt: '2026-11-14',
})

const base = (): StoreState => ({
  companies: [{ id: 'c1', name: '가상고객사', createdAt: '2026-11-14' }],
  projects: [project('p1', 'c1')],
  activeProjectId: 'p1',
})

const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x))

describe('diffWorkspace: 바뀐 것만 고르기', () => {
  it('바뀐 게 없으면 null', () => {
    expect(diffWorkspace(base(), base())).toBeNull()
  })

  it('코멘트 하나만 고치면 그 코멘트만 보낸다', () => {
    const a = base()
    a.projects[0].comments['p1-r1|의사소통'] = { paragraphs: [], unused: [], missing: [], status: 'draft', origin: 'file' }
    const b = clone(a)
    b.projects[0].comments['p1-r1|의사소통'].status = 'confirmed'
    const ch = diffWorkspace(a, b)!
    expect(ch.comments.upsert).toHaveLength(1)
    expect(ch.projects.upsert).toHaveLength(0)
    expect(ch.scoreRows.upsert).toHaveLength(0)
    expect(apply(a, ch, b.activeProjectId)).toEqual(b)
  })

  it('지운 프로젝트의 딸린 것은 따로 보내지 않는다 (서버가 함께 지움)', () => {
    const a = base()
    a.projects.push(project('p2', 'c1'))
    const b = clone(a)
    b.projects = [b.projects[0]]
    const ch = diffWorkspace(a, b)!
    expect(ch.projects.delete).toEqual(['p2'])
    expect(ch.rubricItems.delete).toHaveLength(0)
    expect(apply(a, ch, b.activeProjectId)).toEqual(b)
  })

  it('항목을 지우면 뒤 항목의 순서(sort)도 다시 보낸다', () => {
    const a = base()
    a.projects[0].rubric.items.push({ id: 'p1-i2', competency: '의사소통', name: '전달', max: 5 })
    const b = clone(a)
    b.projects[0].rubric.items.shift()
    const ch = diffWorkspace(a, b)!
    expect(ch.rubricItems.delete).toEqual([{ projectId: 'p1', id: 'p1-i1' }])
    expect(ch.rubricItems.upsert.map((x) => x.sort)).toEqual([0])
    expect(apply(a, ch, b.activeProjectId)).toEqual(b)
  })

  it('무작위로 여러 번 고쳐도 이전 + 바뀐 것 = 지금', () => {
    let seed = 7
    const rnd = (n: number) => ((seed = (seed * 1103515245 + 12345) % 2147483648), seed % n)
    let prev = base()
    for (let step = 0; step < 300; step++) {
      const next = clone(prev)
      for (let k = 0; k < 1 + rnd(3); k++) {
        const ps = next.projects
        const p = ps.length ? ps[rnd(ps.length)] : null
        switch (rnd(12)) {
          case 0: next.companies.push({ id: `c${step}-${k}`, name: `고객사${step}`, createdAt: '2026-11-14' }); break
          case 1: if (next.companies.length > 1) next.companies.splice(rnd(next.companies.length), 1); break
          case 2: ps.push(project(`p${step}-${k}`, next.companies[0]?.id ?? 'c1')); break
          case 3: if (ps.length) ps.splice(rnd(ps.length), 1); break
          case 4: if (p) p.title = `제목 ${step}`; break
          case 5: if (p) p.rubric.items.push({ id: `i${step}-${k}`, competency: '전략', name: `항목${step}`, max: 5 }); break
          case 6: if (p && p.rubric.items.length) p.rubric.items.splice(rnd(p.rubric.items.length), 1); break
          case 7: if (p) p.rows.push({ id: `r${step}-${k}`, name: `대상자 ${step}`, type: 'individual', scores: {} }); break
          case 8: if (p && p.rows.length) p.rows[rnd(p.rows.length)].scores = { x: rnd(5) + 1, y: null }; break
          case 9: if (p) p.comments[`r${rnd(3)}|역량${rnd(3)}`] = { paragraphs: [{ kind: '수준', sentences: [{ text: `문장${step}`, sources: [] }] }], unused: [], missing: [], status: rnd(2) ? 'draft' : 'confirmed', origin: 'file' }; break
          case 10: if (p) { const keys = Object.keys(p.comments); if (keys.length) delete p.comments[keys[rnd(keys.length)]] } break
          case 11: if (p) { if (rnd(2)) p.guides[`r${rnd(3)}|역량${rnd(3)}`] = { definition: `정의${step}`, actions: ['a'], tasks: ['t'], origin: 'manual' }; else { const keys = Object.keys(p.guides); if (keys.length) delete p.guides[keys[rnd(keys.length)]] } } break
        }
        next.activeProjectId = ps.length ? ps[rnd(ps.length)].id : null
      }
      const ch = diffWorkspace(prev, next)
      const saved = ch ? apply(prev, ch, next.activeProjectId) : prev
      expect(saved).toEqual(next)
      prev = next
    }
  })
})

describe('applyChanges: 공동 작업에서 내 변경을 남의 최신 내용 위에 다시 얹기', () => {
  it('다른 운영자가 다른 고객사를 더하는 사이 내가 코멘트를 확정해도 둘 다 남는다', () => {
    const saved = base()
    saved.projects[0].comments['p1-r1|의사소통'] = { paragraphs: [], unused: [], missing: [], status: 'draft', origin: 'file' }
    // 나: 코멘트 확정
    const mine = clone(saved)
    mine.projects[0].comments['p1-r1|의사소통'].status = 'confirmed'
    // 남: 고객사 추가 + 프로젝트 제목 변경 (서버에 먼저 저장됨)
    const theirs = clone(saved)
    theirs.companies.push({ id: 'c2', name: '예시물산', createdAt: '2026-11-18' })
    theirs.projects[0].title = '새 제목'
    const pending = diffWorkspace(saved, mine)!
    const merged = apply(theirs, pending, mine.activeProjectId)
    expect(merged.companies.map((c) => c.name)).toEqual(['가상고객사', '예시물산'])
    expect(merged.projects[0].title).toBe('새 제목')
    expect(merged.projects[0].comments['p1-r1|의사소통'].status).toBe('confirmed')
  })

  it('같은 칸을 둘 다 고치면 나중에 저장한 사람(나) 것이 남는다', () => {
    const saved = base()
    const mine = clone(saved)
    mine.projects[0].rows[0].scores = { 'p1-i1': 3 }
    const theirs = clone(saved)
    theirs.projects[0].rows[0].scores = { 'p1-i1': 5 }
    const merged = apply(theirs, diffWorkspace(saved, mine)!, 'p1')
    expect(merged.projects[0].rows[0].scores['p1-i1']).toBe(3)
  })
})
