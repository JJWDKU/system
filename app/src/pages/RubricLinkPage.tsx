import { Fragment, useState } from 'react'
import { useNavigate } from 'react-router'
import FileImport from '../components/ui/FileImport'
import NoProject from '../components/ui/NoProject'
import PageHead from '../components/ui/PageHead'
import { today } from '../lib/ids'
import { rubricItemFor } from '../lib/inputCheck'
import { effectiveWarnings, hasUnconfirmedAlias, linkKey, linkTargets, parseLinkReview, taskSummary } from '../lib/pipelineFiles'
import { useAuth } from '../store/authContext'
import { useStore } from '../store/context'
import type { LinkFix, LinkReviewItem, LinkReviewTask } from '../types/pipeline'

// 기준 연결 확인. 기준 연결 도구(rubric_pipeline의 run.py)가 만든 review.json을 보여 준다.
// 엑셀의 하위요소가 평가표(PDF)의 어느 기준과 연결됐는지, 어떤 방법으로 연결됐는지, 경고가 있는지 확인한다.
// TODO(서버 연결 후): 서버를 추후 OpenRouter로 연결하면 파일 가져오기 대신 서버에서 받고, "고객사 확인함"을 별칭 사전(aliases/<고객사>.json)에 저장한다.
type Filter = 'all' | 'warning' | 'alias' | 'todo'

const FILTERS: { id: Filter; label: string }[] = [
  { id: 'all', label: '전체' },
  { id: 'warning', label: '확인 필요만' },
  { id: 'alias', label: '확인 전 별칭만' },
  { id: 'todo', label: '검토 안 한 것만' },
]

export default function RubricLinkPage() {
  const { activeProject: project, activeCompany, patchActive } = useStore()
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [taskName, setTaskName] = useState<string | null>(null)
  const [filter, setFilter] = useState<Filter>('all')
  const [fixing, setFixing] = useState<string | null>(null)
  const { operator } = useAuth()
  const navigate = useNavigate()

  if (!project) return <NoProject title="기준 연결 확인" />
  const review = project.pipeline.linkReview
  const confirmed = project.pipeline.confirmedLinks ?? {}
  const task = review?.과제들.find((t) => t.과제 === taskName) ?? review?.과제들[0]

  async function onFiles(files: File[]) {
    const file = files[0]
    const res = parseLinkReview(await file.text())
    if (!res.ok) {
      setMsg({ ok: false, text: `${file.name}: ${res.error}` })
      return
    }
    // 이미 "고객사 확인함"으로 표시한 연결은 같은 항목이 있으면 그대로 둔다.
    patchActive((p) => ({ pipeline: { ...p.pipeline, linkReview: res.data } }))
    setTaskName(res.data.과제들[0]?.과제 ?? null)
    setMsg({ ok: true, text: `${file.name}: 과제 ${res.data.과제들.length}개, 하위요소 ${res.data.과제들.reduce((a, t) => a + t.항목.length, 0)}개를 가져왔습니다.` })
  }

  const setConfirmed = (key: string, value: boolean) =>
    patchActive((p) => {
      const next = { ...(p.pipeline.confirmedLinks ?? {}) }
      if (value) next[key] = true
      else delete next[key]
      return { pipeline: { ...p.pipeline, confirmedLinks: next } }
    })

  // 사람이 검토함 · 사람이 고친 연결 (이 화면에만 남고 연결 도구에는 아직 저장되지 않는다)
  const checked = project.pipeline.linkChecked ?? {}
  const fixes = project.pipeline.linkFixes ?? {}
  const stamp = () => ({ by: operator?.name ?? '', at: today() })
  const setChecked = (key: string, on: boolean) =>
    patchActive((p) => {
      const next = { ...(p.pipeline.linkChecked ?? {}) }
      if (on) next[key] = stamp()
      else delete next[key]
      return { pipeline: { ...p.pipeline, linkChecked: next } }
    })
  const setFix = (key: string, fix: Omit<LinkFix, 'by' | 'at'> | null) =>
    patchActive((p) => {
      const next = { ...(p.pipeline.linkFixes ?? {}) }
      if (fix) next[key] = { ...fix, ...stamp() }
      else delete next[key]
      // 고친 연결은 사람이 검토한 것으로 본다. "원래대로"로 되돌리면 검토도 푼다.
      const checks = { ...(p.pipeline.linkChecked ?? {}) }
      if (fix) checks[key] = stamp()
      else delete checks[key]
      return { pipeline: { ...p.pipeline, linkFixes: next, linkChecked: checks } }
    })
  /** 사람이 봐야 하는 연결: 경고가 남았거나(별칭 확인 전 포함) 사람이 고친 것 */
  const needsLook = (t: LinkReviewTask, it: LinkReviewItem) => effectiveWarnings(it, confirmed[linkKey(t.과제, it)] === true).length > 0 || !!fixes[linkKey(t.과제, it)]
  const isDone = (t: LinkReviewTask, it: LinkReviewItem) => !!checked[linkKey(t.과제, it)]

  const clear = () => {
    patchActive((p) => ({ pipeline: { ...p.pipeline, linkReview: undefined, confirmedLinks: {}, linkChecked: {}, linkFixes: {} } }))
    setMsg(null)
  }

  const summary = task ? taskSummary(task, confirmed) : null
  const visible = (task?.항목 ?? []).filter((it) => {
    const isConfirmed = task ? confirmed[linkKey(task.과제, it)] === true : false
    if (filter === 'warning') return effectiveWarnings(it, isConfirmed).length > 0
    if (filter === 'alias') return hasUnconfirmedAlias(it)
    if (filter === 'todo') return !!task && needsLook(task, it) && !isDone(task, it)
    return true
  })

  return (
    <div className="l-stack">
      <PageHead
        title="기준 연결 확인"
        context={`${activeCompany?.name ?? ''} · ${project.title}`} description={`엑셀의 하위요소가 평가표(PDF)의 어느 기준과 연결됐는지 확인합니다.`}
      />

      <FileImport
        title="기준 연결 결과 가져오기"
        description={
          <>
            기준 연결 도구(<code>rubric_pipeline</code>의 <code>run.py</code>)가 만든 <code>review.json</code>을 가져옵니다. 파일은 이 브라우저 안에서만 읽고 서버로
            보내지 않습니다.
          </>
        }
        buttonLabel="review.json 선택"
        accept=".json,application/json"
        onFiles={onFiles}
      >
        {msg && (
          <p className={`c-alert ${msg.ok ? 'c-alert--ok' : 'c-alert--error'}`} role={msg.ok ? 'status' : 'alert'}>
            {msg.text}
          </p>
        )}
        {review && (
          <div className="c-row c-row--between">
            <span className="u-muted u-small">
              가져온 결과: 고객사 ID <b>{review.고객사 || '-'}</b> · 과제 {review.과제들.map((t) => t.과제).join(', ')}
            </span>
            <button className="c-button c-button--small c-button--danger" onClick={clear}>
              가져온 결과 지우기
            </button>
          </div>
        )}
      </FileImport>

      {!review ? (
        <section className="c-card">
          <p className="c-empty">아직 가져온 기준 연결 결과가 없습니다. 위에서 review.json을 가져오세요.</p>
        </section>
      ) : (
        task &&
        summary && (
          <>
            {review.과제들.length > 1 && (
              <div className="c-chips" role="group" aria-label="과제">
                {review.과제들.map((t) => (
                  <button key={t.과제} className={`c-chip${t.과제 === task.과제 ? ' is-active' : ''}`} onClick={() => setTaskName(t.과제)}>
                    {t.과제}
                  </button>
                ))}
              </div>
            )}

            <div className="l-grid l-grid--cards">
              <div className="c-card c-stat">
                <span className="u-muted u-small">연결됨</span>
                <b className="c-stat__value">
                  {summary.ok} / {summary.total}
                </b>
              </div>
              <div className="c-card c-stat">
                <span className="u-muted u-small">확인 필요</span>
                <b className={`c-stat__value${summary.warning ? ' c-stat__value--mid' : ''}`}>{summary.warning}건</b>
                <span className="u-muted u-small">
                  사람 검토 {task.항목.filter((it) => needsLook(task, it) && isDone(task, it)).length} / {task.항목.filter((it) => needsLook(task, it)).length}건
                </span>
              </div>
              <div className="c-card c-stat">
                <span className="u-muted u-small">확인 전 별칭</span>
                <b className={`c-stat__value${summary.aliasPending ? ' c-stat__value--mid' : ''}`}>{summary.aliasPending}건</b>
              </div>
            </div>

            <section className="c-card">
              <div className="c-row c-row--between">
                <h2 className="c-card__title">
                  {task.과제} <span className="u-muted u-small">← {task.pdf}</span>
                </h2>
                <div className="c-chips" role="group" aria-label="보기">
                  {FILTERS.map((f) => (
                    <button key={f.id} className={`c-chip${filter === f.id ? ' is-active' : ''}`} onClick={() => setFilter(f.id)}>
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              <p className={`c-alert ${task.개수_검사.일치 ? 'c-alert--ok' : 'c-alert--warn'}`}>
                엑셀 하위요소 {task.개수_검사.엑셀_하위요소}개 · PDF 기준 묶음 {task.개수_검사.pdf_기준묶음}개 · PDF 요약표 {task.개수_검사.pdf_요약표}개 —{' '}
                {task.개수_검사.일치 ? 'PDF 기준표와 요약표의 개수가 같습니다.' : 'PDF 기준표와 요약표의 개수가 다릅니다. 빠진 기준이 없는지 확인하세요.'}
              </p>
              {(() => {
                // 사람이 고친 연결로 이어진 기준은 빼고 보여 준다
                const used = new Set(Object.entries(fixes).filter(([k]) => k.startsWith(`${task.과제}|`)).map(([, f]) => f.pdf_하위요소))
                const left = task.쓰이지_않은_pdf묶음.filter((g) => !used.has(g.하위요소))
                return left.length > 0 ? (
                  <p className="c-alert c-alert--warn">
                    어느 엑셀 항목과도 연결되지 않은 PDF 기준: {left.map((g) => g.하위요소 || g.id).join(', ')} — 연결이 잘못된 항목의 "수정하기"에서 이 기준을 고를 수 있습니다.
                  </p>
                ) : task.쓰이지_않은_pdf묶음.length > 0 ? (
                  <p className="c-alert c-alert--ok">연결되지 않았던 PDF 기준은 사람이 고친 연결로 모두 이어졌습니다.</p>
                ) : null
              })()}
              {summary.aliasPending + summary.aliasConfirmed > 0 && (
                <p className="c-alert c-alert--info">
                  "확인 전 별칭"은 이름이 다른 두 항목을 같은 것으로 보고 연결한 것입니다. 고객사가 같은 항목이라고 확인했을 때만 "고객사 확인함"을 누르세요. (예:
                  부하육성 ↔ 인재육성은 팀 피드백에서 구분하라고 한 개념입니다) 이 표시는 이 화면에만 남고, 연결 도구의 별칭 사전에는 아직 저장되지 않습니다.
                </p>
              )}

              <div className="c-table-wrap">
                <table className="c-table">
                  <thead>
                    <tr>
                      <th>역량 · 하위요소 (엑셀)</th>
                      <th>평가표(PDF) 하위요소</th>
                      <th>연결 방법</th>
                      <th>상태</th>
                      <th>경고</th>
                      <th>출처 칸</th>
                      <th>검토</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visible.map((it) => {
                      const key = linkKey(task.과제, it)
                      const itemId = rubricItemFor(project.rubric, it)
                      return (
                        <Fragment key={key}>
                          <LinkRow
                            item={it}
                            confirmed={confirmed[key] === true}
                            onConfirm={(v) => setConfirmed(key, v)}
                            review={needsLook(task, it)}
                            fix={fixes[key] ?? null}
                            check={checked[key] ?? null}
                            onCheck={(on) => setChecked(key, on)}
                            canGo={!!itemId}
                            onGo={() => itemId && navigate('/criteria', { state: { focusItem: itemId } })}
                            fixing={fixing === key}
                            onFixing={(on) => setFixing(on ? key : null)}
                          />
                          {fixing === key && (
                            <tr className="c-linkfix-row">
                              <td colSpan={7}>
                                <LinkFixEditor
                                  item={it}
                                  options={linkTargets(task)}
                                  fix={fixes[key] ?? null}
                                  onSave={(f) => {
                                    setFix(key, f)
                                    setFixing(null)
                                  }}
                                  onReset={() => {
                                    setFix(key, null)
                                    setFixing(null)
                                  }}
                                  onClose={() => setFixing(null)}
                                />
                              </td>
                            </tr>
                          )}
                        </Fragment>
                      )
                    })}
                    {!visible.length && (
                      <tr>
                        <td colSpan={7} className="c-empty">
                          이 보기에 해당하는 항목이 없습니다.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          </>
        )
      )}
    </div>
  )
}

interface LinkRowProps {
  item: LinkReviewItem
  confirmed: boolean
  onConfirm: (value: boolean) => void
  /** 사람이 봐야 하는 연결인지 (검토 칸의 단추를 보일지) */
  review: boolean
  fix: LinkFix | null
  check: { by: string; at: string } | null
  onCheck: (on: boolean) => void
  /** 평가 기준에서 이 항목을 찾았는지 (바로가기) */
  canGo: boolean
  onGo: () => void
  fixing: boolean
  onFixing: (on: boolean) => void
}

function LinkRow({ item, confirmed, onConfirm, review, fix, check, onCheck, canGo, onGo, fixing, onFixing }: LinkRowProps) {
  const warnings = effectiveWarnings(item, confirmed)
  const alias = hasUnconfirmedAlias(item)
  const pdf = fix ? { 역량: fix.pdf_역량, 하위요소: fix.pdf_하위요소 } : { 역량: item.pdf_역량, 하위요소: item.pdf_하위요소 }
  return (
    <tr className={fixing ? 'is-target' : undefined}>
      <td>
        <span className="u-muted u-small">{item.역량}</span>
        <br />
        <b>{item.하위요소}</b>
      </td>
      <td>
        {pdf.하위요소 ? (
          <>
            <span className="u-muted u-small">{pdf.역량}</span>
            <br />
            {pdf.하위요소}
          </>
        ) : (
          <span className="u-muted">{fix ? '평가표에 없음' : '못 찾음'}</span>
        )}
        {fix && (
          <>
            <br />
            <span className="c-badge c-badge--good">사람이 고침</span>
          </>
        )}
      </td>
      <td className="u-nowrap">
        {fix ? (
          <>
            사람이 고침
            <br />
            <span className="u-muted u-small">원래: {item.연결방법 ?? '못 찾음'}</span>
          </>
        ) : (
          (item.연결방법 ?? '–')
        )}
      </td>
      <td className="u-nowrap">
        {check ? (
          <span className="c-badge c-badge--good">검토함</span>
        ) : warnings.length ? (
          <span className="c-badge c-badge--mid">확인 필요</span>
        ) : (
          <span className="c-badge c-badge--good">연결됨</span>
        )}
      </td>
      <td>
        <div className="c-cell-stack">
          {warnings.map((w) => (
            <span key={w} className={`u-small${check ? ' c-linkwarn--done' : ''}`}>
              {w}
            </span>
          ))}
          {alias &&
            (confirmed ? (
              <span className="c-row">
                <span className="c-badge c-badge--good">고객사 확인함</span>
                <button className="c-button c-button--small" onClick={() => onConfirm(false)}>
                  확인 취소
                </button>
              </span>
            ) : (
              <span>
                <button className="c-button c-button--small c-button--ghost" onClick={() => onConfirm(true)}>
                  고객사 확인함
                </button>
              </span>
            ))}
          {!warnings.length && !alias && <span className="u-muted u-small">–</span>}
        </div>
      </td>
      <td className="u-small u-muted">{item.출처.join(', ') || '–'}</td>
      <td>
        {review ? (
          <div className="c-linkact">
            <label className="c-check__mark">
              <input type="checkbox" checked={!!check} aria-label={`${item.하위요소} 사람이 검토함`} onChange={(e) => onCheck(e.target.checked)} />
              검토함
            </label>
            {check && (
              <span className="u-muted u-small">
                {check.by ? `${check.by} · ` : ''}
                {check.at}
              </span>
            )}
            <span className="c-check__btns">
              <button type="button" className="c-button c-button--small" disabled={!canGo} title={canGo ? undefined : '평가 기준에 같은 이름의 항목이 없습니다'} onClick={onGo}>
                바로가기
              </button>
              <button type="button" className={`c-button c-button--small${fixing ? '' : ' c-button--primary'}`} aria-expanded={fixing} onClick={() => onFixing(!fixing)}>
                {fixing ? '닫기' : '수정하기'}
              </button>
            </span>
            {!canGo && <span className="u-muted u-small">평가 기준에 "{item.하위요소}" 항목이 없어 바로 갈 수 없습니다.</span>}
          </div>
        ) : (
          <span className="u-muted u-small">–</span>
        )}
      </td>
    </tr>
  )
}

/** 수정하기: 이 엑셀 하위요소를 평가표(PDF)의 어느 기준과 이을지 고른다 */
function LinkFixEditor({
  item,
  options,
  fix,
  onSave,
  onReset,
  onClose,
}: {
  item: LinkReviewItem
  options: ReturnType<typeof linkTargets>
  fix: LinkFix | null
  onSave: (f: Omit<LinkFix, 'by' | 'at'>) => void
  onReset: () => void
  onClose: () => void
}) {
  const NONE = '__none__'
  const keyOf = (o: { pdf_역량: string | null; pdf_하위요소: string | null }) => `${o.pdf_역량 ?? ''}|${o.pdf_하위요소 ?? ''}`
  const current = fix ?? { pdf_역량: item.pdf_역량, pdf_하위요소: item.pdf_하위요소, pdf_묶음: item.pdf_묶음 }
  const [pick, setPick] = useState(current.pdf_하위요소 ? keyOf(current) : NONE)
  const chosen = options.find((o) => keyOf(o) === pick)

  return (
    <div className="c-fix">
      <p className="c-fix__note">
        엑셀 <b>{item.역량} · {item.하위요소}</b>을(를) 평가표(PDF)의 어느 기준과 이을까요? 지금: {current.pdf_하위요소 ? `${current.pdf_역량 ?? ''} · ${current.pdf_하위요소}` : '연결 없음'}
      </p>
      <label className="c-fix__field">
        <span>평가표(PDF) 기준</span>
        <select className="c-select" autoFocus value={pick} onChange={(e) => setPick(e.target.value)}>
          {options.map((o) => (
            <option key={keyOf(o)} value={keyOf(o)}>
              {o.pdf_역량 ? `${o.pdf_역량} · ` : ''}
              {o.pdf_하위요소}
              {o.pdf_역량 === null ? ' (아직 연결되지 않은 기준)' : ''}
            </option>
          ))}
          <option value={NONE}>평가표에 없음 (연결하지 않음)</option>
        </select>
      </label>
      <p className="u-muted u-small">고친 연결은 이 화면에만 남고, 연결 도구의 결과 파일에는 아직 저장되지 않습니다.</p>
      <div className="c-fix__foot">
        <span className="c-row">
          {fix && (
            <button type="button" className="c-button c-button--small" onClick={onReset}>
              원래대로
            </button>
          )}
          <button type="button" className="c-button c-button--small" onClick={onClose}>
            닫기
          </button>
        </span>
        <button
          type="button"
          className="c-button c-button--small c-button--primary"
          onClick={() => onSave(chosen ? { pdf_역량: chosen.pdf_역량, pdf_하위요소: chosen.pdf_하위요소, pdf_묶음: chosen.pdf_묶음 } : { pdf_역량: null, pdf_하위요소: null, pdf_묶음: null })}
        >
          이렇게 연결
        </button>
      </div>
    </div>
  )
}
