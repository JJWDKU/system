import { createContext, useContext } from 'react'
import { competenciesOf } from '../lib/comments'
import { commentKey, type Company, type EvaluationProject, type ProjectStatus, type TargetLevel } from '../types/domain'

export interface StoreState {
  companies: Company[]
  projects: EvaluationProject[]
  /** 지금 작업 중인 평가 프로젝트 */
  activeProjectId: string | null
}

/** 저장 상태 (헤더·시작 화면에 보여 준다) */
export interface SyncInfo {
  /** browser = 이 브라우저에만 저장, server = 서버 DB에 저장 */
  mode: 'browser' | 'server'
  /** 공동 작업 공간: 다른 운영자와 같은 고객사·프로젝트를 함께 본다 */
  shared: boolean
  status: 'loading' | 'saved' | 'saving' | 'error'
  /** 오류 문장 (status === 'error') */
  message: string
  /** 마지막으로 서버에 저장되었거나 불러온 시각(ms) */
  at: number | null
  /** 다른 운영자의 변경을 불러왔을 때 그 운영자 이름 */
  pulledFrom: string | null
}

export interface Store extends StoreState {
  sync: SyncInfo
  activeProject: EvaluationProject | null
  activeCompany: Company | null
  addCompany: (name: string) => Company
  renameCompany: (id: string, name: string) => void
  removeCompany: (id: string) => void
  addProject: (companyId: string, title: string, targetLevel: TargetLevel) => EvaluationProject
  removeProject: (id: string) => void
  selectProject: (id: string) => void
  /** 지금 작업 중인 프로젝트를 고친다. fn은 바꿀 필드만 돌려준다. */
  patchActive: (fn: (p: EvaluationProject) => Partial<EvaluationProject>) => void
  /** 작업 중이 아닌 프로젝트도 고친다 (대시보드에서 마감일 바꾸기 등) */
  patchProject: (id: string, fn: (p: EvaluationProject) => Partial<EvaluationProject>) => void
}

export const StoreContext = createContext<Store | null>(null)

export function useStore(): Store {
  const s = useContext(StoreContext)
  if (!s) throw new Error('useStore는 ProjectStoreProvider 안에서만 쓸 수 있습니다.')
  return s
}

/** 저장된 데이터로 정하는 진행 단계 */
export function projectStatus(p: EvaluationProject): ProjectStatus {
  if (!p.rubric.items.length) return '기준 설정'
  const people = p.rows.filter((r) => r.type === 'individual')
  if (!people.length) return '데이터 입력'
  const comps = competenciesOf(p.rubric)
  const done = people.every((r) => comps.every((c) => p.comments[commentKey(r.id, c)]?.status === 'confirmed'))
  return done ? '리포트 완료' : '코멘트 검토'
}

export const STATUS_ORDER: ProjectStatus[] = ['기준 설정', '데이터 입력', '코멘트 검토', '리포트 완료']

/** 단계별로 다음에 갈 화면 */
export const NEXT_ROUTE: Record<ProjectStatus, { to: string; label: string }> = {
  '기준 설정': { to: '/criteria', label: '평가 기준 만들기' },
  '데이터 입력': { to: '/upload', label: '평가 데이터 넣기' },
  '코멘트 검토': { to: '/comments', label: '코멘트 검토하기' },
  '리포트 완료': { to: '/reports', label: '보고서 보기' },
}
