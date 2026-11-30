import { cn } from '@/lib/utils'
import { STATUS_ORDER } from '../../store/context'

/** 프로젝트 진행: 기준 설정 → 데이터 입력 → 코멘트 검토 → 리포트 완료 (번호 없이 막대와 지금 단계 이름) */
export default function StageProgress({ at }: { at: number }) {
  return (
    <div className="flex items-center gap-3" aria-label={`진행 단계: ${STATUS_ORDER[at]}`}>
      <div className="flex w-40 gap-1" aria-hidden="true">
        {STATUS_ORDER.map((s, i) => (
          <span key={s} className={cn('h-1.5 flex-1 rounded-full bg-muted', i < at && 'bg-[var(--color-level-good)]', i === at && 'bg-primary')} />
        ))}
      </div>
      <span className="text-sm">
        지금 <b className="font-semibold">{STATUS_ORDER[at]}</b>
      </span>
    </div>
  )
}

