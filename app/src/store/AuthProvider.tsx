import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { api, authApi } from '../api/client'
import { findOperator, hasOperators, loginOperator, registerOperator, type KeyValue, type Operator } from '../lib/auth'
import { markEntered } from '../lib/startPage'
import { AuthContext, type Auth } from './authContext'

// 로그인 상태. 기본은 브라우저 탭을 닫으면 로그아웃(sessionStorage), "로그인 유지"를 고르면 다음에도 유지(localStorage).
// 서버에 DB가 있으면(health().db) 운영자 계정은 서버 DB에 있고, 여기에는 서버가 준 토큰만 둔다.
// 서버에 DB가 없으면 예전처럼 이 브라우저(localStorage)에 계정을 둔다.
const SESSION_KEY = 'fniedu-demo3:session'
const TOKEN_KEY = 'fniedu-demo3:token'

const local: KeyValue = {
  get: (k) => {
    try {
      return localStorage.getItem(k)
    } catch {
      return null
    }
  },
  set: (k, v) => {
    try {
      localStorage.setItem(k, v)
    } catch {
      // 저장소를 못 쓰면 이번 탭에서만 유지된다.
    }
  },
}

function readSession(key = SESSION_KEY): string | null {
  try {
    return sessionStorage.getItem(key) ?? localStorage.getItem(key)
  } catch {
    return null
  }
}

function writeSession(id: string | null, remember: boolean, key = SESSION_KEY) {
  try {
    sessionStorage.removeItem(key)
    localStorage.removeItem(key)
    if (id) (remember ? localStorage : sessionStorage).setItem(key, id)
  } catch {
    // 저장소를 못 쓰면 새로고침 때 다시 로그인한다.
  }
}

export default function AuthProvider({ children }: { children: ReactNode }) {
  const [mode, setMode] = useState<'checking' | 'server' | 'local'>('checking')
  const [token, setToken] = useState<string | null>(null)
  const [operator, setOperator] = useState<Operator | null>(null)
  const [hasAccounts, setHasAccounts] = useState(() => hasOperators(local))
  const [signup, setSignup] = useState<'open' | 'code' | 'closed'>('open')
  const [shared, setShared] = useState(false)

  // 처음 한 번: 서버에 DB가 있는지 묻고 저장 위치를 정한다.
  useEffect(() => {
    const live = { on: true }
    ;(async () => {
      const health = await api.health()
      if (health?.db) {
        const saved = readSession(TOKEN_KEY)
        const op = saved ? await authApi.me(saved) : null
        if (!live.on) return
        if (!op) writeSession(null, false, TOKEN_KEY)
        setToken(op ? saved : null)
        setOperator(op)
        setHasAccounts(true)
        setSignup(health.signup ?? 'closed')
        setShared(!!health.shared)
        setMode('server')
      } else {
        if (!live.on) return
        const id = readSession()
        setOperator(id ? findOperator(local, id) : null)
        setMode('local')
      }
    })()
    return () => {
      live.on = false
    }
  }, [])

  const auth = useMemo<Auth>(
    () => ({
      operator,
      hasAccounts,
      ready: mode !== 'checking',
      serverToken: mode === 'server' ? token : null,
      signup: mode === 'server' ? signup : 'open',
      demoLogin: mode === 'local',
      shared: mode === 'server' && shared,
      async login(loginId, password, remember) {
        if (mode === 'server') {
          const r = await authApi.login(loginId, password, remember)
          writeSession(r.token, remember, TOKEN_KEY)
          setToken(r.token)
          setOperator(r.operator)
          return
        }
        const op = await loginOperator(local, loginId, password)
        writeSession(op.id, remember)
        setOperator(op)
      },
      async register(name, loginId, password, code = '') {
        if (mode === 'server') {
          const r = await authApi.register(name, loginId, password, code)
          writeSession(r.token, false, TOKEN_KEY)
          setToken(r.token)
          setOperator(r.operator)
          return
        }
        const op = await registerOperator(local, name, loginId, password)
        writeSession(op.id, false)
        setHasAccounts(true)
        setOperator(op)
      },
      logout() {
        markEntered(null)
        if (mode === 'server' && token) void authApi.logout(token)
        writeSession(null, false, TOKEN_KEY)
        writeSession(null, false)
        setToken(null)
        setOperator(null)
      },
    }),
    [operator, hasAccounts, mode, token, signup, shared],
  )

  return <AuthContext value={auth}>{children}</AuthContext>
}
