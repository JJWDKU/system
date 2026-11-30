import { describe, expect, it } from 'vitest'
import { dataKeyFor, findOperator, LEGACY_DATA_KEY, loginOperator, registerOperator, registerProblem, type KeyValue } from './auth'

const memory = (init: Record<string, string> = {}): KeyValue & { data: Record<string, string> } => {
  const data = { ...init }
  return { data, get: (k) => data[k] ?? null, set: (k, v) => void (data[k] = v) }
}

describe('운영자 등록·로그인', () => {
  it('등록한 아이디·비밀번호로 로그인하고, 비밀번호 원문은 저장하지 않는다', async () => {
    const kv = memory()
    const op = await registerOperator(kv, '김운영', 'kim01', 'secret12')
    expect(JSON.stringify(kv.data)).not.toContain('secret12')
    expect((await loginOperator(kv, 'KIM01', 'secret12')).id).toBe(op.id)
    await expect(loginOperator(kv, 'kim01', 'wrong-pw')).rejects.toThrow('맞지 않습니다')
    expect(findOperator(kv, op.id)?.name).toBe('김운영')
  })

  it('같은 아이디는 다시 등록할 수 없다', async () => {
    const kv = memory()
    await registerOperator(kv, '김운영', 'kim01', 'secret12')
    await expect(registerOperator(kv, '다른 사람', 'Kim01', 'secret34')).rejects.toThrow('이미 쓰고 있는 아이디')
  })

  it('운영자마다 데이터 저장 키가 다르고, 예전 데이터는 첫 운영자에게 옮긴다', async () => {
    const kv = memory({ [LEGACY_DATA_KEY]: '{"companies":[]}' })
    const first = await registerOperator(kv, '김운영', 'kim01', 'secret12')
    const second = await registerOperator(kv, '박운영', 'park02', 'secret34')
    expect(dataKeyFor(first.id)).not.toBe(dataKeyFor(second.id))
    expect(kv.data[dataKeyFor(first.id)]).toBe('{"companies":[]}')
    expect(kv.data[dataKeyFor(second.id)]).toBeUndefined()
  })

  it('입력값을 검사한다', () => {
    expect(registerProblem('', 'kim01', 'secret12')).toContain('이름')
    expect(registerProblem('김운영', 'k', 'secret12')).toContain('아이디')
    expect(registerProblem('김운영', 'kim01', '123')).toContain('비밀번호')
    expect(registerProblem('김운영', 'kim01', 'secret12')).toBe('')
  })
})
