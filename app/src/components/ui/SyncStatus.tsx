import { useEffect, useState } from 'react'
import { Cloud, CloudOff, HardDrive, Loader2, Users } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useStore } from '../../store/context'

// 저장 상태 한 줄: 어디에 저장되는지(서버 · 공동 작업 / 이 브라우저), 저장됐는지.
// 공동 작업에서 다른 운영자의 변경을 불러오면 몇 초 동안 "○○ 님 변경을 불러왔어요"를 보여 준다.
// compact: 아이콘만 (글자는 마우스를 올리면·화면 읽기 프로그램용). 헤더가 좁을 때 쓴다.
export default function SyncStatus({ className, compact = false }: { className?: string; compact?: boolean }) {
  const { sync } = useStore()
  // 불러온 뒤 4초가 지나면 그 알림(sync.at)을 닫은 것으로 기억한다
  const [closedAt, setClosedAt] = useState<number | null>(null)
  const notice = sync.pulledFrom && sync.at !== closedAt ? `${sync.pulledFrom} 님이 고친 내용을 불러왔어요` : null
  useEffect(() => {
    if (!sync.pulledFrom) return
    const t = window.setTimeout(() => setClosedAt(sync.at), 4000)
    return () => window.clearTimeout(t)
  }, [sync.pulledFrom, sync.at])

  const where = sync.mode === 'browser' ? '이 브라우저에만 저장' : sync.shared ? '공동 작업' : '서버에 저장'
  const Icon = sync.mode === 'browser' ? HardDrive : sync.status === 'error' ? CloudOff : sync.shared ? Users : Cloud
  const state =
    sync.status === 'loading' ? '불러오는 중' : sync.status === 'saving' ? '저장 중' : sync.status === 'error' ? '저장 못 함' : sync.mode === 'browser' ? '' : '저장됨'

  return (
    <span
      className={cn('relative inline-flex items-center gap-1.5 text-sm whitespace-nowrap', className)}
      role="status"
      aria-live="polite"
      title={compact ? `${where}${state ? ` · ${state}` : ''}${sync.message ? ` (${sync.message})` : ''}` : undefined}
    >
      {sync.status === 'saving' || sync.status === 'loading' ? (
        <Loader2 className="size-4 animate-spin text-muted-foreground motion-reduce:animate-none" aria-hidden="true" />
      ) : (
        <Icon className={cn('size-4', sync.status === 'error' ? 'text-destructive' : 'text-muted-foreground')} aria-hidden="true" />
      )}
      <span
        className={cn('text-muted-foreground', sync.status === 'error' && 'text-destructive', compact && 'sr-only')}
        title={sync.message || undefined}
      >
        {where}
        {state && ` · ${state}`}
      </span>
      {notice && (
        <span className="absolute top-full right-0 z-50 mt-2 rounded-[10px] border bg-background px-3 py-2 text-sm font-medium shadow-md">{notice}</span>
      )}
    </span>
  )
}
