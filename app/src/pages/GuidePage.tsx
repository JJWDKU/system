import { useState } from 'react'
import PeoplePicker from '../components/ui/PeoplePicker'
import CalcStatus from '../components/ui/CalcStatus'
import FileImport from '../components/ui/FileImport'
import GradeBadge from '../components/ui/GradeBadge'
import NoProject from '../components/ui/NoProject'
import PageHead from '../components/ui/PageHead'
import { competenciesOf, emptyGuide, guideLength } from '../lib/comments'
import { guideDraftsToEntries, parseGuideDrafts } from '../lib/pipelineFiles'
import { GUIDE_BELOW, compScore5, needsGuide, showScore5 } from '../lib/scale5'
import { useScoring } from '../lib/useScoring'
import { useStore } from '../store/context'
import { commentKey, type GuideEntry } from '../types/domain'

// 자기개발 가이드. 고객 확정: 2.5점 미만 역량이 대상, 구성은 "실천 행동 + 현업 적용 과제",
// 보고서 별도 페이지에 역량 1개당 A4 세로 1/3 분량. 추천 교육과정 목록은 없고 AI가 역량명·정의를 읽어 추천한다.
// 초안은 AI 파트가 만든 자기개발 가이드 파일에서 가져오고(제안 형식, docs.md 5.2), 파일이 없으면 직접 작성한다.
// TODO(서버 연결 후): 서버를 추후 OpenRouter로 연결하면 파일 가져오기 대신 서버에서 AI 추천을 받는다.
export default function GuidePage() {
  const { activeProject: project, activeCompany, patchActive } = useStore()
  const calc = useScoring(project)
  const [selected, setSelected] = useState<string | null>(null)
  const [onlyTargets, setOnlyTargets] = useState(true)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)

  if (!project) return <NoProject title="자기개발 가이드" />
  const head = (
    <PageHead
      title="자기개발 가이드"
      context={`${activeCompany?.name ?? ''} · ${project.title}`} description={`${GUIDE_BELOW}점 미만 역량의 실천 행동과 현업 적용 과제입니다.`}
    />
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

  // 대상자별 가이드 대상 역량
  const targetsOf = (rowId: string) =>
    comps.filter((c) => {
      const stat = d.rows[rowId]?.comps.find((x) => x.name === c)
      return stat ? needsGuide(compScore5(stat)) : false
    })
  // 가이드 대상인 사람만 기본으로 보이고(대상 역량이 많은 순), "모든 대상자"를 누르면 전원
  const targets = people.filter((r) => targetsOf(r.id).length > 0).sort((a, b) => targetsOf(b.id).length - targetsOf(a.id).length)
  const listed = onlyTargets && targets.length ? targets : people
  const row = listed.find((r) => r.id === selected) ?? listed[0]

  async function onFiles(files: File[]) {
    const file = files[0]
    const res = parseGuideDrafts(await file.text())
    if (!res.ok) {
      setMsg({ ok: false, text: `${file.name}: ${res.error}` })
      return
    }
    const { entries, unmatched } = guideDraftsToEntries(res.data, project?.rows ?? [])
    patchActive((p) => ({ guides: { ...p.guides, ...entries } }))
    setMsg({
      ok: true,
      text: `${file.name}: 가이드 ${Object.keys(entries).length}개를 가져왔습니다.${unmatched.length ? ` 평가 기록에 없는 대상자(건너뜀): ${unmatched.join(', ')}` : ''}`,
    })
  }

  const setGuide = (key: string, g: GuideEntry) => patchActive((p) => ({ guides: { ...p.guides, [key]: g } }))

  return (
    <div className="l-stack">
      {head}

      <FileImport
        title="자기개발 가이드 가져오기"
        description={
          <>
            AI 파트가 만든 자기개발 가이드 파일(<code>대상자별 → 가이드 → 역량 정의·실천 행동·현업 적용 과제</code>, 형식은 docs.md 5.2)을 가져옵니다. 파일이 없으면 아래에서 직접
            작성할 수 있습니다. 같은 대상자·역량의 가이드는 새 파일로 바뀝니다. 파일은 이 브라우저 안에서만 읽고 서버로 보내지 않습니다.
          </>
        }
        buttonLabel="자기개발 가이드 파일 선택"
        accept=".json,application/json"
        onFiles={onFiles}
      >
        {msg && (
          <p className={`c-alert ${msg.ok ? 'c-alert--ok' : 'c-alert--error'}`} role={msg.ok ? 'status' : 'alert'}>
            {msg.text}
          </p>
        )}
      </FileImport>

      {!row ? (
        <section className="c-card">
          <p className="c-empty">개인 평가 기록이 없습니다. 평가 데이터에서 대상자 점수를 먼저 넣어 주세요.</p>
        </section>
      ) : (
        <div className="l-split">
          <PeoplePicker
            people={listed}
            selectedId={row.id}
            onSelect={setSelected}
            label={`가이드 대상 ${targets.length}명 / 평가 대상자 ${people.length}명`}
            filters={
              <div className="flex flex-wrap gap-1" role="tablist" aria-label="대상자 거르기">
                <button role="tab" aria-selected={onlyTargets} className={`c-button c-button--small${onlyTargets ? ' c-button--primary' : ''}`} onClick={() => setOnlyTargets(true)}>
                  가이드 대상만
                </button>
                <button role="tab" aria-selected={!onlyTargets} className={`c-button c-button--small${!onlyTargets ? ' c-button--primary' : ''}`} onClick={() => setOnlyTargets(false)}>
                  모든 대상자
                </button>
              </div>
            }
            meta={(r) => {
              const n = targetsOf(r.id).length
              return n > 0 ? `가이드 대상 ${n}개 역량` : '대상 없음'
            }}
            metaText={(r) => {
              const n = targetsOf(r.id).length
              return n > 0 ? `가이드 대상 ${n}개 역량` : '대상 없음'
            }}
          />

          <div className="l-stack">
            {targetsOf(row.id).length === 0 ? (
              <section className="c-card">
                <h2 className="c-card__title">{row.name}</h2>
                <p className="c-alert c-alert--ok">{GUIDE_BELOW}점 미만 역량이 없어 자기개발 가이드 대상이 아닙니다.</p>
              </section>
            ) : (
              targetsOf(row.id).map((comp) => {
                const stat = d.rows[row.id].comps.find((x) => x.name === comp)
                const key = commentKey(row.id, comp)
                return <GuideCard key={key} competency={comp} score={stat ? compScore5(stat) : null} guide={project.guides[key]} onChange={(g) => setGuide(key, g)} />
              })
            )}
          </div>
        </div>
      )}
    </div>
  )
}

function GuideCard({ competency, score, guide, onChange }: { competency: string; score: number | null; guide: GuideEntry | undefined; onChange: (g: GuideEntry) => void }) {
  const [editing, setEditing] = useState<GuideEntry | null>(null)

  const header = (
    <div className="c-row c-row--between">
      <h3 className="c-card__title">
        {competency} <span className="u-muted u-small">{showScore5(score)}점</span> <GradeBadge score={score} />
      </h3>
      {guide && <span className="u-muted u-small">{guide.origin === 'manual' ? '직접 작성' : 'AI 초안'} · 약 {guideLength(guide)}자</span>}
    </div>
  )

  if (!guide && !editing) {
    return (
      <section className="c-card">
        {header}
        <p className="c-empty">이 역량의 자기개발 가이드가 아직 없습니다.</p>
        <div>
          <button className="c-button c-button--ghost" onClick={() => setEditing(emptyGuide())}>
            직접 작성
          </button>
        </div>
      </section>
    )
  }

  // ── 수정하기
  if (editing) {
    const list = (field: 'actions' | 'tasks', label: string) => (
      <div className="c-fb">
        <span className="c-fb__label">{label}</span>
        {editing[field].map((text, i) => (
          <div key={i} className="c-edit-row">
            <textarea
              className="c-textarea"
              rows={2}
              aria-label={`${label} ${i + 1}`}
              value={text}
              onChange={(e) => setEditing({ ...editing, [field]: editing[field].map((x, j) => (j === i ? e.target.value : x)) })}
            />
            <div className="c-edit-row__side">
              <button className="c-button c-button--small c-button--danger" onClick={() => setEditing({ ...editing, [field]: editing[field].filter((_, j) => j !== i) })}>
                삭제
              </button>
            </div>
          </div>
        ))}
        <div>
          <button className="c-button c-button--small" onClick={() => setEditing({ ...editing, [field]: [...editing[field], ''] })}>
            + 추가
          </button>
        </div>
      </div>
    )
    return (
      <section className="c-card">
        {header}
        <label className="c-fb">
          <span className="c-fb__label">역량 정의</span>
          <textarea className="c-textarea" rows={2} value={editing.definition} onChange={(e) => setEditing({ ...editing, definition: e.target.value })} />
        </label>
        {list('actions', '실천 행동')}
        {list('tasks', '현업 적용 과제')}
        <div className="c-row">
          <button
            className="c-button c-button--primary"
            onClick={() => {
              onChange({ ...editing, actions: editing.actions.filter((x) => x.trim()), tasks: editing.tasks.filter((x) => x.trim()) })
              setEditing(null)
            }}
          >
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
  const g = guide as GuideEntry
  return (
    <section className="c-card">
      {header}
      {g.definition && <p className="c-card__text">{g.definition}</p>}
      <div className="l-grid l-grid--cards">
        <div className="c-guide__col">
          <h4>실천 행동</h4>
          {g.actions.length ? <ul>{g.actions.map((a, i) => <li key={i}>{a}</li>)}</ul> : <p className="u-muted u-small">(없음)</p>}
        </div>
        <div className="c-guide__col">
          <h4>현업 적용 과제</h4>
          {g.tasks.length ? <ul>{g.tasks.map((a, i) => <li key={i}>{a}</li>)}</ul> : <p className="u-muted u-small">(없음)</p>}
        </div>
      </div>
      <p className="u-muted u-small">보고서에서는 별도 페이지에 역량 1개당 A4 세로 1/3 분량으로 들어갑니다.</p>
      <div>
        <button className="c-button" onClick={() => setEditing({ ...g, actions: [...g.actions], tasks: [...g.tasks] })}>
          수정하기
        </button>
      </div>
    </section>
  )
}
