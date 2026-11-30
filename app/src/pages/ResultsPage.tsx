import { useState } from 'react'
import CalcStatus from '../components/ui/CalcStatus'
import GradeBadge, { MissingBadge } from '../components/ui/GradeBadge'
import NoProject from '../components/ui/NoProject'
import PageHead from '../components/ui/PageHead'
import { download, toCsv } from '../lib/download'
import { competenciesOf } from '../lib/comments'
import { compScore5, gradeOf, pctToScore5, showScore5 } from '../lib/scale5'
import { isNum, showScore } from '../lib/scoreRules'
import { useScoring } from '../lib/useScoring'
import { useStore } from '../store/context'
import { ROW_TYPE_LABEL } from '../types/domain'

// 결과 비교. 도윤 브랜치 src/tabs/ResultTab.jsx에서 옮김.
// 합계·평균은 서버가 계산한 값을 그대로 보여 주고, 점수는 5점 척도와 수준 문구로 보인다. 순위는 개인 순위 화면에 따로 있다.
// 대상자가 많으면 표가 옆으로 너무 길어져서, 기본은 "사람별"(한 줄에 한 사람, 역량 하나씩 골라 보기)이고 "항목별"(예전 표)로 바꿀 수 있다.
export default function ResultsPage() {
  const { activeProject: project, activeCompany } = useStore()
  const calc = useScoring(project)
  const [view, setView] = useState<'people' | 'items'>('people')
  const [comp, setComp] = useState<string | null>(null)

  if (!project) return <NoProject title="결과 비교" />
  const head = <PageHead title="결과 비교" context={`${activeCompany?.name ?? ''} · ${project.title}`} />
  const d = calc.data
  if (!d) {
    return (
      <div className="l-stack">
        {head}
        <CalcStatus calc={calc} />
      </div>
    )
  }

  const { rubric, rows } = project
  const refRows = rows.filter((r) => r.type !== 'individual' && d.rows[r.id])
  const metrics = rows.filter((r) => d.rows[r.id]).map((r) => ({ r, s: d.rows[r.id] }))
  const peopleCount = rows.filter((r) => r.type === 'individual' && d.rows[r.id]).length
  const comps = competenciesOf(rubric)
  const cur = comp && comps.includes(comp) ? comp : comps[0]
  const curItems = rubric.items.filter((it) => it.competency === cur)
  const bestOf: Record<string, number> = {}
  for (const it of rubric.items) {
    const vals = rows.filter((r) => r.type === 'individual').map((r) => r.scores[it.id]).filter(isNum)
    if (vals.length) bestOf[it.id] = Math.max(...vals)
  }

  function exportCsv() {
    const header = ['이름', '유형', ...rubric.items.map((it) => `${it.competency} · ${it.name}`), '입력분 합계', '입력분 만점', '5점 평균', '수준']
    const lines = metrics.map(({ r, s }) => [
      r.name,
      ROW_TYPE_LABEL[r.type],
      ...rubric.items.map((it) => r.scores[it.id] ?? ''),
      s.sum,
      s.max,
      showScore5(s.avgOn5),
      gradeOf(s.avgOn5)?.label ?? '',
    ])
    download('결과비교.csv', toCsv([header, ...lines]))
  }

  return (
    <div className="l-stack">
      {head}
      <div className="c-row c-row--between">
        <p className="u-muted u-small">점수는 5점 척도입니다. 개인 순위는 따로 모아 두었습니다.</p>
        <button className="c-button" onClick={exportCsv}>
          CSV로 내보내기
        </button>
      </div>

      <section className="c-card">
        <h2 className="c-card__title">
          평균 참고표 <span className="ml-2 u-muted u-small">순위에 들어가지 않음</span>
        </h2>
        <div className="c-table-wrap">
          <table className="c-table">
            <thead>
              <tr>
                <th>구분</th>
                <th>이름</th>
                <th className="is-num">5점 평균</th>
                <th>수준</th>
                <th className="is-num">합계 (입력분)</th>
                <th>비고</th>
              </tr>
            </thead>
            <tbody>
              {d.individualsMean != null && (
                <tr className="is-avg">
                  <td>개인 평균 (계산)</td>
                  <td>평가된 개인 {peopleCount}명</td>
                  <td className="is-num">{showScore5(pctToScore5(d.individualsMean))}</td>
                  <td>
                    <GradeBadge score={pctToScore5(d.individualsMean)} />
                  </td>
                  <td className="is-num">–</td>
                  <td className="u-muted">개인별 점수의 평균</td>
                </tr>
              )}
              {refRows.map((r) => {
                const s = d.rows[r.id]
                return (
                  <tr key={r.id} className="is-avg">
                    <td>{ROW_TYPE_LABEL[r.type]}</td>
                    <td>{r.name}</td>
                    <td className="is-num">{showScore5(s.avgOn5)}</td>
                    <td>
                      <GradeBadge score={s.avgOn5} />
                    </td>
                    <td className="is-num">
                      {s.sum}/{s.max}
                    </td>
                    <td>
                      {r.target && <span className="u-muted">대상: {r.target} </span>}
                      <MissingBadge missing={s.missing} />
                    </td>
                  </tr>
                )
              })}
              {!refRows.length && d.individualsMean == null && (
                <tr>
                  <td colSpan={6} className="c-empty">
                    참고할 평균 행이 없습니다.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section className="c-card">
        <div className="c-row c-row--between">
          <h2 className="c-card__title">{view === 'people' ? '사람별 점수' : '항목별 점수 비교'}</h2>
          <div className="flex gap-1" role="tablist" aria-label="보기 방식">
            {(
              [
                ['people', '사람별'],
                ['items', '항목별'],
              ] as const
            ).map(([id, label]) => (
              <button key={id} role="tab" aria-selected={view === id} className={`c-button c-button--small${view === id ? ' c-button--primary' : ''}`} onClick={() => setView(id)}>
                {label}
              </button>
            ))}
          </div>
        </div>
        {view === 'people' && (
          <>
            <div className="flex flex-wrap gap-1" role="tablist" aria-label="역량 고르기">
              {comps.map((c) => (
                <button key={c} role="tab" aria-selected={c === cur} className={`c-button c-button--small${c === cur ? ' c-button--primary' : ''}`} onClick={() => setComp(c)}>
                  {c}
                </button>
              ))}
            </div>
            <div className="c-table-wrap">
              <table className="c-table c-table--dense">
                <thead>
                  <tr>
                    <th className="is-sticky">이름</th>
                    {curItems.map((it) => (
                      <th key={it.id} className="is-num">
                        {it.name}
                        <small>/{it.max}</small>
                      </th>
                    ))}
                    <th className="is-num">{cur} (5점)</th>
                    <th>수준</th>
                  </tr>
                </thead>
                <tbody>
                  {[...metrics.filter(({ r }) => r.type === 'individual'), ...metrics.filter(({ r }) => r.type !== 'individual')].map(({ r, s }) => {
                    const stat = s.comps.find((c) => c.name === cur)
                    const v5 = stat ? compScore5(stat) : null
                    return (
                      <tr key={r.id} className={r.type !== 'individual' ? 'is-avg' : undefined}>
                        <td className="is-sticky">
                          {r.name}
                          {r.type !== 'individual' && <small> {ROW_TYPE_LABEL[r.type]}</small>}
                        </td>
                        {curItems.map((it) => {
                          const v = r.scores[it.id]
                          const isBest = r.type === 'individual' && isNum(v) && v === bestOf[it.id]
                          return (
                            <td key={it.id} className={`is-num${isBest ? ' is-best' : ''}`}>
                              {showScore(v)}
                            </td>
                          )
                        })}
                        <td className="is-num">{showScore5(v5)}</td>
                        <td>
                          <GradeBadge score={v5} />
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
        {view === 'items' && (
          <>
        <div className="c-table-wrap">
          <table className="c-table c-table--dense">
            <thead>
              <tr>
                <th className="is-sticky">평가 항목 (배점)</th>
                {metrics.map(({ r }) => (
                  <th key={r.id}>
                    {r.name}
                    <small>{ROW_TYPE_LABEL[r.type]}</small>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rubric.items.map((it) => {
                const vals = rows.filter((r) => r.type === 'individual').map((r) => r.scores[it.id]).filter(isNum)
                const best = vals.length ? Math.max(...vals) : null
                return (
                  <tr key={it.id}>
                    <td className="is-sticky">
                      {it.competency} · {it.name} ({it.max})
                    </td>
                    {metrics.map(({ r }) => {
                      const v = r.scores[it.id]
                      const isBest = r.type === 'individual' && isNum(v) && v === best
                      return (
                        <td key={r.id} className={`is-num${isBest ? ' is-best' : ''}`}>
                          {showScore(v)}
                        </td>
                      )
                    })}
                  </tr>
                )
              })}
            </tbody>
            <tfoot>
              <tr>
                <td className="is-sticky">합계 (입력분)</td>
                {metrics.map(({ r, s }) => (
                  <td key={r.id} className="is-num">
                    {s.sum}/{s.max}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="is-sticky">5점 평균</td>
                {metrics.map(({ r, s }) => (
                  <td key={r.id} className="is-num">
                    {showScore5(s.avgOn5)}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="is-sticky">수준</td>
                {metrics.map(({ r, s }) => (
                  <td key={r.id}>
                    <GradeBadge score={s.avgOn5} />
                  </td>
                ))}
              </tr>
            </tfoot>
          </table>
        </div>
          </>
        )}
        <p className="u-muted u-small">파란 굵은 글씨는 항목별 개인 최고점입니다. 미입력은 0이 아니라 –로 표시합니다.</p>
      </section>
    </div>
  )
}
