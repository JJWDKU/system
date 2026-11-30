import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import PreprocessSection from '../components/pipeline/PreprocessSection'
import CalcStatus from '../components/ui/CalcStatus'
import NoProject from '../components/ui/NoProject'
import PageHead from '../components/ui/PageHead'
import RowFix, { type FixMode } from '../components/ui/RowFix'
import { inputProblems, type InputProblem, type ProblemKind } from '../lib/inputCheck'
import { useScoring } from '../lib/useScoring'
import { useStore } from '../store/context'

// 입력 검증.
// 1) 서버의 규칙 기반 검증: 이름 비었음·중복, 미입력, 배점 초과, 평가위원 평균의 대상자 불일치
//    건수는 서버 결과를 그대로 쓰고, 항목마다 "바로가기"(평가 데이터의 그 칸으로)와 "수정하기"(이 목록 안에서 바로 고치기)를 둔다.
// 2) AI 파트 전처리 결과: 실제 평가결과 엑셀의 누락·형식 오류·평가자 엄격도 차이·이름 불일치 의심 (파일 가져오기)
const MODE: Record<ProblemKind, FixMode> = { 'name-empty': 'name', 'name-dup': 'name', over: 'scores', missing: 'scores', target: 'target' }

export default function ValidationPage() {
  const { activeProject: project, activeCompany } = useStore()
  const calc = useScoring(project)
  const navigate = useNavigate()
  // 고치는 중인 항목. 다 고쳐서 목록에서 빠져도 "고쳐짐"으로 남겨 두고, "다 고쳤어요"를 누르면 닫는다.
  const [editing, setEditing] = useState<{ p: InputProblem; at: number } | null>(null)

  if (!project) return <NoProject title="입력 검증" />
  const errors = calc.data?.issues.filter((x) => x.level === 'error') ?? []
  const warns = calc.data?.issues.filter((x) => x.level === 'warn') ?? []
  const problems = inputProblems(project.rubric, project.rows)
  const list: { p: InputProblem; fixed: boolean }[] = problems.map((p) => ({ p, fixed: false }))
  if (editing && !problems.some((p) => p.key === editing.p.key)) list.splice(Math.min(editing.at, list.length), 0, { p: editing.p, fixed: true })

  const goTo = (p: InputProblem) => navigate('/upload', { state: { focusRow: p.rowId, focusItem: p.itemIds[0] ?? null } })

  return (
    <div className="l-stack">
      <PageHead title="입력 검증" context={`${activeCompany?.name ?? ''} · ${project.title}`} />

      {!calc.data ? (
        <CalcStatus calc={calc} />
      ) : (
        <>
          <div className="l-grid l-grid--cards">
            <div className="c-card c-stat">
              <span className="u-muted u-small">고쳐야 할 오류</span>
              <b className={`c-stat__value${errors.length ? ' c-stat__value--low' : ''}`}>{errors.length}건</b>
            </div>
            <div className="c-card c-stat">
              <span className="u-muted u-small">확인할 경고</span>
              <b className={`c-stat__value${warns.length ? ' c-stat__value--mid' : ''}`}>{warns.length}건</b>
            </div>
          </div>

          <section className="c-card">
            <h2 className="c-card__title">평가 기록 검증 (서버)</h2>
            {!calc.data.issues.length && !list.length ? (
              <p className="c-alert c-alert--ok">문제가 없습니다. 결과 비교로 넘어가세요.</p>
            ) : (
              <>
                {list.length > 0 && (
                  <ul className="c-problems">
                    {list.map(({ p, fixed }, i) => {
                      const open = editing?.p.key === p.key
                      return (
                        <li key={p.key} className={`c-problem is-${fixed ? 'fixed' : p.level}`}>
                          <div className="c-problem__row">
                            <span className={`c-badge ${fixed ? 'c-badge--good' : p.level === 'error' ? 'c-badge--low' : 'c-badge--mid'}`}>
                              {fixed ? '고쳐짐' : p.level === 'error' ? '오류' : '경고'}
                            </span>
                            <span className="c-problem__text">{p.text}</span>
                            <span className="c-problem__acts">
                              <button type="button" className="c-button c-button--small" onClick={() => goTo(p)}>
                                바로가기
                              </button>
                              <button
                                type="button"
                                className={`c-button c-button--small${open ? '' : ' c-button--primary'}`}
                                aria-expanded={open}
                                onClick={() => setEditing(open ? null : { p, at: i })}
                              >
                                {open ? '닫기' : '수정하기'}
                              </button>
                            </span>
                          </div>
                          {open && <RowFix rowId={p.rowId} mode={MODE[p.kind]} itemIds={p.itemIds} onDone={() => setEditing(null)} />}
                        </li>
                      )
                    })}
                  </ul>
                )}
                {calc.data.issues.length > 0 && (
                  <details className="c-details" open={!list.length}>
                    <summary>
                      <span className="u-small">서버가 보낸 검증 문장 {calc.data.issues.length}건</span>
                    </summary>
                    <ul className="c-issues c-details__body">
                      {[...errors, ...warns].map((x, i) => (
                        <li key={i} className={`c-alert ${x.level === 'error' ? 'c-alert--error' : 'c-alert--warn'}`}>
                          {x.level === 'error' ? '오류' : '경고'} · {x.text}
                        </li>
                      ))}
                    </ul>
                  </details>
                )}
              </>
            )}
            <p className="c-card__text">
              "수정하기"는 이 목록 안에서 바로 고치고, "바로가기"는 <Link to="/upload">평가 데이터</Link>의 평가 기록 표에서 그 칸을 열어 줍니다. 미입력은 0점으로 바꾸지 않고, 입력된
              항목 기준으로 환산합니다.
            </p>
          </section>
        </>
      )}

      <PreprocessSection />
    </div>
  )
}
