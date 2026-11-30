import type { FeedbackResult, Health, RubricDraft, ScoreResult } from '../types/api'
import type { Operator } from '../lib/auth'
import type { WorkspaceChanges } from '../lib/workspaceDiff'
import type { StoreState } from '../store/context'
import type { RankPolicy, Rubric, ScoreRow } from '../types/domain'

// 화면은 이 파일의 함수로만 백엔드를 부른다. 컴포넌트에서 fetch를 직접 부르지 않는다.
// 점수 계산과 AI 호출은 모두 서버에서 한다. AI 키는 서버 환경변수에만 있다. (서버는 추후 OpenRouter로 연결 예정)
// 개발 중에는 /api가 Vite 프록시로 백엔드에 넘어간다. (vite.config.ts)

const BASE_URL = import.meta.env.VITE_API_BASE_URL ?? ''

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response
  try {
    res = await fetch(`${BASE_URL}${path}`, init)
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw e
    throw new Error('API 서버에 연결하지 못했습니다. 백엔드 서버가 켜져 있는지 확인해 주세요.')
  }
  // 서버 오류는 { "error": "…" } 형태로 온다. 그 문장을 그대로 보여 준다.
  const body = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(body.error ?? `서버 오류(${res.status})`)
  return body as T
}

const postJson = <T>(path: string, body: unknown, signal?: AbortSignal) =>
  request<T>(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal })

// 서버가 필요로 하는 필드만 보낸다.
const toRubric = (r: Rubric) => ({
  name: r.name,
  bei: r.bei,
  items: r.items.map(({ id, competency, name, max }) => ({ id, competency, name, max })),
})
const toRow = (r: ScoreRow) => ({ id: r.id, name: r.name, type: r.type, target: r.target ?? null, scores: r.scores })

export const api = {
  score: (rubric: Rubric, rows: ScoreRow[], policy: RankPolicy, signal?: AbortSignal) =>
    postJson<ScoreResult>('/api/score', { rubric: toRubric(rubric), rows: rows.map(toRow), policy }, signal),

  /** 평가표 파일(PDF·Word) → 항목·배점 초안. 파일 내용은 서버를 거쳐 외부 AI에 전달된다. */
  extractRubric: (file: File) => {
    const fd = new FormData()
    fd.set('file', file)
    return request<RubricDraft>('/api/rubric/extract', { method: 'POST', body: fd })
  },

  /** 대상자 1명의 코멘트 초안(서버 AI). 이름 대신 라벨만 보낸다(lib/anonymize.ts). */
  feedback: (rubric: Rubric, label: string, scores: ScoreRow['scores'], signal?: AbortSignal) =>
    postJson<FeedbackResult>('/api/feedback', { rubric: toRubric(rubric), label, scores }, signal),

  /** 서버에 연결하지 못하면 null */
  health: () => request<Health>('/api/health').catch(() => null),
}

// 운영자 로그인·작업 공간 저장 (서버에 DB가 있을 때만. health().db === true) — dev 브랜치 eval-board와 같은 API
// 토큰은 로그인할 때 서버가 준 값이다. 비밀번호는 서버에 보내기만 하고 화면에 저장하지 않는다.
const withToken = (token: string, init: RequestInit = {}): RequestInit => ({
  ...init,
  headers: { ...(init.headers ?? {}), authorization: `Bearer ${token}` },
})

/** 저장이 거절된 이유가 "다른 곳에서 먼저 고침(409)"인지 */
export class ConflictError extends Error {}

async function requestOrConflict<T>(path: string, init: RequestInit): Promise<T> {
  let res: Response
  try {
    res = await fetch(`${BASE_URL}${path}`, init)
  } catch {
    throw new Error('API 서버에 연결하지 못했습니다. 인터넷 연결이나 서버 상태를 확인해 주세요.')
  }
  const body = await res.json().catch(() => ({}))
  if (res.status === 409) throw new ConflictError(body.error ?? '다른 운영자가 먼저 고쳤습니다.')
  if (!res.ok) throw new Error(body.error ?? `서버 오류(${res.status})`)
  return body as T
}

export const authApi = {
  register: (name: string, loginId: string, password: string, code: string) =>
    postJson<{ operator: Operator; token: string }>('/api/auth/register', { name, loginId, password, code }),
  login: (loginId: string, password: string, remember: boolean) =>
    postJson<{ operator: Operator; token: string }>('/api/auth/login', { loginId, password, remember }),
  /** 토큰이 만료됐으면 null */
  me: (token: string) => request<{ operator: Operator }>('/api/auth/me', withToken(token)).then((r) => r.operator).catch(() => null),
  logout: (token: string) => request<{ ok: boolean }>('/api/auth/logout', withToken(token, { method: 'POST' })).catch(() => null),
  /** 작업 공간과 버전. 저장할 때 이 버전을 함께 보낸다. shared = 공동 작업 공간 */
  loadWorkspace: (token: string) => request<{ data: StoreState | null; version: number; shared?: boolean }>('/api/workspace', withToken(token)),
  /** 버전과 마지막으로 저장한 운영자만 (공동 작업에서 몇 초마다 묻는다). 서버가 아직 모르면 null */
  workspaceVersion: (token: string) =>
    request<{ version: number; updatedBy: string | null; updatedAt: string | null }>('/api/workspace/version', withToken(token)).catch(() => null),
  /** 읽어 간 버전이 서버와 다르면 ConflictError(409). 새 버전을 돌려준다. */
  saveWorkspace: (token: string, data: StoreState, version: number) =>
    requestOrConflict<{ ok: boolean; version: number }>(
      '/api/workspace',
      withToken(token, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ data, version }) }),
    ).then((r) => r.version),
  /** 바뀐 것만 저장 (lib/workspaceDiff.ts). 버전이 다르면 ConflictError(409). 새 버전을 돌려준다. */
  saveChanges: (token: string, changes: WorkspaceChanges, activeProjectId: string | null, version: number) =>
    requestOrConflict<{ ok: boolean; version: number }>(
      '/api/workspace/changes',
      withToken(token, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ version, activeProjectId, changes }) }),
    ).then((r) => r.version),
}
