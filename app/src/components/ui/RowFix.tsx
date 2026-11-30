import type { ReactNode } from 'react'
import { parseScoreInput } from '../../lib/scoreRules'
import { useStore } from '../../store/context'
import type { ScoreRow } from '../../types/domain'

// 입력 검증·점수-근거 검증의 "수정하기": 목록 안에서 그 행의 이름·점수·대상자를 바로 고친다.
// 평가 데이터 화면의 평가 기록 표와 같은 값을 고친다. (빈 칸은 0점이 아니라 미입력)
export type FixMode = 'name' | 'scores' | 'target'

interface Props {
  rowId: string
  mode: FixMode
  /** mode가 scores일 때 고칠 평가 항목 */
  itemIds?: readonly string[]
  /** 고치는 칸 위에 보일 참고 문장 */
  note?: ReactNode
  onDone: () => void
}

export default function RowFix({ rowId, mode, itemIds = [], note, onDone }: Props) {
  const { activeProject: project, patchActive } = useStore()
  const row = project?.rows.find((r) => r.id === rowId)
  if (!project || !row) return <p className="c-fix__none">평가 기록에서 이 행을 찾지 못했습니다. 평가 데이터 화면에서 확인해 주세요.</p>

  const set = (fn: (r: ScoreRow) => ScoreRow) => patchActive((p) => ({ rows: p.rows.map((r) => (r.id === rowId ? fn(r) : r)) }))
  const items = project.rubric.items.filter((it) => itemIds.includes(it.id))
  const people = [...new Set(project.rows.filter((r) => r.type === 'individual' && r.name.trim()).map((r) => r.name.trim()))]
  const who = row.name.trim() || '이름 없는 행'

  return (
    <div className="c-fix">
      {note && <p className="c-fix__note">{note}</p>}

      {mode === 'name' && (
        <label className="c-fix__field">
          <span>이름</span>
          <input className="c-input" autoFocus value={row.name} placeholder="대상자 이름" onChange={(e) => set((x) => ({ ...x, name: e.target.value }))} />
        </label>
      )}

      {mode === 'scores' &&
        items.map((it, i) => {
          const v = row.scores[it.id]
          const over = typeof v === 'number' && (v < 0 || v > it.max)
          return (
            <label key={it.id} className={`c-fix__field${over ? ' is-bad' : ''}`}>
              <span>
                {who} · {it.competency} · {it.name} <small>0~{it.max}</small>
              </span>
              <input
                className="c-input c-input--num"
                autoFocus={i === 0}
                inputMode="decimal"
                placeholder="–"
                aria-invalid={over}
                value={v ?? ''}
                onChange={(e) => {
                  const next = parseScoreInput(e.target.value)
                  if (next === undefined) return
                  set((x) => ({ ...x, scores: { ...x.scores, [it.id]: next } }))
                }}
              />
            </label>
          )
        })}

      {mode === 'target' && (
        <label className="c-fix__field">
          <span>{who}의 대상자</span>
          <select className="c-select" autoFocus value={row.target ?? ''} onChange={(e) => set((x) => ({ ...x, target: e.target.value || null }))}>
            <option value="">고르세요</option>
            {people.map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </label>
      )}

      <div className="c-fix__foot">
        {mode === 'scores' && <span className="u-muted u-small">비워 두면 0점이 아니라 미입력으로 남습니다.</span>}
        <button type="button" className="c-button c-button--small c-button--primary" onClick={onDone}>
          다 고쳤어요
        </button>
      </div>
    </div>
  )
}
