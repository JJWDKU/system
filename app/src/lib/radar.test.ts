import { describe, expect, it } from 'vitest'
import { axisPoint, ringPoints, splitLabel, valuePoints } from './radar'

describe('육각 그래프 도형', () => {
  it('첫 축은 위쪽에서 시작하고 시계 방향으로 돈다', () => {
    const top = axisPoint(0, 6, 100, 200, 200)
    expect(top.x).toBeCloseTo(200)
    expect(top.y).toBeCloseTo(100)
    const right = axisPoint(1, 6, 100, 200, 200) // 두 번째 축은 오른쪽 위
    expect(right.x).toBeGreaterThan(200)
    expect(right.y).toBeLessThan(200)
    const bottom = axisPoint(3, 6, 100, 200, 200)
    expect(bottom.y).toBeCloseTo(300)
  })

  it('부문 수만큼 꼭짓점이 생긴다 (6개면 육각형, 7개면 칠각형)', () => {
    expect(ringPoints(5, 5, 6, 100, 0, 0)).toHaveLength(6)
    expect(valuePoints([4, 3, 5, 2, 3.5, 4.5, 3], 5, 100, 0, 0)).toHaveLength(7)
  })

  it('눈금은 중심에서 값에 비례해 떨어져 있다', () => {
    const ring3 = ringPoints(3, 5, 6, 100, 0, 0)[0]
    expect(Math.hypot(ring3.x, ring3.y)).toBeCloseTo(60)
    const pts = valuePoints([5, 2.5, null], 5, 100, 0, 0)
    expect(Math.hypot(pts[0].x, pts[0].y)).toBeCloseTo(100)
    expect(Math.hypot(pts[1].x, pts[1].y)).toBeCloseTo(50)
    expect(pts[2]).toEqual({ x: 0, y: 0 })
  })

  it('범위를 벗어난 점수는 그래프 안에 가둔다', () => {
    const pts = valuePoints([9, -1], 5, 100, 0, 0)
    expect(Math.hypot(pts[0].x, pts[0].y)).toBeCloseTo(100)
    expect(Math.hypot(pts[1].x, pts[1].y)).toBeCloseTo(0)
  })

  it('긴 역량 이름은 두 줄로 나눈다', () => {
    expect(splitLabel('경청')).toEqual(['경청'])
    expect(splitLabel('전략적 의사결정')).toEqual(['전략적', '의사결정'])
    expect(splitLabel('변화혁신민감성지수')).toEqual(['변화혁신민', '감성지수'])
  })
})
