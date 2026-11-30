import { gradeOf } from '../../lib/scale5'

/** 5점 점수의 수준 배지. 8구간을 같은 색 계열의 명암으로 구분한다. (lib/scale5.ts) */
export default function GradeBadge({ score }: { score: number | null | undefined }) {
  const g = gradeOf(score)
  if (!g) return <span className="c-badge c-badge--none">점수 없음</span>
  return <span className={`c-badge c-grade c-grade--${g.id}`}>{g.label}</span>
}

/** "N개 미입력" 배지. 미입력이 없으면 아무것도 그리지 않는다. */
export function MissingBadge({ missing, title }: { missing: number; title?: string }) {
  if (missing <= 0) return null
  return (
    <span className="c-badge c-badge--mid" title={title}>
      {missing}개 미입력
    </span>
  )
}
