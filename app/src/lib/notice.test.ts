import { beforeEach, describe, expect, it, vi } from 'vitest'
import { hideNoticeForADay, markNoticeSeen, noticeVisible } from './notice'

describe('안내 팝업', () => {
  // 시험 환경(node)에는 브라우저 저장소가 없어서 작은 가짜를 쓴다
  const fake = () => {
    const m = new Map<string, string>()
    return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), clear: () => m.clear() }
  }
  beforeEach(() => {
    vi.stubGlobal('localStorage', fake())
    vi.stubGlobal('sessionStorage', fake())
  })
  it('처음에는 뜨고, 한 번 뜬 뒤 이번 탭에서는 다시 뜨지 않는다', () => {
    expect(noticeVisible('op1')).toBe(true)
    markNoticeSeen('op1')
    expect(noticeVisible('op1')).toBe(false)
    expect(noticeVisible('op2')).toBe(true)
  })
  it('24시간 동안 보지 않기', () => {
    hideNoticeForADay('op1')
    expect(noticeVisible('op1')).toBe(false)
  })
})
