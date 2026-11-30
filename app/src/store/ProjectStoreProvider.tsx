import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { ConflictError, authApi } from '../api/client'
import { today, uid } from '../lib/ids'
import { applyChanges, diffWorkspace } from '../lib/workspaceDiff'
import type { EvaluationProject } from '../types/domain'
import { StoreContext, type Store, type StoreState, type SyncInfo } from './context'

// 고객사·평가 프로젝트를 저장한다. 고객사별로 프로젝트가 나뉜다.
// - 서버에 DB가 있으면(remoteToken) 서버에 저장한다. 처음에 전체를 불러오고, 그 뒤로는 바뀐 것만 보낸다
//   (lib/workspaceDiff.ts, dev 브랜치 eval-board와 같은 방식).
// - 공동 작업 공간(shared)이면 운영자 여러 명이 같은 작업 공간을 함께 쓴다.
//   · 몇 초마다 서버 버전을 묻고, 남이 저장했고 내게 안 보낸 변경이 없으면 최신 내용을 불러온다.
//   · 내가 저장하려는데 남이 먼저 저장했으면(409) 최신 내용을 불러와 그 위에 내 변경을 다시 얹어 보낸다.
//     같은 칸을 둘 다 고쳤으면 나중에 저장한 쪽이 남는다.
//   · 지금 작업 중인 프로젝트(activeProjectId)는 운영자마다 따로다(이 브라우저에 둔다).
// - 서버 DB가 없으면 이 브라우저(localStorage)에 저장한다. 저장 키는 운영자마다 다르다(lib/auth.ts dataKeyFor).
const EMPTY: StoreState = { companies: [], projects: [], activeProjectId: null }
const SAVE_DELAY_MS = 600
const PULL_EVERY_MS = 5000

// 예전에 저장한 프로젝트에는 pipeline·comments·guides가 없을 수 있다.
function normalize(s: StoreState | null): StoreState {
  if (s && Array.isArray(s.companies) && Array.isArray(s.projects))
    return { ...s, projects: s.projects.map((p) => ({ ...p, pipeline: p.pipeline ?? {}, comments: p.comments ?? {}, guides: p.guides ?? {} })) }
  return EMPTY
}

function load(key: string): StoreState {
  try {
    return normalize(JSON.parse(localStorage.getItem(key) ?? 'null') as StoreState | null)
  } catch {
    // 저장소를 못 쓰면 빈 상태로 시작한다.
    return EMPTY
  }
}

const activeKey = (storageKey: string) => `${storageKey}:active`
function readActive(storageKey: string): string | null {
  try {
    return localStorage.getItem(activeKey(storageKey))
  } catch {
    return null
  }
}

/** 공동 작업: 서버가 준 상태에 내 "지금 프로젝트"를 씌운다 (없어진 프로젝트면 첫 프로젝트) */
function withActive(s: StoreState, active: string | null): StoreState {
  const ok = active && s.projects.some((p) => p.id === active)
  return { ...s, activeProjectId: ok ? active : (s.projects[0]?.id ?? null) }
}

export default function ProjectStoreProvider({
  storageKey,
  operatorName,
  remoteToken = null,
  shared = false,
  children,
}: {
  storageKey: string
  operatorName: string
  /** 서버 DB에 저장할 때의 로그인 토큰. null이면 브라우저에 저장 */
  remoteToken?: string | null
  /** 공동 작업 공간 */
  shared?: boolean
  children: ReactNode
}) {
  const [state, setState] = useState<StoreState>(() => (remoteToken ? EMPTY : load(storageKey)))
  const [loaded, setLoaded] = useState(!remoteToken)
  const [sync, setSync] = useState<SyncInfo>({
    mode: remoteToken ? 'server' : 'browser',
    shared: !!remoteToken && shared,
    status: remoteToken ? 'loading' : 'saved',
    message: '',
    at: null,
    pulledFrom: null,
  })
  const version = useRef(0)
  /** 서버에 마지막으로 저장된(또는 불러온) 상태. 다음 저장 때 이것과 비교해 바뀐 것만 보낸다. */
  const lastSaved = useRef<StoreState>(EMPTY)
  const current = useRef<StoreState>(state)
  current.current = state
  const queue = useRef<Promise<void>>(Promise.resolve())

  const mark = (patch: Partial<SyncInfo>) => setSync((s) => ({ ...s, ...patch }))

  /** 남이 먼저 저장했을 때: 최신을 불러와 내 변경(snapshot까지)을 얹고, 그 뒤에 고친 것도 살린다 */
  async function rebase(token: string, snapshot: StoreState) {
    const pending = diffWorkspace(lastSaved.current, snapshot)
    const r = await authApi.loadWorkspace(token)
    const remote = withActive(normalize(r.data), snapshot.activeProjectId)
    const merged = pending ? applyChanges(remote, pending, snapshot.activeProjectId) : remote
    let v = r.version
    if (pending) v = await authApi.saveChanges(token, pending, snapshot.activeProjectId, r.version)
    version.current = v
    lastSaved.current = merged
    const later = diffWorkspace(snapshot, current.current)
    setState(later ? applyChanges(merged, later, current.current.activeProjectId) : merged)
  }

  async function saveNow(token: string, snapshot: StoreState) {
    mark({ status: 'saving' })
    try {
      if (version.current === 0) {
        version.current = await authApi.saveWorkspace(token, snapshot, 0)
      } else {
        const changes = diffWorkspace(lastSaved.current, snapshot)
        if (!changes) return mark({ status: 'saved' })
        try {
          version.current = await authApi.saveChanges(token, changes, snapshot.activeProjectId, version.current)
        } catch (e) {
          if (e instanceof ConflictError) {
            if (!shared) throw e
            await rebase(token, snapshot)
            return mark({ status: 'saved', message: '', at: Date.now(), pulledFrom: null })
          }
          // 그 밖의 거절(형식 오류)은 전체를 한 번 보내 맞춘다.
          version.current = await authApi.saveWorkspace(token, snapshot, version.current)
        }
      }
      lastSaved.current = snapshot
      mark({ status: 'saved', message: '', at: Date.now(), pulledFrom: null })
    } catch (e) {
      const msg = e instanceof ConflictError ? '다른 창이나 기기에서 먼저 고친 내용이 있어 저장하지 않았습니다. 새로고침하면 최신 내용을 불러옵니다.' : (e as Error).message
      mark({ status: 'error', message: msg })
    }
  }

  // 서버 저장: 처음에 서버에서 읽어 온다.
  useEffect(() => {
    if (!remoteToken) return
    const live = { on: true }
    authApi
      .loadWorkspace(remoteToken)
      .then((r) => {
        if (!live.on) return
        version.current = r.version
        const s0 = normalize(r.data)
        const start = shared ? withActive(s0, readActive(storageKey)) : s0
        lastSaved.current = start
        setState(start)
        setLoaded(true)
        mark({ status: 'saved', at: Date.now() })
      })
      .catch((e: Error) => live.on && mark({ status: 'error', message: e.message }))
    return () => {
      live.on = false
    }
  }, [remoteToken, shared, storageKey])

  // 고칠 때마다 저장한다. 서버 저장은 잠깐 모았다가 한 번에, 줄을 세워 하나씩 보낸다.
  useEffect(() => {
    if (!remoteToken) {
      try {
        localStorage.setItem(storageKey, JSON.stringify(state))
      } catch {
        // 저장 실패는 무시한다. (사생활 보호 모드 등)
      }
      return
    }
    if (shared && state.activeProjectId) {
      try {
        localStorage.setItem(activeKey(storageKey), state.activeProjectId)
      } catch {
        // 지금 프로젝트를 못 기억해도 저장에는 문제없다.
      }
    }
    if (!loaded || state === lastSaved.current) return
    const t = setTimeout(() => {
      queue.current = queue.current.then(() => saveNow(remoteToken, current.current))
    }, SAVE_DELAY_MS)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state, storageKey, remoteToken, loaded])

  // 공동 작업: 몇 초마다 서버 버전을 묻고, 남이 저장했으면 불러온다(내가 보낼 변경이 없을 때만).
  useEffect(() => {
    if (!remoteToken || !shared || !loaded) return
    const tick = () => {
      if (document.visibilityState !== 'visible') return
      queue.current = queue.current.then(async () => {
        const v = await authApi.workspaceVersion(remoteToken)
        if (!v || v.version <= version.current) return
        if (diffWorkspace(lastSaved.current, current.current)) return // 내 변경이 먼저 저장되며 합쳐진다
        const r = await authApi.loadWorkspace(remoteToken).catch(() => null)
        if (!r || diffWorkspace(lastSaved.current, current.current)) return
        const next = withActive(normalize(r.data), current.current.activeProjectId)
        version.current = r.version
        lastSaved.current = next
        setState(next)
        mark({ status: 'saved', at: Date.now(), pulledFrom: v.updatedBy && v.updatedBy !== operatorName ? v.updatedBy : null })
      })
    }
    const id = window.setInterval(tick, PULL_EVERY_MS)
    document.addEventListener('visibilitychange', tick)
    return () => {
      window.clearInterval(id)
      document.removeEventListener('visibilitychange', tick)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [remoteToken, shared, loaded, operatorName])

  const store = useMemo<Store>(() => {
    const activeProject = state.projects.find((p) => p.id === state.activeProjectId) ?? null
    return {
      ...state,
      sync,
      activeProject,
      activeCompany: state.companies.find((c) => c.id === activeProject?.companyId) ?? null,

      addCompany(name) {
        const c = { id: uid(), name, createdAt: today(), createdBy: operatorName }
        setState((s) => ({ ...s, companies: [...s.companies, c] }))
        return c
      },

      renameCompany(id, name) {
        setState((s) => ({ ...s, companies: s.companies.map((c) => (c.id === id ? { ...c, name } : c)) }))
      },

      removeCompany(id) {
        setState((s) => {
          const projects = s.projects.filter((p) => p.companyId !== id)
          const keep = projects.some((p) => p.id === s.activeProjectId)
          return {
            companies: s.companies.filter((c) => c.id !== id),
            projects,
            activeProjectId: keep ? s.activeProjectId : (projects[0]?.id ?? null),
          }
        })
      },

      addProject(companyId, title, targetLevel) {
        const p: EvaluationProject = {
          id: uid(),
          companyId,
          title,
          targetLevel,
          rubric: { name: '새 평가표', bei: false, items: [] },
          rows: [],
          comments: {},
          guides: {},
          rankPolicy: 'convert',
          pipeline: {},
          createdAt: today(),
          createdBy: operatorName,
        }
        setState((s) => ({ ...s, projects: [...s.projects, p], activeProjectId: p.id }))
        return p
      },

      removeProject(id) {
        setState((s) => {
          const projects = s.projects.filter((p) => p.id !== id)
          return {
            ...s,
            projects,
            activeProjectId: s.activeProjectId === id ? (projects[0]?.id ?? null) : s.activeProjectId,
          }
        })
      },

      selectProject(id) {
        setState((s) => ({ ...s, activeProjectId: id }))
      },

      // 고칠 때마다 마지막 수정 시각과 운영자를 남긴다.
      patchActive(fn) {
        setState((s) => ({
          ...s,
          projects: s.projects.map((p) => (p.id === s.activeProjectId ? { ...p, ...fn(p), updatedAt: Date.now(), updatedBy: operatorName } : p)),
        }))
      },

      patchProject(id, fn) {
        setState((s) => ({
          ...s,
          projects: s.projects.map((p) => (p.id === id ? { ...p, ...fn(p), updatedAt: Date.now(), updatedBy: operatorName } : p)),
        }))
      },
    }
  }, [state, operatorName, sync])

  return <StoreContext value={store}>{children}</StoreContext>
}
