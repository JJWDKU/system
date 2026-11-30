import { useEffect, useState, type CSSProperties } from 'react'

// 앱을 열면 먼저 "FN이노에듀 평가 시스템" 문구를 보여 주고 본 화면으로 넘어간다.
// 약 2.4초(아래 막대가 차는 시간 + 걷히는 시간). 누르거나 아무 키를 누르면 바로 넘어간다. 움직임 줄이기 설정이면 짧게 보여 주고 넘어간다.
const HOLD_MS = 1900
const LEAVE_MS = 500
const YEAR = new Date().getFullYear()

export default function Intro() {
  const [phase, setPhase] = useState<'show' | 'leave' | 'done'>('show')

  useEffect(() => {
    if (phase === 'done') return
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    const t = window.setTimeout(
      () => setPhase(phase === 'show' ? 'leave' : 'done'),
      phase === 'show' ? (reduced ? 700 : HOLD_MS) : LEAVE_MS,
    )
    const skip = () => setPhase((p) => (p === 'show' ? 'leave' : p))
    window.addEventListener('keydown', skip)
    return () => {
      window.clearTimeout(t)
      window.removeEventListener('keydown', skip)
    }
  }, [phase])

  if (phase === 'done') return null

  return (
    <div
      className={`c-intro${phase === 'leave' ? ' is-leaving' : ''}`}
      style={{ '--intro-hold': `${HOLD_MS}ms` } as CSSProperties}
      onClick={() => setPhase((p) => (p === 'show' ? 'leave' : p))}
    >
      <div className="c-intro__top">
        <p className="c-intro__brand">FN이노에듀</p>
        <button type="button" className="c-intro__skip" onClick={() => setPhase('leave')}>
          건너뛰기
        </button>
      </div>
      <div className="c-intro__inner">
        <h1 className="c-intro__title">평가 시스템</h1>
        <p className="c-intro__sub">평가 기준 설정, 점수 검증, 코멘트 검토, 고객 보고서 작성을 순서대로 진행하는 역량평가 시스템입니다.</p>
      </div>
      <div className="c-intro__bottom">
        <span className="c-intro__bar" aria-hidden="true" />
        <div className="c-intro__meta">
          <span>FN이노에듀 · 역량평가</span>
          <span>{YEAR}</span>
        </div>
      </div>
    </div>
  )
}
