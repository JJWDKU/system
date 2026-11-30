import type { ReactNode } from 'react'
import { paragraphText } from '../../lib/comments'
import type { ReportCompetency, ReportGuide, ReportModel, SlidePlan } from '../../lib/reportModel'
import { showScore5 } from '../../lib/scale5'
import CompareBars from '../charts/CompareBars'
import RadarChart from '../charts/RadarChart'
import GradeBadge from '../ui/GradeBadge'

// 보고서 쪽(슬라이드) 미리보기. PPT 파일(lib/pptx.ts)과 같은 내용·같은 쪽 구성을 쓴다.
function Slide({ title, subtitle, page, children, variant }: { title: string; subtitle: string; page: string; children: ReactNode; variant?: 'comments' }) {
  return (
    <section className={`c-slide${variant ? ` c-slide--${variant}` : ''}`} aria-label={title}>
      <header className="c-slide__head">
        <h3 className="c-slide__title">{title}</h3>
        <span className="c-slide__sub">{subtitle}</span>
      </header>
      <div className="c-slide__body">{children}</div>
      <footer className="c-slide__foot">{page}</footer>
    </section>
  )
}

function CommentBlock({ c }: { c: ReportCompetency }) {
  const confirmed = c.comment?.status === 'confirmed'
  return (
    <div className="c-slide__comment">
      <div className="c-slide__comment-head">
        <b>{c.name}</b>
        <span>{showScore5(c.score)}점</span>
        <GradeBadge score={c.score} />
        {c.comment && !confirmed && <span className="c-badge c-badge--mid">미확정 초안</span>}
      </div>
      {c.comment ? (
        c.comment.paragraphs.map((p) => {
          const t = paragraphText(p)
          return t ? (
            <p key={p.kind} className="c-slide__para">
              {t}
            </p>
          ) : null
        })
      ) : (
        <p className="c-slide__para c-slide__para--none">코멘트가 아직 없습니다.</p>
      )}
    </div>
  )
}

function GuideBlock({ g }: { g: ReportGuide }) {
  return (
    <div className="c-slide__guide">
      <div className="c-slide__comment-head">
        <b>{g.competency}</b>
        <span>{showScore5(g.score)}점</span>
        <GradeBadge score={g.score} />
      </div>
      {g.guide ? (
        <>
          {g.guide.definition && <p className="c-slide__para c-slide__para--def">{g.guide.definition}</p>}
          <div className="c-slide__cols">
            <div>
              <h4>실천 행동</h4>
              <ul>
                {g.guide.actions.map((a, i) => (
                  <li key={i}>{a}</li>
                ))}
              </ul>
            </div>
            <div>
              <h4>현업 적용 과제</h4>
              <ul>
                {g.guide.tasks.map((a, i) => (
                  <li key={i}>{a}</li>
                ))}
              </ul>
            </div>
          </div>
        </>
      ) : (
        <p className="c-slide__para c-slide__para--none">자기개발 가이드가 아직 없습니다.</p>
      )}
    </div>
  )
}

export default function SlideView({ plan, model, index, total }: { plan: SlidePlan; model: ReportModel; index: number; total: number }) {
  const page = `${index + 1} / ${total}`
  const subtitle = `${model.companyName} · ${model.projectTitle}`

  if (plan.kind === 'summary') {
    const s = model.strength
    return (
      <Slide title={`${model.personName} 역량 진단 결과`} subtitle={subtitle} page={page}>
        <div className="c-slide__summary">
          <div className="c-slide__radar">
            <RadarChart labels={model.radar.labels} values={model.radar.values} />
          </div>
          <CompareBars competencies={model.competencies} hasAverage={model.hasAverage} />
        </div>
        <div className="c-slide__strength">
          <h4>강점 근거</h4>
          {s ? (
            <div className="c-slide__strength-cols">
              <div>
                <p className="c-slide__para">
                  <b>{s.names.join(', ')}</b> 역량이 {showScore5(s.score)}점({s.grade.label})으로 가장 높았습니다.
                </p>
                <ul>
                  {s.topItems.map((t) => (
                    <li key={t.name}>
                      {t.name} {t.score}/{t.max}점
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                {s.sentences.map((x, i) => (
                  <p key={i} className="c-slide__para">
                    {x.text}
                  </p>
                ))}
              </div>
            </div>
          ) : (
            <p className="c-slide__para c-slide__para--none">점수가 있는 역량이 없습니다.</p>
          )}
        </div>
      </Slide>
    )
  }

  if (plan.kind === 'comments') {
    return (
      <Slide title="역량별 코멘트" subtitle={`${model.personName} · ${subtitle}`} page={page} variant="comments">
        {plan.items.map((c) => (
          <CommentBlock key={c.name} c={c} />
        ))}
      </Slide>
    )
  }

  return (
    <Slide title="자기개발 가이드" subtitle={`${model.personName} · ${subtitle}`} page={page}>
      {plan.items.map((g) => (
        <GuideBlock key={g.competency} g={g} />
      ))}
    </Slide>
  )
}
