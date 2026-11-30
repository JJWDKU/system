import { splitLabel, toPoints, axisPoint, ringPoints, valuePoints } from '../../lib/radar'
import { gradeOf, showScore5 } from '../../lib/scale5'

interface RadarChartProps {
  labels: string[]
  values: (number | null)[]
  /** 5점 척도 */
  max?: number
}

const W = 420
const H = 340
const CX = W / 2
const CY = 168
const R = 108

// 부문(역량)별 점수를 한눈에 비교하는 육각 그래프. 눈금은 1~5점이고, 3점(보통)은 점선으로 표시한다.
export default function RadarChart({ labels, values, max = 5 }: RadarChartProps) {
  const n = labels.length
  if (n < 3) return <p className="c-empty">역량이 3개 이상이어야 그래프를 그릴 수 있습니다.</p>
  const rings = Array.from({ length: max }, (_, i) => i + 1)
  const poly = valuePoints(values, max, R, CX, CY)
  const summary = labels.map((l, i) => `${l} ${showScore5(values[i])}`).join(', ')

  return (
    <svg className="c-radar" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`역량별 점수 육각 그래프. ${summary}`}>
      {rings.map((lv) => (
        <polygon key={lv} className={lv === 3 ? 'c-radar__ring c-radar__ring--mid' : 'c-radar__ring'} points={toPoints(ringPoints(lv, max, n, R, CX, CY))} />
      ))}
      {labels.map((_, i) => {
        const p = axisPoint(i, n, R, CX, CY)
        return <line key={i} className="c-radar__axis" x1={CX} y1={CY} x2={p.x} y2={p.y} />
      })}
      {rings.map((lv) => (
        <text key={lv} className="c-radar__tick" x={CX + 4} y={CY - (R * lv) / max + 3}>
          {lv}
        </text>
      ))}
      <polygon className="c-radar__area" points={toPoints(poly)} />
      {poly.map((p, i) => {
        const g = gradeOf(values[i])
        return values[i] === null ? null : <circle key={i} className={`c-radar__dot${g ? ` c-radar__dot--g${g.id}` : ''}`} cx={p.x} cy={p.y} r={5} />
      })}
      {labels.map((label, i) => {
        const p = axisPoint(i, n, R + 22, CX, CY)
        const anchor = Math.abs(p.x - CX) < 8 ? 'middle' : p.x > CX ? 'start' : 'end'
        const lines = splitLabel(label)
        const top = p.y - (lines.length - 1) * 7 + (p.y < CY - R * 0.9 ? -4 : 4)
        return (
          <text key={label + i} className="c-radar__label" x={p.x} y={top} textAnchor={anchor}>
            {lines.map((ln, k) => (
              <tspan key={k} x={p.x} dy={k === 0 ? 0 : 14}>
                {ln}
              </tspan>
            ))}
            <tspan x={p.x} dy={14} className="c-radar__value">
              {showScore5(values[i])}
            </tspan>
          </text>
        )
      })}
    </svg>
  )
}
