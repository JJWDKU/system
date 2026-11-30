import { useState } from 'react'
import { useNavigate } from 'react-router'
import FileImport from '../components/ui/FileImport'
import NoProject from '../components/ui/NoProject'
import PageHead from '../components/ui/PageHead'
import RowFix from '../components/ui/RowFix'
import { cellFor } from '../lib/inputCheck'
import { today } from '../lib/ids'
import { analysisGap, analysisKey, analysisStats, isMismatch, needsReview, parseAnalysis, showGap, showLevel, sortByGap } from '../lib/pipelineFiles'
import { useAuth } from '../store/authContext'
import { useStore } from '../store/context'
import type { AnalysisFile, AnalysisResult } from '../types/pipeline'

// 점수-근거 검증. 검증 도구(ai_work의 analyze.py)가 만든 analysis_<과제>.json을 보여 준다.
// AI가 평가자 점수를 보지 않고 근거와 기준만으로 판단한 수준을, 평가자가 준 점수와 나란히 놓고 차이가 큰 것부터 본다.
// TODO(서버 연결 후): 서버를 추후 OpenRouter로 연결하면 파일 가져오기 대신 서버에서 받는다.
type Filter = 'all' | 'warning' | 'mismatch' | 'todo'
type Sort = 'gap' | 'person'

const FILTERS: { id: Filter; label: string }[] = [
  { id: 'all', label: '전체' },
  { id: 'warning', label: '확인 필요만' },
  { id: 'mismatch', label: '불일치 의심만' },
  { id: 'todo', label: '검토 안 한 것만' },
]

export default function ScoreCheckPage() {
  const { activeProject: project, activeCompany, patchActive } = useStore()
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [taskName, setTaskName] = useState<string | null>(null)
  const [filter, setFilter] = useState<Filter>('mismatch')
  const [sort, setSort] = useState<Sort>('gap')
  const [person, setPerson] = useState('')
  const [fixing, setFixing] = useState<string | null>(null)
  const { operator } = useAuth()
  const navigate = useNavigate()

  if (!project) return <NoProject title="점수-근거 검증" />
  const analyses = project.pipeline.analyses ?? {}
  const tasks = Object.keys(analyses)
  const current = analyses[taskName ?? ''] ?? analyses[tasks[0]]

  async function onFiles(files: File[]) {
    const done: string[] = []
    const failed: string[] = []
    const next: Record<string, AnalysisFile> = {}
    for (const file of files) {
      const res = parseAnalysis(await file.text())
      if (res.ok) {
        next[res.data.과제] = res.data
        done.push(`${res.data.과제} ${res.data.results.length}건`)
      } else failed.push(`${file.name}: ${res.error}`)
    }
    if (done.length) {
      // 같은 과제의 결과는 새 파일로 바꾼다.
      patchActive((p) => ({ pipeline: { ...p.pipeline, analyses: { ...(p.pipeline.analyses ?? {}), ...next } } }))
      setTaskName(Object.keys(next)[0])
      setPerson('')
    }
    setMsg({ ok: failed.length === 0, text: [done.length ? `가져옴: ${done.join(', ')}` : '', ...failed].filter(Boolean).join(' / ') })
  }

  const clear = () => {
    patchActive((p) => ({ pipeline: { ...p.pipeline, analyses: {} } }))
    setMsg(null)
  }

  const checked = project.pipeline.scoreChecked ?? {}
  const setChecked = (key: string, on: boolean) =>
    patchActive((p) => {
      const next = { ...(p.pipeline.scoreChecked ?? {}) }
      if (on) next[key] = { by: operator?.name ?? '', at: today() }
      else delete next[key]
      return { pipeline: { ...p.pipeline, scoreChecked: next } }
    })
  const results = current?.results ?? []
  const stats = analysisStats(results)
  const people = [...new Set(results.map((r) => r.대상자))]
  const filtered = results.filter(
    (r) =>
      (!person || r.대상자 === person) &&
      (filter === 'all' ||
        (filter === 'warning' ? r.상태 === 'warning' : filter === 'todo' ? needsReview(r) && !checked[analysisKey(current.과제, r)] : isMismatch(r))),
  )
  const shown = sort === 'gap' ? sortByGap(filtered) : [...filtered].sort((a, b) => a.대상자.localeCompare(b.대상자, 'ko'))

  return (
    <div className="l-stack">
      <PageHead
        title="점수-근거 검증"
        context={`${activeCompany?.name ?? ''} · ${project.title}`} description={`평가자가 준 점수와, AI가 점수를 보지 않고 근거와 기준만으로 판단한 수준을 비교합니다.`}
      />

      <FileImport
        title="점수-근거 검증 결과 가져오기"
        description={
          <>
            검증 도구(<code>ai_work</code>의 <code>analyze.py</code>)가 만든 <code>analysis_&lt;과제&gt;.json</code>을 가져옵니다. 과제(CP, BEI 등)마다 한 파일이고, 여러 개를
            한 번에 고를 수 있습니다. 대상자 이름이 든 파일이므로 이 브라우저 안에서만 읽고 서버로 보내지 않습니다.
          </>
        }
        buttonLabel="analysis 파일 선택"
        accept=".json,application/json"
        multiple
        onFiles={onFiles}
      >
        {msg && (
          <p className={`c-alert ${msg.ok ? 'c-alert--ok' : 'c-alert--error'}`} role={msg.ok ? 'status' : 'alert'}>
            {msg.text}
          </p>
        )}
        {tasks.length > 0 && (
          <div className="c-row c-row--between">
            <span className="u-muted u-small">가져온 과제: {tasks.join(', ')}</span>
            <button className="c-button c-button--small c-button--danger" onClick={clear}>
              가져온 결과 지우기
            </button>
          </div>
        )}
      </FileImport>

      {!current ? (
        <section className="c-card">
          <p className="c-empty">아직 가져온 점수-근거 검증 결과가 없습니다. 위에서 analysis 파일을 가져오세요.</p>
        </section>
      ) : (
        <>
          {tasks.length > 1 && (
            <div className="c-chips" role="group" aria-label="과제">
              {tasks.map((t) => (
                <button
                  key={t}
                  className={`c-chip${t === current.과제 ? ' is-active' : ''}`}
                  onClick={() => {
                    setTaskName(t)
                    setPerson('')
                  }}
                >
                  {t}
                </button>
              ))}
            </div>
          )}

          <div className="l-grid l-grid--cards">
            <div className="c-card c-stat">
              <span className="u-muted u-small">검증한 항목</span>
              <b className="c-stat__value">{stats.total}건</b>
            </div>
            <div className="c-card c-stat">
              <span className="u-muted u-small">점수-근거 불일치 의심</span>
              <b className={`c-stat__value${stats.mismatch ? ' c-stat__value--low' : ''}`}>{stats.mismatch}건</b>
              <span className="u-muted u-small">
                사람 검토 {results.filter((r) => needsReview(r) && checked[analysisKey(current.과제, r)]).length} / {results.filter(needsReview).length}건
              </span>
            </div>
            <div className="c-card c-stat">
              <span className="u-muted u-small">확인 필요 (판단 못 함 {stats.undecided}건 포함)</span>
              <b className={`c-stat__value${stats.warning ? ' c-stat__value--mid' : ''}`}>{stats.warning}건</b>
            </div>
          </div>

          <section className="c-card">
            <div className="c-row c-row--between">
              <h2 className="c-card__title">
                {current.과제} 검증 결과 <span className="u-muted u-small">AI 모델: {current.모델 || '-'}</span>
              </h2>
              <div className="c-row">
                <select className="c-select" aria-label="대상자" value={person} onChange={(e) => setPerson(e.target.value)}>
                  <option value="">대상자 전체</option>
                  {people.map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                </select>
                <select className="c-select" aria-label="정렬" value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
                  <option value="gap">차이가 큰 순</option>
                  <option value="person">대상자 순</option>
                </select>
              </div>
            </div>
            <div className="c-chips" role="group" aria-label="보기">
              {FILTERS.map((f) => (
                <button key={f.id} className={`c-chip${filter === f.id ? ' is-active' : ''}`} onClick={() => setFilter(f.id)}>
                  {f.label}
                </button>
              ))}
            </div>
            <p className="c-card__text u-small">
              차이 = AI 판단 − 평가자 점수. 차이가 1점 이상이면 검증 도구가 "불일치 의심"으로 표시합니다. 항목을 누르면 AI의 판단 이유와 근거 원문을 볼 수 있습니다. AI 판단은
              참고용이며, 점수를 고칠지는 사람이 정합니다. 사람이 봐야 하는 항목에는 "바로가기"(평가 데이터의 그 칸), "수정하기"(여기서 바로 점수 고치기), "검토함" 체크가 있습니다.
            </p>

            <div className="c-check-list">
              {shown.map((r, i) => (
                <CheckItem
                  key={`${r.대상자}|${r.평가자}|${r.역량}|${r.하위요소}|${i}`}
                  r={r}
                  cell={cellFor(project.rubric, project.rows, r)}
                  check={checked[analysisKey(current.과제, r)] ?? null}
                  onCheck={(on) => setChecked(analysisKey(current.과제, r), on)}
                  fixing={fixing === `${analysisKey(current.과제, r)}|${i}`}
                  onFix={(on) => setFixing(on ? `${analysisKey(current.과제, r)}|${i}` : null)}
                  onGo={(c) => navigate('/upload', { state: { focusRow: c.rowId, focusItem: c.itemId } })}
                />
              ))}
              {!shown.length && <p className="c-empty">이 보기에 해당하는 항목이 없습니다.</p>}
            </div>

            {current.건너뜀.length > 0 && (
              <details className="c-details">
                <summary>
                  <span className="u-small">평가 기준이 없어 검증하지 않은 항목 {current.건너뜀.length}건</span>
                </summary>
                <div className="c-details__body u-small">
                  {current.건너뜀.map((s) => (
                    <span key={s}>{s}</span>
                  ))}
                </div>
              </details>
            )}
          </section>
        </>
      )}
    </div>
  )
}

interface CheckItemProps {
  r: AnalysisResult
  /** 이 항목이 가리키는 평가 기록 칸. 대상자 행을 못 찾으면 null */
  cell: { rowId: string; itemId: string | null } | null
  check: { by: string; at: string } | null
  onCheck: (on: boolean) => void
  fixing: boolean
  onFix: (on: boolean) => void
  onGo: (cell: { rowId: string; itemId: string | null }) => void
}

function CheckItem({ r, cell, check, onCheck, fixing, onFix, onGo }: CheckItemProps) {
  const gap = analysisGap(r)
  const mismatch = isMismatch(r)
  const review = needsReview(r)
  return (
    <div className={`c-checkitem${check ? ' is-checked' : ''}`}>
      <details className={`c-details${mismatch && !check ? ' is-flagged' : ''}`}>
        <summary>
          <span className="c-row c-row--between">
            <span>
              <b>{r.대상자}</b> <span className="u-muted u-small">평가자 {r.평가자 || '-'}</span>
            </span>
            <span className="c-row">
              {mismatch && <span className="c-badge c-badge--low">불일치 의심</span>}
              {r.AI_판단 === null && <span className="c-badge c-badge--mid">AI 판단 못 함</span>}
              {!mismatch && r.상태 === 'warning' && r.AI_판단 !== null && <span className="c-badge c-badge--mid">확인 필요</span>}
              {r.상태 === 'ok' && <span className="c-badge c-badge--good">일치</span>}
              {check && <span className="c-badge c-badge--good">검토함</span>}
            </span>
          </span>
          <span className="u-small">
            {r.역량} · {r.하위요소}
          </span>
          <span className="c-score-pair" aria-label="점수 비교">
            <span>
              평가자 <b>{showLevel(r.평가자_점수)}</b>
            </span>
            <span>
              AI 판단 <b>{showLevel(r.AI_판단)}</b>
            </span>
            <span className={gap !== null && Math.abs(gap) >= 1 ? 'c-gap is-large' : 'c-gap'}>차이 {showGap(gap)}</span>
          </span>
        </summary>
        <div className="c-details__body">
          {r.판단_이유 && (
            <p className="u-small">
              <b>AI 판단 이유</b> {r.판단_이유}
              {r.가까운_기준 && <span className="u-muted"> (가까운 기준: {r.가까운_기준})</span>}
              {r.확신도 !== null && <span className="u-muted"> · 확신도 {r.확신도}</span>}
            </p>
          )}
          {r.근거_인용.length > 0 ? (
            r.근거_인용.map((q, i) => (
              <p key={i} className={`c-quote${q.구분 === '+' ? ' c-quote--plus' : q.구분 === '-' ? ' c-quote--minus' : ''}`}>
                <b>({q.구분 || '?'})</b>
                {q.원문}
              </p>
            ))
          ) : (
            <p className="u-muted u-small">AI가 고른 근거가 없습니다.</p>
          )}
          {r.사유.length > 0 && (
            <ul className="c-issues">
              {r.사유.map((s) => (
                <li key={s} className={`c-alert ${s.includes('불일치') ? 'c-alert--error' : 'c-alert--warn'}`}>
                  {s}
                </li>
              ))}
            </ul>
          )}
        </div>
      </details>
      {review && (
        <div className="c-check__acts">
          <label className="c-check__mark">
            <input type="checkbox" checked={!!check} onChange={(e) => onCheck(e.target.checked)} />
            사람이 검토함
            {check && (
              <span className="u-muted u-small">
                {check.by ? `${check.by} · ` : ''}
                {check.at}
              </span>
            )}
          </label>
          <span className="c-check__btns">
            <button type="button" className="c-button c-button--small" disabled={!cell} onClick={() => cell && onGo(cell)}>
              바로가기
            </button>
            <button
              type="button"
              className={`c-button c-button--small${fixing ? '' : ' c-button--primary'}`}
              disabled={!cell?.itemId}
              aria-expanded={fixing}
              onClick={() => onFix(!fixing)}
            >
              {fixing ? '닫기' : '수정하기'}
            </button>
          </span>
          {!cell && <p className="c-check__why">평가 데이터에 "{r.대상자}" 행이 없어 바로 갈 수 없습니다.</p>}
          {cell && !cell.itemId && <p className="c-check__why">평가표에서 "{r.하위요소}" 항목을 찾지 못해 행까지만 갑니다.</p>}
        </div>
      )}
      {fixing && cell?.itemId && (
        <RowFix
          rowId={cell.rowId}
          mode="scores"
          itemIds={[cell.itemId]}
          note={
            <>
              검증 파일: 평가자({r.평가자 || '-'}) {showLevel(r.평가자_점수)} · AI 판단 {showLevel(r.AI_판단)}. 아래는 평가 데이터에 저장된 점수입니다.
            </>
          }
          onDone={() => {
            onFix(false)
            onCheck(true)
          }}
        />
      )}
    </div>
  )
}
