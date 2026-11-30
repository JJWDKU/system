import { createContext, useContext } from 'react'
import type { Operator } from '../lib/auth'

export interface Auth {
  /** 로그인한 운영자. 로그인 전에는 null */
  operator: Operator | null
  /** 이 브라우저에 등록된 운영자가 있는지 (처음이면 등록 화면부터 보여 준다) */
  hasAccounts: boolean
  login: (loginId: string, password: string, remember: boolean) => Promise<void>
  /** code는 운영자 등록 코드 (서버에 DB가 있을 때만 씀) */
  register: (name: string, loginId: string, password: string, code?: string) => Promise<void>
  /** 운영자 등록 방식. open = 바로 등록, code = 등록 코드 필요, closed = 등록 닫힘 */
  signup: 'open' | 'code' | 'closed'
  /** 데모로 바로 들어가기를 보여 줄지 (서버 DB를 쓸 때는 숨김) */
  demoLogin: boolean
  logout: () => void
  /** 저장 위치를 확인하는 동안 false (서버에 DB가 있는지 묻는 중) */
  ready: boolean
  /** 서버에 저장할 때 쓰는 로그인 토큰. 서버에 DB가 없으면 null이고 이 브라우저에 저장한다. */
  serverToken: string | null
  /** 공동 작업 공간: 서버의 모든 운영자가 같은 고객사·프로젝트를 함께 본다 */
  shared: boolean
}

export const AuthContext = createContext<Auth | null>(null)

export function useAuth(): Auth {
  const a = useContext(AuthContext)
  if (!a) throw new Error('useAuth는 AuthProvider 안에서만 쓸 수 있습니다.')
  return a
}
