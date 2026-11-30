import CalcStatus from '../components/ui/CalcStatus'
import GradeBadge, { MissingBadge } from '../components/ui/GradeBadge'
import NoProject from '../components/ui/NoProject'
import PageHead from '../components/ui/PageHead'
import { download, toCsv } from '../lib/download'
import { gradeOf, pctToScore5, showScore5 } from '../lib/scale5'
import { isNum } from '../lib/scoreRules'
import { useScoring } from '../lib/useScoring'
import { useStore } from '../store/context'
import type { RankPolicy } from '../types/domain'

// 개인 순위. 평가자(컨설턴트)가 확인하는 참고 화면이다. 고객 보고서에는 순위를 넣지 않는다.
// 순위와 동점(공동 순위)은 서버가 정한 값을 그대로 보여 준다. 점수는 5점 척도로 보인다.
export default function RankingPage() {
  const { activeProject: project, activeCompany, patchActive } = useStore()
  const calc = useScoring(project)

  if (!project) return <NoProject title="개인 순위" />
  const head = <PageHead title="개인 순위" context={`${activeCompany?.name ?? ''} · ${project.title}`} description={`평가자가 확인하는 참고 화면입니다. 고객 보고서에는 순위를 넣지 않습니다.`} />
  const d = calc.data
  if (!d) {
    return (
      <div className="l-stack">
        {head}
        <CalcStatus calc={calc} />
      </div>
    )
  }

  const byId = Object.fromEntries(project.rows.map((r) => [r.id, r]))
  const ranked = d.ranking.map((x) => ({ ...x, row: byId[x.id], s: d.rows[x.id] })).filter((x) => x.row && x.s)
  const excluded = d.excluded.map((id) => ({ row: byId[id], s: d.rows[id] })).filter((x) => x.row && x.s)
  const incomplete = ranked.filter((x) => !x.s.complete).length + excluded.length
  const overall5 = pctToScore5(d.overallPct)

  function exportCsv() {
    const lines = [
      ['순위', '이름', '5점 평균', '수준', '미입력 항목 수'],
      ...ranked.map((x) => [`${x.tied ? '공동 ' : ''}${x.rank}`, x.row.name, showScore5(x.s.avgOn5), gradeOf(x.s.avgOn5)?.label ?? '', x.s.missing]),
      ...excluded.map((x) => ['제외', x.row.name, showScore5(x.s.avgOn5), gradeOf(x.s.avgOn5)?.label ?? '', x.s.missing]),
    ]
    download('개인순위.csv', toCsv(lines))
  }

  return (
    <div className="l-stack">
      {head}

      <section className="c-card">
        <div className="c-row c-row--between">
          <h2 className="c-card__title">개인 종합 순위</h2>
          <div className="c-row">
            <select
              className="c-select"
              aria-label="미입력 처리 방식"
              value={project.rankPolicy}
              onChange={(e) => patchActive(() => ({ rankPolicy: e.target.value as RankPolicy }))}
            >
              <option value="convert">미입력 항목은 빼고 환산 (기본)</option>
              <option value="exclude">미입력이 있으면 순위에서 제외</option>
            </select>
            <button className="c-button" onClick={exportCsv}>
              CSV로 내보내기
            </button>
          </div>
        </div>
        <p className={`c-alert ${incomplete ? 'c-alert--warn' : 'c-alert--info'}`}>
          <b>입력 항목 기준 환산</b> · 입력된 항목의 만점을 기준으로 5점 척도로 맞춥니다. 미입력은 0점이 아니라 계산에서 빠지며,
          {incomplete ? ` 지금 ${incomplete}명이 일부 항목 미입력입니다. (이름 옆 배지)` : ' 미입력이 있으면 이름 옆에 배지가 붙습니다.'} 평가위원·전체 평균 행은 순위에 넣지
          않고 결과 비교의 참고표에 따로 보여 줍니다. 동점은 공동 순위입니다.
        </p>

        {!ranked.length ? (
          <p className="c-empty">순위를 매길 개인 평가가 없습니다.</p>
        ) : (
          <div className="c-rank">
            {ranked.map(({ row, s, rank, tied }) => (
              <div className="c-rank__row" key={row.id}>
                <span className="c-rank__rank">
                  {rank}위{tied && <small>공동</small>}
                </span>
                <span className="c-rank__name">
                  {row.name}
                  <MissingBadge missing={s.missing} title={`입력된 ${s.max}점 만점 기준으로 환산`} />
                </span>
                <div className="c-bar">
                  <i className={`c-bar__fill${s.complete ? '' : ' c-bar__fill--partial'}`} style={{ width: `${((s.avgOn5 ?? 0) / 5) * 100}%` }} />
                  {isNum(overall5) && <u className="c-bar__avg" style={{ left: `${(overall5 / 5) * 100}%` }} title={`전체 평균 ${showScore5(overall5)}`} />}
                </div>
                <span className="c-rank__value">
                  {showScore5(s.avgOn5)}
                  <GradeBadge score={s.avgOn5} />
                </span>
              </div>
            ))}
          </div>
        )}

        <div className="c-legend">
          <span>
            <i /> 5점 평균
          </span>
          <span>
            <i className="is-partial" /> 일부 항목 미입력 (입력분 기준)
          </span>
          <span>
            <i className="is-avg" /> 전체 평균 {showScore5(overall5)}
          </span>
        </div>
        {excluded.length > 0 && (
          <p className="c-alert c-alert--warn">
            순위에서 제외됨: {excluded.map((x) => (x.s.missing ? `${x.row.name}(${x.s.missing}개 미입력)` : x.row.name)).join(', ')}
          </p>
        )}
      </section>
    </div>
  )
}
