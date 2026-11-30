import { useEffect, useRef, useState, type ReactNode } from 'react'
import { cn } from '@/lib/utils'

// 대상자 고르기 (코멘트 검토 · 자기개발 가이드 · 보고서가 같이 쓴다).
// - 큰 화면(1024px 이상): 왼쪽 목록이 화면 높이에 맞춘 상자 안에서만 스크롤되고, 페이지를 내려도 따라온다(sticky).
//   위에 이름 찾기 칸, 지금 고른 사람은 목록 안에서 보이게 맞춘다.
// - 작은 화면: 목록 대신 드롭다운 하나.
// - 다른 사람을 고르면 오른쪽 내용의 맨 위로 올라간다(아래로 내려 읽던 중이어도 새 사람의 첫 역량부터).
export interface PickerPerson {
  id: string
  name: string
}

export default function PeoplePicker<T extends PickerPerson>({
  people,
  selectedId,
  onSelect,
  label,
  filters,
  meta,
  metaText,
}: {
  people: T[]
  selectedId: string
  onSelect: (id: string) => void
  /** 목록 위 한 줄 (예: "평가 대상자 60명") */
  label: ReactNode
  /** 거르기 단추 등 */
  filters?: ReactNode
  /** 목록 칸 이름 아래 한 줄 */
  meta?: (p: T) => ReactNode
  /** 드롭다운에서 이름 뒤에 붙일 글자 */
  metaText?: (p: T) => string
}) {
  const [query, setQuery] = useState('')
  const listRef = useRef<HTMLDivElement>(null)
  const asideRef = useRef<HTMLElement>(null)
  const q = query.trim()
  const shown = q ? people.filter((p) => p.name.includes(q)) : people

  // 지금 고른 사람이 목록 상자 안에서 보이게 (페이지 전체는 움직이지 않고 상자만)
  useEffect(() => {
    const box = listRef.current
    const el = box?.querySelector<HTMLElement>(`[data-person="${CSS.escape(selectedId)}"]`)
    if (!box || !el) return
    const top = el.offsetTop - box.offsetTop
    if (top < box.scrollTop) box.scrollTop = top - 8
    else if (top + el.offsetHeight > box.scrollTop + box.clientHeight) box.scrollTop = top + el.offsetHeight - box.clientHeight + 8
  }, [selectedId, shown.length])

  const pick = (id: string) => {
    onSelect(id)
    // 오른쪽 내용을 아래로 내려 읽고 있었다면 맨 위로
    const split = asideRef.current?.parentElement
    if (split) {
      const top = split.getBoundingClientRect().top
      if (top < 0) window.scrollTo({ top: window.scrollY + top - 140, behavior: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
    }
  }

  return (
    <>
      {/* 작은 화면: 드롭다운 */}
      <div className="c-card grid gap-2 lg:hidden">
        <label className="u-muted u-small" htmlFor="people-select">
          {label}
        </label>
        <select id="people-select" className="c-select" value={selectedId} onChange={(e) => pick(e.target.value)}>
          {people.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
              {metaText ? ` · ${metaText(p)}` : ''}
            </option>
          ))}
        </select>
        {filters}
      </div>

      {/* 큰 화면: 화면 높이 상자 안에서만 스크롤되는 목록 */}
      <aside
        ref={asideRef}
        className="c-card c-people hidden lg:sticky lg:top-32 lg:flex lg:max-h-[calc(100vh-9rem)] lg:flex-col"
        aria-label="평가 대상자"
      >
        <span className="u-muted u-small">{label}</span>
        {filters}
        <input
          type="search"
          className="c-input"
          aria-label="대상자 이름 찾기"
          placeholder="이름 찾기"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <div ref={listRef} className="-mx-1 grid min-h-0 flex-1 content-start gap-1 overflow-y-auto px-1">
          {shown.map((p) => (
            <button
              key={p.id}
              data-person={p.id}
              aria-current={p.id === selectedId ? 'true' : undefined}
              className={cn('c-people__item', p.id === selectedId && 'is-active')}
              onClick={() => pick(p.id)}
            >
              <b>{p.name}</b>
              {meta && <span className="c-people__meta">{meta(p)}</span>}
            </button>
          ))}
          {!shown.length && <p className="u-muted u-small px-2 py-3">"{q}"인 대상자가 없어요.</p>}
        </div>
        {shown.length > 0 && q && <span className="u-muted u-small">{shown.length}명 찾음</span>}
      </aside>
    </>
  )
}
