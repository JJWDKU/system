import { useRef } from 'react'
import { CalendarDays } from 'lucide-react'
import { cn } from '@/lib/utils'

// 날짜 칸. 브라우저 날짜 칸은 언어 설정에 따라 "12/16/2026"처럼 보여서, 글자는 늘 "2026.12.16"로 보여 주고
// 누르면 브라우저 달력을 연다(showPicker). 값은 그대로 YYYY-MM-DD.
export default function DateField({
  id,
  value,
  onChange,
  min,
  label,
  className,
  placeholder = '날짜 고르기',
  compact = false,
}: {
  id: string
  value: string
  onChange: (v: string) => void
  min?: string
  /** 화면 읽기 프로그램용 이름 */
  label: string
  className?: string
  placeholder?: string
  /** 표 안에서 쓰는 작은 크기 */
  compact?: boolean
}) {
  const ref = useRef<HTMLInputElement>(null)
  const open = () => {
    const el = ref.current
    if (!el) return
    try {
      el.showPicker()
    } catch {
      el.focus()
    }
  }
  return (
    <span className={cn('relative inline-flex', className)}>
      <button
        type="button"
        id={id}
        aria-label={`${label}: ${value ? value.replaceAll('-', '.') : '없음'}`}
        onClick={open}
        className={cn(
          'inline-flex w-full items-center justify-between gap-2 rounded-md border bg-background px-3 text-left tabular-nums shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50',
          compact ? 'h-8 text-sm' : 'h-11 text-base',
        )}
      >
        <span className={cn(!value && 'text-muted-foreground')}>{value ? value.replaceAll('-', '.') : placeholder}</span>
        <CalendarDays className="size-4 text-muted-foreground" aria-hidden="true" />
      </button>
      <input
        ref={ref}
        type="date"
        tabIndex={-1}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-0"
        value={value}
        min={min}
        onChange={(e) => onChange(e.target.value)}
      />
    </span>
  )
}
