import { useState } from 'react'
import PeoplePicker from '../components/ui/PeoplePicker'
import { Link } from 'react-router'
import SlideView from '../components/report/SlideView'
import CalcStatus from '../components/ui/CalcStatus'
import NoProject from '../components/ui/NoProject'
import PageHead from '../components/ui/PageHead'
import { download } from '../lib/download'
import { buildReportModel, planSlides } from '../lib/reportModel'
import { useScoring } from '../lib/useScoring'
import { useStore } from '../store/context'

// 보고서. 고객 PPT 템플릿 구조(종합 → 역량별 코멘트 → 자기개발 가이드 별도 쪽)로 쪽을 만들어 미리 보고, .pptx로 내려받는다.
// 종합 쪽에는 부문(역량)별 육각 그래프, 본인·전체 평균 막대그래프와 "강점 근거"(가장 높은 부문과 그 이유) 칸이 있다. 순위는 넣지 않는다.
// TODO(확인 필요): 고객 PPT 템플릿 파일은 팀 드라이브에 있어 저장소에 없다. 지금은 템플릿 구조를 따른 임시 양식이다.
export default function ReportsPage() {
  const { activeProject: project, activeCompany } = useStore()
  const calc = useScoring(project)
  const [selected, setSelected] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [all, setAll] = useState<{ done: number; total: number } | null>(null)

  if (!project) return <NoProject title="보고서" />
  const head = <PageHead title="보고서" context={`${activeCompany?.name ?? ''} · ${project.title}`} description={`고객 보고서(PPT)의 쪽 구성을 미리 보고 내려받습니다.`} />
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
  const row = people.find((r) => r.id === selected) ?? people[0]
  if (!row) {
    return (
      <div className="l-stack">
        {head}
        <section className="c-card">
          <p className="c-empty">
            개인 평가 기록이 없습니다. <Link to="/upload">평가 데이터</Link>에서 대상자 점수를 먼저 넣어 주세요.
          </p>
        </section>
      </div>
    )
  }

  const stats = d.rows[row.id]
  const overallRow = project.rows.find((r) => r.type === 'overall_avg')
  const overallStats = overallRow ? d.rows[overallRow.id] : null
  const model = stats
    ? buildReportModel({
        companyName: activeCompany?.name ?? '',
        projectTitle: project.title,
        rubric: project.rubric,
        row,
        stats,
        overallStats,
        comments: project.comments,
        guides: project.guides,
      })
    : null
  const plan = model ? planSlides(model) : []

  async function save() {
    if (!model) return
    setBusy(true)
    setError('')
    try {
      // PPT 만드는 코드는 무거워서 내려받을 때 불러온다.
      const { buildReportPptx } = await import('../lib/pptx')
      download(`${row.name}_역량진단보고서.pptx`, await buildReportPptx(model))
    } catch (e) {
      setError(`보고서를 만들지 못했습니다. ${(e as Error).message}`)
    }
    setBusy(false)
  }

  // 전원 보고서를 한 번에: 사람마다 PPT를 만들어 ZIP 하나로 묶는다. (확정 전 초안은 "미확정 초안" 표시가 붙는다)
  async function saveAll() {
    if (!project || !d) return
    setError('')
    const targets = people.filter((r) => d.rows[r.id])
    setAll({ done: 0, total: targets.length })
    try {
      const [{ buildReportPptxBytes }, { default: JSZip }] = await Promise.all([import('../lib/pptx'), import('jszip')])
      const zip = new JSZip()
      const used = new Set<string>()
      for (const [i, r] of targets.entries()) {
        const m = buildReportModel({
          companyName: activeCompany?.name ?? '',
          projectTitle: project.title,
          rubric: project.rubric,
          row: r,
          stats: d.rows[r.id],
          overallStats,
          comments: project.comments,
          guides: project.guides,
        })
        // 이름이 같은 사람이 있으면 파일 이름 뒤에 번호를 붙인다
        let file = `${r.name}_역량진단보고서.pptx`
        for (let n = 2; used.has(file); n++) file = `${r.name}(${n})_역량진단보고서.pptx`
        used.add(file)
        zip.file(file, await buildReportPptxBytes(m))
        setAll({ done: i + 1, total: targets.length })
        // 한 사람씩 만든 뒤 화면에 숨 쉴 틈을 준다 (진행 표시가 멈춘 것처럼 보이지 않게)
        await new Promise((r) => setTimeout(r, 0))
      }
      download(`${activeCompany?.name ?? ''}_${project.title}_보고서_${targets.length}명.zip`, await zip.generateAsync({ type: 'blob' }))
    } catch (e) {
      setError(`전체 보고서를 만들지 못했습니다. ${(e as Error).message}`)
    }
    setAll(null)
  }
  const unconfirmedPeople = people.filter((r) => {
    const keys = Object.keys(project.comments).filter((k) => k.startsWith(`${r.id}|`))
    return keys.length === 0 || keys.some((k) => project.comments[k].status !== 'confirmed')
  }).length

  return (
    <div className="l-stack">
      {head}
      <section className="c-card">
        <div className="c-row c-row--between">
          <div>
            <h2 className="c-card__title">전체 보고서</h2>
            <p className="c-card__text u-small">
              평가 대상자 {people.length}명의 PPT를 ZIP 파일 하나로 받습니다.
              {unconfirmedPeople > 0 && ` 코멘트를 다 확정하지 않은 ${unconfirmedPeople}명은 "미확정 초안" 표시가 붙습니다.`}
            </p>
          </div>
          <button className="c-button c-button--primary" disabled={!!all || busy} onClick={saveAll}>
            {all ? `만드는 중… ${all.done}/${all.total}명` : `전원 PPT 받기 (.zip, ${people.length}명)`}
          </button>
        </div>
      </section>
      <div className="l-split">
        <PeoplePicker people={people} selectedId={row.id} onSelect={setSelected} label={`평가 대상자 ${people.length}명`} />

        <div className="l-stack">
          {model && (
            <section className="c-card">
              <div className="c-row c-row--between">
                <h2 className="c-card__title">{row.name} 보고서</h2>
                <button className="c-button c-button--primary" disabled={busy} onClick={save}>
                  {busy ? '만드는 중…' : 'PPT 받기 (.pptx)'}
                </button>
              </div>
              <p className="c-card__text u-small">
                {plan.length}쪽: 종합 1쪽(육각 그래프, 본인·전체 평균 막대그래프, 강점 근거) · 역량별 코멘트 {plan.filter((p) => p.kind === 'comments').length}쪽 · 자기개발 가이드{' '}
                {plan.filter((p) => p.kind === 'guide').length}쪽. 육각 그래프와 막대그래프는 PowerPoint에서 고칠 수 있는 차트로 들어갑니다.
              </p>
              {model.unconfirmed.length > 0 ? (
                <p className="c-alert c-alert--warn">
                  확정하지 않은 코멘트가 {model.unconfirmed.length}개 있습니다 ({model.unconfirmed.join(', ')}). <Link to="/comments">코멘트 검토</Link>에서 고객사 담당자가 확정하세요. 확정 전
                  초안은 "미확정 초안" 표시를 붙여 내보냅니다.
                </p>
              ) : (
                <p className="c-alert c-alert--ok">모든 역량 코멘트가 확정되었습니다.</p>
              )}
              {model.guides.some((g) => !g.guide) && (
                <p className="c-alert c-alert--warn">
                  자기개발 가이드가 없는 역량이 있습니다 ({model.guides.filter((g) => !g.guide).map((g) => g.competency).join(', ')}). <Link to="/guide">자기개발 가이드</Link>에서 작성하세요.
                </p>
              )}
              <p className="c-alert c-alert--info">
                고객 PPT 템플릿 파일이 아직 저장소에 없어, 지금은 템플릿 구조를 따른 임시 양식입니다. 실제 템플릿 적용은 템플릿 파일을 받은 뒤에 합니다.
              </p>
              {error && (
                <p className="c-alert c-alert--error" role="alert">
                  {error}
                </p>
              )}
            </section>
          )}

          {!model ? (
            <CalcStatus calc={{ ...calc, data: null }} />
          ) : (
            <div className="c-slide-wrap l-stack">
              {plan.map((p, i) => (
                <SlideView key={i} plan={p} model={model} index={i} total={plan.length} />
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
