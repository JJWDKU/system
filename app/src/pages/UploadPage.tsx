import { useEffect, useRef, useState, type DragEvent } from 'react'
import { Link, useLocation } from 'react-router'
import { MissingBadge } from '../components/ui/GradeBadge'
import { useAsk } from '../components/ui/useAsk'
import NoProject from '../components/ui/NoProject'
import PageHead from '../components/ui/PageHead'
import { download } from '../lib/download'
import { uid } from '../lib/ids'
import { importScores, readTable, templateCsv } from '../lib/importers'
import { parseScoreInput } from '../lib/scoreRules'
import { useScoring } from '../lib/useScoring'
import { useStore } from '../store/context'
import { ROW_TYPE_LABEL, type RowType, type ScoreRow } from '../types/domain'

// 평가 데이터(채점 엑셀 가져오기 + 평가 기록). 도윤 브랜치 src/tabs/DataTab.jsx에서 옮김.
export default function UploadPage() {
  const { activeProject: project, activeCompany, patchActive } = useStore()
  const calc = useScoring(project)
  const fileRef = useRef<HTMLInputElement>(null)
  const [msg, setMsg] = useState<{ ok: boolean; text: string; extra?: string } | null>(null)
  const [over, setOver] = useState(false)
  const [askDialog, ask] = useAsk()
  // 입력 검증·점수-근거 검증의 "바로가기"로 오면 그 행(과 칸)을 표시하고 커서를 둔다.
  const location = useLocation()
  const focus = (location.state as { focusRow?: string; focusItem?: string | null } | null) ?? null
  const focusRow = focus?.focusRow ?? null
  const focusItem = focus?.focusItem ?? null
  useEffect(() => {
    if (!focusRow) return
    const t = window.setTimeout(() => {
      const el = document.getElementById(focusItem ? `cell-${focusRow}-${focusItem}` : `name-${focusRow}`) as HTMLInputElement | null
      el?.scrollIntoView?.({ block: 'center', behavior: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
      el?.focus({ preventScroll: true })
    }, 0)
    return () => window.clearTimeout(t)
  }, [focusRow, focusItem, location.key])

  if (!project) return <NoProject title="평가 데이터" />
  const { rubric, rows } = project
  const issues = calc.data?.issues ?? []

  const setRow = (id: string, fn: (r: ScoreRow) => ScoreRow) => patchActive((p) => ({ rows: p.rows.map((r) => (r.id === id ? fn(r) : r)) }))

  async function onFile(file: File | undefined) {
    if (!file || !project) return
    try {
      const res = importScores(rubric, await readTable(file))
      const choice =
        rows.length === 0
          ? 'replace'
          : await ask({
              title: '평가 데이터 가져오기',
              message: (
                <p>
                  {res.rows.length}행을 읽었습니다. 지금 평가 기록 {rows.length}행을 새 파일로 바꿀까요, 뒤에 추가할까요?
                </p>
              ),
              actions: [
                { label: '뒤에 추가', value: 'append' as const },
                { label: '기존 기록 바꾸기', value: 'replace' as const, tone: 'primary' },
              ],
            })
      if (!choice) {
        if (fileRef.current) fileRef.current.value = ''
        return
      }
      const replace = choice === 'replace'
      patchActive((p) => ({ rows: replace ? res.rows : [...p.rows, ...res.rows] }))
      setMsg({
        ok: true,
        text: `${res.rows.length}행을 가져왔습니다. 평가표 항목과 맞춘 열 ${res.matched}/${rubric.items.length}개`,
        extra: res.unmatched.length ? `평가표에 없는 열(무시함): ${res.unmatched.join(', ')}` : '',
      })
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message })
    }
    if (fileRef.current) fileRef.current.value = ''
  }

  const onDrop = (e: DragEvent) => {
    e.preventDefault()
    setOver(false)
    onFile(e.dataTransfer.files[0])
  }

  return (
    <div className="l-stack">
      {askDialog}
      <PageHead title="평가 데이터" context={`${activeCompany?.name ?? ''} · ${project.title}`} />

      {!rubric.items.length && (
        <p className="c-alert c-alert--warn">
          평가 항목이 없습니다. 먼저 <Link to="/criteria">평가 기준</Link>에서 평가표를 만들어 주세요. 엑셀의 열은 평가표 항목과 맞춰 읽습니다.
        </p>
      )}

      <section
        className={`c-card c-drop${over ? ' is-over' : ''}`}
        onDragOver={(e) => {
          e.preventDefault()
          setOver(true)
        }}
        onDragLeave={() => setOver(false)}
        onDrop={onDrop}
      >
        <h2 className="c-card__title">채점이 끝난 엑셀 가져오기</h2>
        <p className="c-card__text">
          첫 행은 헤더입니다: <code>이름, 유형(선택), 항목명…</code> 항목명은 "항목" 또는 "역량 · 항목"으로 평가표와 맞춥니다. 이름에 "평균"이 들어가거나 유형이
          "평가위원 평균 / 전체 평균"이면 개인과 따로 처리합니다. <b>빈 칸은 0점이 아니라 미입력</b>입니다.
        </p>
        <div className="c-row">
          <button className="c-button c-button--primary" onClick={() => fileRef.current?.click()}>
            엑셀 파일 선택 (.xlsx, .csv)
          </button>
          <button className="c-button" disabled={!rubric.items.length} onClick={() => download('평가점수_양식.csv', templateCsv(rubric))}>
            입력 양식 내려받기
          </button>
          <span className="u-muted u-small">또는 이 상자에 파일을 끌어다 놓기</span>
          <input ref={fileRef} type="file" accept=".xlsx,.csv" hidden onChange={(e) => onFile(e.target.files?.[0])} />
        </div>
        {msg && (
          <p className={`c-alert ${msg.ok ? 'c-alert--ok' : 'c-alert--error'}`} role={msg.ok ? 'status' : 'alert'}>
            {msg.text}
            {msg.extra && (
              <>
                <br />
                {msg.extra}
              </>
            )}
          </p>
        )}
      </section>

      {calc.error && (
        <p className="c-alert c-alert--error" role="alert">
          점수를 계산하지 못했습니다. {calc.error}
        </p>
      )}
      {issues.length > 0 && (
        <p className="c-alert c-alert--warn">
          입력 검증에서 확인할 내용이 {issues.length}건 있습니다. <Link to="/validation">입력 검증 보기</Link>
        </p>
      )}

      <section className="c-card">
        <div className="c-row c-row--between">
          <h2 className="c-card__title">
            평가 기록 <span className="c-badge">{rows.length}건</span>
          </h2>
          <button className="c-button" onClick={() => patchActive((p) => ({ rows: [...p.rows, { id: uid(), name: '', type: 'individual', scores: {} }] }))}>
            + 행 추가
          </button>
        </div>
        <div className="c-table-wrap">
          <table className="c-table c-table--dense">
            <thead>
              <tr>
                <th>이름</th>
                <th>유형</th>
                {rubric.items.map((it) => (
                  <th key={it.id} title={`${it.competency} · ${it.name}`}>
                    {it.name}
                    <small>/{it.max}</small>
                  </th>
                ))}
                <th>합계 (입력분)</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const s = calc.data?.rows[r.id]
                return (
                  <tr key={r.id} id={`row-${r.id}`} className={`${r.type !== 'individual' ? 'is-avg' : ''}${r.id === focusRow ? ' is-target' : ''}`.trim() || undefined}>
                    <td>
                      <input id={`name-${r.id}`} className="c-input w-28" aria-label="이름" value={r.name} onChange={(e) => setRow(r.id, (x) => ({ ...x, name: e.target.value }))} />
                    </td>
                    <td>
                      <select className="c-select w-28" aria-label="유형" value={r.type} onChange={(e) => setRow(r.id, (x) => ({ ...x, type: e.target.value as RowType }))}>
                        {Object.entries(ROW_TYPE_LABEL).map(([k, v]) => (
                          <option key={k} value={k}>
                            {v}
                          </option>
                        ))}
                      </select>
                    </td>
                    {rubric.items.map((it) => (
                      <td key={it.id} className={r.id === focusRow && it.id === focusItem ? 'is-target' : undefined}>
                        <input
                          id={`cell-${r.id}-${it.id}`}
                          className="c-input c-input--num"
                          aria-label={`${r.name || '이름 없음'} ${it.name} 점수`}
                          inputMode="decimal"
                          placeholder="–"
                          value={r.scores[it.id] ?? ''}
                          onChange={(e) => {
                            const v = parseScoreInput(e.target.value)
                            if (v === undefined) return
                            setRow(r.id, (x) => ({ ...x, scores: { ...x.scores, [it.id]: v } }))
                          }}
                        />
                      </td>
                    ))}
                    <td className="u-nowrap">
                      {s ? (
                        <>
                          {s.sum}/{s.max} <MissingBadge missing={s.missing} />
                        </>
                      ) : (
                        '–'
                      )}
                    </td>
                    <td>
                      <button
                        className="c-button c-button--small c-button--danger"
                        aria-label={`${r.name || '이름 없음'} 행 삭제`}
                        onClick={() => patchActive((p) => ({ rows: p.rows.filter((x) => x.id !== r.id) }))}
                      >
                        삭제
                      </button>
                    </td>
                  </tr>
                )
              })}
              {!rows.length && (
                <tr>
                  <td colSpan={rubric.items.length + 4} className="c-empty">
                    아직 평가 기록이 없습니다. 엑셀을 가져오거나 행을 추가하세요.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  )
}
