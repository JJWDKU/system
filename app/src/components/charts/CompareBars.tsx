import type { ReportCompetency } from '../../lib/reportModel'
import { showScore5 } from '../../lib/scale5'
import GradeBadge from '../ui/GradeBadge'

// 역량별로 본인 점수와 전체 평균 점수를 나란히 보여 주는 막대그래프. 5점 척도, 눈금 1~5.
// 막대 길이는 값을 그대로 그린 것이다. (계산하지 않는다) 전체 평균 값은 서버가 계산한 전체 평균 행의 값이다.
export default function CompareBars({ competencies, hasAverage, max = 5 }: { competencies: ReportCompetency[]; hasAverage: boolean; max?: number }) {
  const width = (v: number | null) => `${v === null ? 0 : Math.min(100, Math.max(0, (v / max) * 100))}%`
  const summary = competencies.map((c) => `${c.name} 본인 ${showScore5(c.score)}${hasAverage ? `, 전체 평균 ${showScore5(c.average)}` : ''}`).join('. ')

  return (
    <div className="c-bars" role="group" aria-label={`역량별 점수 막대그래프. ${summary}`}>
      <div className="c-bars__legend">
        <span className="c-bars__key c-bars__key--self">본인</span>
        {hasAverage && <span className="c-bars__key c-bars__key--avg">전체 평균</span>}
        <span className="c-bars__scale">5점 척도</span>
      </div>
      <div className="c-bars__rows">
        {competencies.map((c) => (
          <div key={c.name} className="c-bars__row">
            <div className="c-bars__name">
              <b>{c.name}</b>
              <GradeBadge score={c.score} />
            </div>
            <div className="c-bars__lines">
              <div className="c-bars__line">
                <div className="c-bars__track">
                  <i className="c-bars__bar c-bars__bar--self" style={{ width: width(c.score) }} />
                </div>
                <span className="c-bars__val">{showScore5(c.score)}</span>
              </div>
              {hasAverage && (
                <div className="c-bars__line">
                  <div className="c-bars__track">
                    <i className="c-bars__bar c-bars__bar--avg" style={{ width: width(c.average) }} />
                  </div>
                  <span className="c-bars__val c-bars__val--avg">{showScore5(c.average)}</span>
                </div>
              )}
            </div>
          </div>
        ))}
      </div>
      {!hasAverage && <p className="c-bars__note">전체 평균 행이 없어 본인 점수만 보입니다.</p>}
    </div>
  )
}
