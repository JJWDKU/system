// 운영자 계정. 여러 운영자가 같은 화면을 쓰더라도 서로의 고객사·프로젝트가 섞이지 않게, 운영자마다 저장 공간을 나눈다.
// 지금은 서버 저장이 없어서 계정과 데이터가 이 브라우저(localStorage)에만 있다.
// TODO(확인 필요): 서버(도윤 FastAPI)에 로그인·운영자 권한이 생기면 이 파일의 저장 부분을 서버 호출로 바꾼다.
// 비밀번호는 원문을 저장하지 않고 SHA-256(소금값 + 비밀번호)만 저장한다. 브라우저 저장이라 실제 보안 수준은 아니다.

export interface Operator {
  id: string
  name: string
  loginId: string
  createdAt: string
}

interface StoredOperator extends Operator {
  salt: string
  hash: string
}

/** 계정 목록을 읽고 쓰는 곳. 테스트에서는 메모리로 바꿔 끼운다. */
export interface KeyValue {
  get(key: string): string | null
  set(key: string, value: string): void
}

export const ACCOUNTS_KEY = 'fniedu-demo3:operators'
/** 운영자별 데이터 저장 키 */
export const dataKeyFor = (operatorId: string) => `fniedu-demo3:v1:${operatorId}`
/** 로그인 기능 전에 쓰던 저장 키. 첫 운영자가 등록하면 그 운영자의 데이터로 옮긴다. */
export const LEGACY_DATA_KEY = 'fniedu-demo3:v1'

const toHex = (buf: ArrayBuffer) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('')

export async function hashPassword(password: string, salt: string): Promise<string> {
  if (!globalThis.crypto?.subtle) throw new Error('이 브라우저에서는 비밀번호를 안전하게 처리할 수 없습니다. 최신 브라우저로 https 주소에서 열어 주세요.')
  return toHex(await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${salt}:${password}`)))
}

const newId = () => globalThis.crypto?.randomUUID?.() ?? `op-${Date.now()}-${Math.random().toString(36).slice(2)}`
const today = () => new Date().toISOString().slice(0, 10)

function readAccounts(kv: KeyValue): StoredOperator[] {
  try {
    const list = JSON.parse(kv.get(ACCOUNTS_KEY) ?? '[]')
    return Array.isArray(list) ? list : []
  } catch {
    return []
  }
}

const strip = ({ id, name, loginId, createdAt }: StoredOperator): Operator => ({ id, name, loginId, createdAt })
const normId = (s: string) => s.trim().toLowerCase()

/** 입력값 검사. 문제가 있으면 화면에 보일 문장, 없으면 빈 문자열 */
export function registerProblem(name: string, loginId: string, password: string): string {
  if (!name.trim()) return '이름을 입력해 주세요.'
  if (!/^[a-zA-Z0-9._-]{3,20}$/.test(loginId.trim())) return '아이디는 영문·숫자 3~20자로 입력해 주세요.'
  if (password.length < 6) return '비밀번호는 6자 이상으로 입력해 주세요.'
  return ''
}

export async function registerOperator(kv: KeyValue, name: string, loginId: string, password: string): Promise<Operator> {
  const problem = registerProblem(name, loginId, password)
  if (problem) throw new Error(problem)
  const accounts = readAccounts(kv)
  if (accounts.some((a) => normId(a.loginId) === normId(loginId))) throw new Error('이미 쓰고 있는 아이디입니다. 다른 아이디를 입력하거나 로그인해 주세요.')
  const salt = newId()
  const op: StoredOperator = { id: newId(), name: name.trim(), loginId: loginId.trim(), createdAt: today(), salt, hash: await hashPassword(password, salt) }
  kv.set(ACCOUNTS_KEY, JSON.stringify([...accounts, op]))
  // 로그인 기능 전에 쓰던 데이터는 첫 운영자에게 옮긴다.
  if (!accounts.length) {
    const legacy = kv.get(LEGACY_DATA_KEY)
    if (legacy && !kv.get(dataKeyFor(op.id))) kv.set(dataKeyFor(op.id), legacy)
  }
  return strip(op)
}

export async function loginOperator(kv: KeyValue, loginId: string, password: string): Promise<Operator> {
  const op = readAccounts(kv).find((a) => normId(a.loginId) === normId(loginId))
  if (!op || (await hashPassword(password, op.salt)) !== op.hash) throw new Error('아이디 또는 비밀번호가 맞지 않습니다.')
  return strip(op)
}

export function findOperator(kv: KeyValue, id: string): Operator | null {
  const op = readAccounts(kv).find((a) => a.id === id)
  return op ? strip(op) : null
}

export const hasOperators = (kv: KeyValue) => readAccounts(kv).length > 0
