import { useRef, useState } from 'react'
import PeoplePicker from '../components/ui/PeoplePicker'
import { api } from '../api/client'
import { useAsk } from '../components/ui/useAsk'
import { feedbackToEntries } from '../lib/aiComments'
import { labelFor } from '../lib/anonymize'
import CalcStatus from '../components/ui/CalcStatus'
import FileImport from '../components/ui/FileImport'
import GradeBadge from '../components/ui/GradeBadge'
import NoProject from '../components/ui/NoProject'
import PageHead from '../components/ui/PageHead'
import { commentLength, competenciesOf, confirmBlocker, lengthWarning, LENGTH_TARGET, newManualComment, unresolvedMissing } from '../lib/comments'
import { commentDraftsToEntries, parseCommentDrafts } from '../lib/pipelineFiles'
import { compScore5, levelSentence, showScore5 } from '../lib/scale5'
import { useScoring } from '../lib/useScoring'
import { useStore } from '../store/context'
import { commentKey, type CommentEntry, type CommentParagraph, type ParagraphKind } from '../types/domain'

// 코멘트 검토. 고객사 담당자가 AI 초안을 검수한 뒤 확정한다. 문구는 직접 고칠 수 있다.
// 고객 확정 규칙: 3문단(수준·강점·보완·발전), 평가자가 근거를 안 썼으면 AI가 채우지 않고 "근거 없음, 검토 필요"로 멈춘다.
// 초안은 AI 파트가 만든 코멘트 초안 파일에서 가져오고(제안 형식, docs.md 5.2), 파일이 없으면 직접 작성한다.
// 파일이 없으면 "AI로 초안 만들기"로 서버 AI(/api/feedback)에 점수만 보내 초안을 받는다(이름 대신 라벨, lib/aiComments.ts).
// 대상자 목록은 "확정 안 됨", "근거 없음"으로 거를 수 있고, 한 사람의 확정할 수 있는 코멘트를 한 번에 확정할 수 있다.
const KIND_HINT: Record<ParagraphKind, string> = {
  수준: '점수 구간에 따른 첫 문장 (고객 확정 표)',
  강점: '평가자 (+) 근거를 평가지표 언어로 바꿔 쓴 문장',
  '보완·발전': '평가자 (−) 근거와 발전 방향. 단정적·부정적 표현은 피합니다.',
}

export default function CommentsPage() {
  const { activeProject: project, activeCompany, patchActive, patchProject } = useStore()
  const calc = useScoring(project)
  const [selected, setSelected] = useState<string | null>(null)
  const [showSources, setShowSources] = useState(true)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [filter, setFilter] = useState<'all' | 'todo' | 'missing'>('all')
  const [ai, setAi] = useState<{ done: number; total: number; running: boolean; text: string; ok: boolean } | null>(null)
  const stop = useRef<AbortController | null>(null)
  const [askDialog, ask] = useAsk()

  if (!project) return <NoProject title="코멘트 검토" />
  const head = (
    <PageHead title="코멘트 검토" context={`${activeCompany?.name ?? ''} · ${project.title}`} description={`AI 초안을 검수하고 확정합니다. 확정한 코멘트가 보고서에 들어갑니다.`} />
  )
  const d = calc.data
  const people = project.rows.filter((r) => r.type === 'individual')
  if (!d) {
    return (
      <div className="l-stack">
        {head}
        <CalcStatus calc={calc} />
      </div>
    )
  }
  const comps = competenciesOf(project.rubric)
  const row = people.find((r) => r.id === selected) ?? people[0]

  async function onFiles(files: File[]) {
    const file = files[0]
    const res = parseCommentDrafts(await file.text())
    if (!res.ok) {
      setMsg({ ok: false, text: `${file.name}: ${res.error}` })
      return
    }
    const { entries, unmatched } = commentDraftsToEntries(res.data, project?.rows ?? [])
    // 확정한 코멘트는 새 초안으로 덮어쓰지 않는다
    const skipped = Object.keys(entries).filter((k) => project?.comments[k]?.status === 'confirmed').length
    patchActive((p) => {
      const next = { ...p.comments }
      for (const [key, e] of Object.entries(entries)) {
        if (next[key]?.status !== 'confirmed') next[key] = e
      }
      return { comments: next }
    })
    const count = Object.keys(entries).length
    setMsg({
      ok: true,
      text: `${file.name}: 코멘트 ${count}개를 가져왔습니다.${skipped ? ` 이미 확정한 ${skipped}개는 그대로 두었습니다.` : ''}${
        unmatched.length ? ` 평가 기록에 없는 대상자(건너뜀): ${unmatched.join(', ')}` : ''
      }`,
    })
  }

  const setEntry = (key: string, entry: CommentEntry) => patchActive((p) => ({ comments: { ...p.comments, [key]: entry } }))

  // ── AI로 초안 만들기: 점수만 라벨과 함께 보내고, 받은 문장을 실명으로 되돌려 넣는다. 확정한 코멘트는 그대로 둔다.
  const pid = project.id
  const scoreOf = (rowId: string, comp: string) => {
    const stat = d.rows[rowId]?.comps.find((c) => c.name === comp)
    return stat ? compScore5(stat) : null
  }
  const hasDraft = (rowId: string) => comps.some((c) => project.comments[commentKey(rowId, c)])
  async function runAi(targets: typeof people) {
    if (!project || !targets.length) return
    const ctl = new AbortController()
    stop.current = ctl
    let done = 0
    let local = 0
    let why = ''
    setAi({ done, total: targets.length, running: true, text: '', ok: true })
    for (const r of targets) {
      if (ctl.signal.aborted) break
      const label = labelFor(people.findIndex((x) => x.id === r.id))
      try {
        const res = await api.feedback(project.rubric, label, r.scores, ctl.signal)
        if (res.source === 'local') {
          local += 1
          why ||= res.warning
        }
        const out = feedbackToEntries(res, comps, (c) => levelSentence(c, scoreOf(r.id, c)), label, r.name)
        patchProject(pid, (p) => {
          const comments = { ...p.comments }
          const guides = { ...p.guides }
          for (const c of comps) {
            const k = commentKey(r.id, c)
            if (comments[k]?.status !== 'confirmed') comments[k] = out.comments[c]
            if (out.guides[c] && !guides[k]) guides[k] = out.guides[c]
          }
          return { comments, guides }
        })
        done += 1
        setAi({ done, total: targets.length, running: true, text: '', ok: true })
      } catch (e) {
        if ((e as Error).name === 'AbortError') break
        setAi({ done, total: targets.length, running: false, text: `${r.name}에서 멈췄습니다: ${(e as Error).message}`, ok: false })
        return
      }
    }
    setAi({
      done,
      total: targets.length,
      running: false,
      ok: true,
      text: `${done}명의 초안을 만들었습니다.${
        local ? ` 그중 ${local}명은 AI를 쓰지 못해 규칙 기반 문장으로 만들었습니다${why ? ` (${why})` : ' (서버에 AI 키 없음)'}.` : ''
      } 출처 번호가 없으니 평가자 근거와 맞는지 확인한 뒤 확정하세요.`,
    })
  }

  // ── 한 사람의 확정할 수 있는 코멘트를 한 번에 확정 (근거 없음이 남은 것은 건너뜀)
  async function confirmAll(rowId: string, name: string) {
    const keys = comps.map((c) => commentKey(rowId, c)).filter((k) => project?.comments[k] && project.comments[k].status !== 'confirmed')
    const ok = keys.filter((k) => !confirmBlocker(project!.comments[k]))
    if (!ok.length) return
    const yes = await ask({
      title: `${name} 코멘트 ${ok.length}개 확정`,
      message: (
        <p>
          고객사 담당자가 이 코멘트들을 모두 검수했나요? 확정한 코멘트가 보고서에 들어갑니다.
          {keys.length > ok.length && ` 근거 없음이 남은 ${keys.length - ok.length}개는 확정하지 않습니다.`}
        </p>
      ),
      actions: [{ label: `${ok.length}개 확정`, value: true }],
    })
    if (!yes) return
    patchActive((p) => {
      const at = Date.now()
      return { comments: { ...p.comments, ...Object.fromEntries(ok.map((k) => [k, { ...p.comments[k], status: 'confirmed' as const, confirmedAt: at }])) } }
    })
  }

  const statusOf = (rowId: string) => {
    const keys = comps.map((c) => commentKey(rowId, c))
    const confirmed = keys.filter((k) => project.comments[k]?.status === 'confirmed').length
    const missing = keys.reduce((a, k) => a + (project.comments[k] ? unresolvedMissing(project.comments[k]) : 0), 0)
    return { confirmed, total: keys.length, missing }
  }

  return (
    <div className="l-stack">
      {askDialog}
      {head}

      <FileImport
        title="코멘트 초안 가져오기"
        description={
          <>
            AI 파트가 만든 코멘트 초안 파일(<code>대상자별 → 역량별 → 단락·문장·출처 번호</code>, 형식은 docs.md 5.2)을 가져옵니다. 파일이 없으면 아래에서 역량마다 직접
            작성할 수 있습니다. 대상자 이름이 든 파일이므로 이 브라우저 안에서만 읽고 서버로 보내지 않습니다. 이미 확정한 코멘트는 새 초안으로 덮어쓰지 않습니다.
          </>
        }
        buttonLabel="코멘트 초안 파일 선택"
        accept=".json,application/json"
        onFiles={onFiles}
      >
        {msg && (
          <p className={`c-alert ${msg.ok ? 'c-alert--ok' : 'c-alert--error'}`} role={msg.ok ? 'status' : 'alert'}>
            {msg.text}
          </p>
        )}
      </FileImport>

      <section className="c-card">
        <h2 className="c-card__title">AI로 초안 만들기</h2>
        <p className="c-card__text">
          점수를 바탕으로 서버 AI가 역량별 코멘트와 자기개발 가이드 초안을 씁니다. 이름 대신 "대상자 A" 같은 라벨과 점수만 보내고, 받은 뒤 실명으로 되돌립니다. 확정한 코멘트는
          바꾸지 않습니다. 사람마다 AI를 한 번 부르므로 시간이 걸립니다.
        </p>
        <div className="c-row">
          <button className="c-button c-button--primary" disabled={!!ai?.running || !row} onClick={() => row && runAi([row])}>
            {row ? `${row.name} 초안 만들기` : '대상자 초안 만들기'}
          </button>
          <button className="c-button" disabled={!!ai?.running || !people.some((r) => !hasDraft(r.id))} onClick={() => runAi(people.filter((r) => !hasDraft(r.id)))}>
            초안 없는 대상자 모두 ({people.filter((r) => !hasDraft(r.id)).length}명)
          </button>
          {ai?.running && (
            <button className="c-button c-button--ghost" onClick={() => stop.current?.abort()}>
              멈추기
            </button>
          )}
        </div>
        {ai && (
          <div className="grid gap-2">
            {ai.total > 1 && (
              <div className="flex items-center gap-3">
                <div className="h-2 w-48 overflow-hidden rounded-full bg-muted" aria-hidden="true">
                  <div className="h-full bg-primary transition-[width]" style={{ width: `${(ai.done / ai.total) * 100}%` }} />
                </div>
                <span className="u-small tabular-nums">
                  {ai.done}/{ai.total}명 {ai.running && '만드는 중…'}
                </span>
              </div>
            )}
            {ai.running && ai.total === 1 && <span className="u-small u-muted">만드는 중…</span>}
            {ai.text && (
              <p className={`c-alert ${ai.ok ? 'c-alert--ok' : 'c-alert--error'}`} role={ai.ok ? 'status' : 'alert'}>
                {ai.text}
              </p>
            )}
          </div>
        )}
      </section>

      {!row ? (
        <section className="c-card">
          <p className="c-empty">개인 평가 기록이 없습니다. 평가 데이터에서 대상자 점수를 먼저 넣어 주세요.</p>
        </section>
      ) : (
        <div className="l-split">
          <PeoplePicker
            people={people.filter((r) => {
              const st = statusOf(r.id)
              if (filter === 'todo') return st.confirmed < st.total
              if (filter === 'missing') return st.missing > 0
              return true
            })}
            selectedId={row.id}
            onSelect={setSelected}
            label={`평가 대상자 ${people.length}명`}
            filters={
              <div className="flex flex-wrap gap-1" role="tablist" aria-label="대상자 거르기">
                {(
                  [
                    ['all', '전체'],
                    ['todo', '확정 안 됨'],
                    ['missing', '근거 없음'],
                  ] as const
                ).map(([id, label]) => (
                  <button key={id} role="tab" aria-selected={filter === id} className={`c-button c-button--small${filter === id ? ' c-button--primary' : ''}`} onClick={() => setFilter(id)}>
                    {label}
                  </button>
                ))}
              </div>
            }
            meta={(r) => {
              const st = statusOf(r.id)
              return (
                <>
                  확정 {st.confirmed}/{st.total}
                  {st.missing > 0 && <span className="c-badge c-badge--low">근거 없음 {st.missing}</span>}
                </>
              )
            }}
            metaText={(r) => {
              const st = statusOf(r.id)
              return `확정 ${st.confirmed}/${st.total}${st.missing ? ` · 근거 없음 ${st.missing}` : ''}`
            }}
          />

          <div className="l-stack">
            <section className="c-card">
              <div className="c-row c-row--between">
                <h2 className="c-card__title">{row.name}</h2>
                {(() => {
                  const n = comps.filter((c) => {
                    const e = project.comments[commentKey(row.id, c)]
                    return e && e.status !== 'confirmed' && !confirmBlocker(e)
                  }).length
                  return n > 0 ? (
                    <button className="c-button c-button--primary c-button--small" onClick={() => confirmAll(row.id, row.name)}>
                      확정할 수 있는 {n}개 모두 확정
                    </button>
                  ) : null
                })()}
                <label className="c-check">
                  <input type="checkbox" checked={showSources} onChange={(e) => setShowSources(e.target.checked)} />
                  출처 번호 보기
                </label>
              </div>
              <p className="c-card__text u-small">
                역량 점수는 5점 척도입니다. <b>확정</b>은 고객사 담당자가 검수를 마친 코멘트에만 누르세요. 문구를 바꾸려면 <b>수정하기</b>를 누르고 직접 고친 뒤 다시 확정합니다.
              </p>
            </section>

            {comps.map((comp) => {
              const stat = d.rows[row.id]?.comps.find((c) => c.name === comp)
              const score = stat ? compScore5(stat) : null
              const key = commentKey(row.id, comp)
              return (
                <CommentCard
                  key={key}
                  competency={comp}
                  score={score}
                  entry={project.comments[key]}
                  showSources={showSources}
                  onChange={(e) => setEntry(key, e)}
                  onStart={() => setEntry(key, newManualComment(comp, score))}
                />
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}

interface CardProps {
  competency: string
  score: number | null
  entry: CommentEntry | undefined
  showSources: boolean
  onChange: (entry: CommentEntry) => void
  onStart: () => void
}

function CommentCard({ competency, score, entry, showSources, onChange, onStart }: CardProps) {
  const [editing, setEditing] = useState<CommentParagraph[] | null>(null)

  const header = (
    <div className="c-row c-row--between">
      <h3 className="c-card__title">
        {competency} <span className="u-muted u-small">{showScore5(score)}점</span> <GradeBadge score={score} />
      </h3>
      {entry && (
        <span className={`c-badge ${entry.status === 'confirmed' ? 'c-badge--good' : 'c-badge--mid'}`}>{entry.status === 'confirmed' ? '확정됨' : '초안'}</span>
      )}
    </div>
  )

  if (!entry) {
    return (
      <section className="c-card">
        {header}
        <p className="c-empty">이 역량의 코멘트 초안이 없습니다.</p>
        <div>
          <button className="c-button c-button--ghost" onClick={onStart}>
            직접 작성 시작
          </button>
        </div>
      </section>
    )
  }

  const blocker = confirmBlocker(entry)
  const len = commentLength(entry)
  const warn = lengthWarning(len)
  const confirm = () => onChange({ ...entry, status: 'confirmed', confirmedAt: Date.now() })

  // ── 수정하기: 문장 하나하나를 글상자에서 직접 고친다
  if (editing) {
    const setSentence = (pi: number, si: number, text: string) =>
      setEditing(editing.map((p, i) => (i !== pi ? p : { ...p, sentences: p.sentences.map((s, j) => (j === si ? { ...s, text } : s)) })))
    const addSentence = (pi: number) => setEditing(editing.map((p, i) => (i === pi ? { ...p, sentences: [...p.sentences, { text: '', sources: [] }] } : p)))
    const removeSentence = (pi: number, si: number) => setEditing(editing.map((p, i) => (i === pi ? { ...p, sentences: p.sentences.filter((_, j) => j !== si) } : p)))
    const finish = () => {
      // 빈 문장은 버린다. 수정하면 확정이 풀리고, 다시 확정해야 한다.
      const paragraphs = editing.map((p) => ({ ...p, sentences: p.sentences.filter((s) => s.text.trim()) }))
      onChange({ ...entry, paragraphs, status: 'draft', confirmedAt: undefined })
      setEditing(null)
    }
    return (
      <section className="c-card">
        {header}
        <p className="c-alert c-alert--info">문구를 직접 고치는 중입니다. 고친 뒤 "수정 완료"를 누르면 저장되고, 다시 "확정"을 눌러야 보고서에 확정본으로 들어갑니다.</p>
        {editing.map((p, pi) => (
          <div key={p.kind} className="c-fb">
            <span className="c-fb__label">
              {p.kind} <span className="u-muted u-small">{KIND_HINT[p.kind]}</span>
            </span>
            {p.sentences.map((s, si) => (
              <div key={si} className="c-edit-row">
                <textarea className="c-textarea" rows={2} aria-label={`${p.kind} ${si + 1}번째 문장`} value={s.text} onChange={(e) => setSentence(pi, si, e.target.value)} />
                <div className="c-edit-row__side">
                  {showSources && s.sources.length > 0 && <span className="c-source">{s.sources.join(', ')}</span>}
                  <button className="c-button c-button--small c-button--danger" onClick={() => removeSentence(pi, si)}>
                    삭제
                  </button>
                </div>
              </div>
            ))}
            <div>
              <button className="c-button c-button--small" onClick={() => addSentence(pi)}>
                + 문장 추가
              </button>
            </div>
          </div>
        ))}
        <div className="c-row">
          <button className="c-button c-button--primary" onClick={finish}>
            수정 완료
          </button>
          <button className="c-button" onClick={() => setEditing(null)}>
            취소
          </button>
        </div>
      </section>
    )
  }

  // ── 보기
  return (
    <section className="c-card">
      {header}

      {entry.missing.map((m, i) => (
        <div key={i} className={`c-alert ${m.resolved ? 'c-alert--ok' : 'c-alert--error'}`} role={m.resolved ? 'status' : 'alert'}>
          <b>근거 없음, 검토 필요</b> · {m.note}
          <br />
          <label className="c-check">
            <input
              type="checkbox"
              checked={m.resolved}
              onChange={(e) => onChange({ ...entry, missing: entry.missing.map((x, j) => (j === i ? { ...x, resolved: e.target.checked } : x)), status: 'draft', confirmedAt: undefined })}
            />
            검토 완료
          </label>
        </div>
      ))}

      {entry.paragraphs.map((p) => (
        <div key={p.kind} className="c-comment__para">
          <span className="c-comment__kind">{p.kind}</span>
          {p.sentences.length ? (
            <p>
              {p.sentences.map((s, i) => (
                <span key={i}>
                  {s.text}{' '}
                  {showSources && s.sources.length > 0 && <span className="c-source">{s.sources.join(', ')}</span>}{' '}
                </span>
              ))}
            </p>
          ) : (
            <p className="u-muted u-small">{p.kind === '수준' ? '' : '(문장 없음)'}</p>
          )}
        </div>
      ))}

      <p className={`u-small ${warn ? 'c-comment__warn' : 'u-muted'}`}>
        분량 {len}자 (공백 포함, 목표 {LENGTH_TARGET}) {warn && `· ${warn}`}
      </p>

      {entry.unused.length > 0 && (
        <details className="c-details">
          <summary>
            <span className="u-small">
              <b>반영 안 된 근거 {entry.unused.length}건</b> <span className="u-muted">AI가 코멘트에 쓰지 않은 평가자 근거입니다.</span>
            </span>
          </summary>
          <div className="c-details__body">
            {entry.unused.map((u, i) => (
              <p key={i} className={`c-quote ${u.sign === '+' ? 'c-quote--plus' : 'c-quote--minus'}`}>
                <b>
                  ({u.sign}) {u.source}
                </b>
                {u.text}
                {u.reason && <span className="u-muted u-small"> — {u.reason}</span>}
              </p>
            ))}
          </div>
        </details>
      )}

      <div className="c-row">
        <button className="c-button" onClick={() => setEditing(entry.paragraphs.map((p) => ({ ...p, sentences: p.sentences.map((s) => ({ ...s })) })))}>
          수정하기
        </button>
        {entry.status === 'confirmed' ? (
          <span className="u-muted u-small">{entry.confirmedAt ? `${new Date(entry.confirmedAt).toLocaleString('ko-KR')} 확정` : '확정됨'}</span>
        ) : (
          <button className="c-button c-button--primary" disabled={!!blocker} onClick={confirm}>
            확정
          </button>
        )}
        {entry.status !== 'confirmed' && blocker && <span className="c-comment__warn u-small">{blocker}</span>}
      </div>
    </section>
  )
}
