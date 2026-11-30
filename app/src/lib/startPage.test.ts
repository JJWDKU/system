import { describe, expect, it, vi } from 'vitest'
import { startAtDashboard } from './startPage'

const history = () => ({ state: null, replaceState: vi.fn() })

describe('startAtDashboard', () => {
  it('다른 화면 주소로 열었거나 새로고침하면 대시보드(/)로 바꾼다', () => {
    const h = history()
    expect(startAtDashboard({ pathname: '/upload', search: '', hash: '' }, h)).toBe(true)
    expect(h.replaceState).toHaveBeenCalledWith(null, '', '/')
  })

  it('주소 뒤의 검색어·해시도 지운다', () => {
    const h = history()
    expect(startAtDashboard({ pathname: '/', search: '?a=1', hash: '#x' }, h)).toBe(true)
    expect(h.replaceState).toHaveBeenCalledTimes(1)
  })

  it('이미 대시보드면 아무것도 하지 않는다', () => {
    const h = history()
    expect(startAtDashboard({ pathname: '/', search: '', hash: '' }, h)).toBe(false)
    expect(h.replaceState).not.toHaveBeenCalled()
  })
})
