// 육각 그래프(레이더 차트)의 도형 계산. 부문(역량) 수만큼 꼭짓점이 생긴다. 6개면 육각형, 7개면 칠각형.
export interface Pt {
  x: number
  y: number
}

/** i번째 축의 꼭짓점. 첫 축이 위쪽(12시)에서 시작해 시계 방향으로 돈다. */
export function axisPoint(i: number, n: number, r: number, cx: number, cy: number): Pt {
  const a = -Math.PI / 2 + (2 * Math.PI * i) / n
  return { x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) }
}

export const toPoints = (pts: Pt[]) => pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')

/** 눈금 하나(값이 level일 때)의 다각형. 0이 중심, max가 바깥 */
export function ringPoints(level: number, max: number, n: number, r: number, cx: number, cy: number): Pt[] {
  return Array.from({ length: n }, (_, i) => axisPoint(i, n, (r * level) / max, cx, cy))
}

/** 점수 다각형의 꼭짓점. 점수가 없으면 중심에 둔다. */
export function valuePoints(values: (number | null)[], max: number, r: number, cx: number, cy: number): Pt[] {
  return values.map((v, i) => axisPoint(i, values.length, v === null ? 0 : (r * Math.min(Math.max(v, 0), max)) / max, cx, cy))
}

/** 긴 역량 이름을 두 줄로 나눈다. 공백이 있으면 가운데에 가까운 공백에서, 없으면 절반에서 */
export function splitLabel(label: string, maxLen = 6): string[] {
  const t = label.trim()
  if (t.length <= maxLen) return [t]
  const spaces = [...t.matchAll(/\s/g)].map((m) => m.index as number)
  if (spaces.length) {
    const mid = t.length / 2
    const at = spaces.reduce((best, i) => (Math.abs(i - mid) < Math.abs(best - mid) ? i : best))
    return [t.slice(0, at).trim(), t.slice(at + 1).trim()]
  }
  const half = Math.ceil(t.length / 2)
  return [t.slice(0, half), t.slice(half)]
}
