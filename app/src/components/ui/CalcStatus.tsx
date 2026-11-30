import type { ScoringState } from '../../lib/useScoring'

// 서버 계산 결과를 아직 못 받았을 때(계산 중·오류) 보여 주는 안내
export default function CalcStatus({ calc }: { calc: ScoringState }) {
  if (calc.error) {
    return (
      <section className="c-card">
        <p className="c-alert c-alert--error" role="alert">
          점수를 계산하지 못했습니다. {calc.error}
        </p>
        <p className="c-card__text">점수 계산은 백엔드 서버가 합니다. 서버가 켜져 있는지 확인해 주세요. (README의 "백엔드 함께 실행")</p>
      </section>
    )
  }
  return (
    <section className="c-card">
      <p className="c-empty" role="status">
        점수를 계산하는 중…
      </p>
    </section>
  )
}
