import { useCallback, useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { cn } from '@/lib/utils'
import { matchCompanies } from '../../lib/peopleSearch'
import { useStore } from '../../store/context'
import { MENU } from './menu'

// 오른쪽 아래 버튼 두 개 (팀 피드백): 위 "빠른 찾기"(화면·고객사), 아래 "메뉴"(이용 가이드, 페이지 맨 위로).
// 한 번에 하나만 열린다. 메가메뉴처럼 마우스를 올리면 열리고(0.08초) 벗어나면 0.2초 뒤 닫힌다. 누르기·키보드로도 연다.
// 화면을 옮기거나 Esc, 바깥을 누르면 닫힌다. 검색칸에 입력 중이면 마우스가 벗어나도 닫지 않는다.
// 대상자 이름은 여기서 찾지 않는다. 고객사를 고르면 헤더의 "대상자 찾기" 판이 그 고객사로 열린다.
type Panel = 'find' | 'menu' | null

const SCREENS = MENU.flatMap((g) => g.items.map((i) => ({ to: i.to, label: i.label, group: g.label })))

export default function FloatingMenu({ onOpenGuide, onFindPeople }: { onOpenGuide: () => void; onFindPeople: (companyId: string) => void }) {
  const { companies } = useStore()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  // 연 화면(주소)과 함께 기억해서, 다른 화면으로 가면 저절로 닫힌다.
  const [opened, setOpened] = useState<{ path: string; panel: Panel }>({ path: pathname, panel: null })
  const panel = opened.path === pathname ? opened.panel : null
  const setPanel = useCallback((p: Panel) => setOpened({ path: pathname, panel: p }), [pathname])
  const [q, setQ] = useState('')
  const rootRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const hoverTimer = useRef<number | undefined>(undefined)
  // 눌러서 연 경우에만 검색칸에 커서를 둔다. (마우스를 올려 열 때 커서를 가져가면 벗어나도 닫히지 않는다)
  const byClick = useRef(false)
  const hoverOpen = (p: Exclude<Panel, null>) => {
    window.clearTimeout(hoverTimer.current)
    hoverTimer.current = window.setTimeout(() => {
      if (panel !== p) {
        byClick.current = false
        setQ('')
        setPanel(p)
      }
    }, 80)
  }
  const hoverClose = () => {
    window.clearTimeout(hoverTimer.current)
    hoverTimer.current = window.setTimeout(() => {
      const typing = document.activeElement instanceof HTMLInputElement && rootRef.current?.contains(document.activeElement)
      if (!typing) setPanel(null)
    }, 200)
  }
  useEffect(() => () => window.clearTimeout(hoverTimer.current), [])

  useEffect(() => {
    if (!panel) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setPanel(null)
    const onDown = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setPanel(null)
    }
    document.addEventListener('keydown', onKey)
    document.addEventListener('pointerdown', onDown)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('pointerdown', onDown)
    }
  }, [panel, setPanel])

  useEffect(() => {
    if (panel === 'find' && byClick.current) inputRef.current?.focus()
  }, [panel])

  const toggle = (p: Exclude<Panel, null>) => {
    window.clearTimeout(hoverTimer.current)
    // 마우스를 올려 열린 판의 단추를 누르면 닫지 않고 그대로 둔다 (찾기는 검색칸으로 커서)
    const openedByHover = panel === p && !byClick.current
    byClick.current = true
    if (openedByHover) {
      if (p === 'find') inputRef.current?.focus()
      return
    }
    setQ('')
    setPanel(panel === p ? null : p)
  }

  const needle = q.replace(/\s+/g, '').toLowerCase()
  const screens = SCREENS.filter((s) => !needle || `${s.label}${s.group}`.replace(/\s+/g, '').toLowerCase().includes(needle))
  const hitCompanies = needle ? matchCompanies(companies, q) : []

  const goTo = (to: string) => {
    setPanel(null)
    navigate(to)
  }

  const toTop = () => {
    setPanel(null)
    const calm = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    try {
      window.scrollTo({ top: 0, behavior: calm ? 'auto' : 'smooth' })
    } catch {
      // 스크롤을 지원하지 않는 환경에서는 건너뛴다.
    }
  }

  return (
    <div
      className="fixed right-5 bottom-5 z-30 flex flex-col items-end gap-2"
      ref={rootRef}
      onPointerEnter={(e) => {
        if (e.pointerType === 'mouse') window.clearTimeout(hoverTimer.current)
      }}
      onPointerLeave={(e) => {
        if (e.pointerType === 'mouse') hoverClose()
      }}
    >
      {panel === 'find' && (
        <div className="w-72 rounded-xl border bg-popover p-3 text-popover-foreground shadow-lg animate-in fade-in zoom-in-95 motion-reduce:animate-none" id="fab-find" role="dialog" aria-label="빠른 찾기">
          <input
            ref={inputRef}
            className="flex h-9 w-full rounded-md border bg-background px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/30"
            type="search"
            placeholder="화면이나 고객사 이름"
            aria-label="화면이나 고객사 이름으로 찾기"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
          <div className="mt-2 max-h-72 overflow-y-auto">
            {hitCompanies.length > 0 && (
              <>
                <p className="px-2 pt-2 pb-1 text-xs font-semibold text-muted-foreground">고객사</p>
                <ul className="grid gap-0.5">
                  {hitCompanies.map((c) => (
                    <li key={c.id}>
                      <button
                        type="button"
                        className="flex w-full items-center justify-between gap-3 rounded-md px-2 py-2 text-left text-sm hover:bg-accent [&>b]:font-medium [&>span]:text-xs [&>span]:text-muted-foreground"
                        onClick={() => {
                          setPanel(null)
                          onFindPeople(c.id)
                        }}
                      >
                        <b>{c.name}</b>
                        <span>대상자 찾기</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </>
            )}
            <p className="px-2 pt-2 pb-1 text-xs font-semibold text-muted-foreground">화면</p>
            {screens.length ? (
              <ul className="grid gap-0.5">
                {screens.map((s) => (
                  <li key={s.to}>
                    <button type="button" className="flex w-full items-center justify-between gap-3 rounded-md px-2 py-2 text-left text-sm hover:bg-accent [&>b]:font-medium [&>span]:text-xs [&>span]:text-muted-foreground" onClick={() => goTo(s.to)}>
                      <b>{s.label}</b>
                      <span>{s.group}</span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="px-2 py-2 text-sm text-muted-foreground">찾는 화면이 없습니다.</p>
            )}
          </div>
        </div>
      )}

      {panel === 'menu' && (
        <div className="w-72 rounded-xl border bg-popover p-3 text-popover-foreground shadow-lg animate-in fade-in zoom-in-95 motion-reduce:animate-none" id="fab-menu" role="dialog" aria-label="버튼 메뉴">
          <ul className="grid gap-0.5">
            <li>
              <button
                type="button"
                className="flex w-full items-center justify-between gap-3 rounded-md px-2 py-2 text-left text-sm hover:bg-accent [&>b]:font-medium [&>span]:text-xs [&>span]:text-muted-foreground"
                onClick={() => {
                  setPanel(null)
                  onOpenGuide()
                }}
              >
                <b>이용 가이드</b>
                <span>쓰는 순서와 화면 설명</span>
              </button>
            </li>
            <li>
              <button type="button" className="flex w-full items-center justify-between gap-3 rounded-md px-2 py-2 text-left text-sm hover:bg-accent [&>b]:font-medium [&>span]:text-xs [&>span]:text-muted-foreground" onClick={toTop}>
                <b>페이지 맨 위로</b>
              </button>
            </li>
          </ul>
        </div>
      )}

      <button
        type="button"
        className={cn('flex size-12 items-center justify-center rounded-full border bg-background shadow-md transition-colors hover:bg-accent [&_svg]:size-5', panel === 'find' && 'border-primary text-primary')}
        aria-expanded={panel === 'find'}
        aria-controls="fab-find"
        aria-label="빠른 찾기"
        onPointerEnter={(e) => e.pointerType === 'mouse' && hoverOpen('find')}
        onClick={() => toggle('find')}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="10.5" cy="10.5" r="6" fill="none" stroke="currentColor" strokeWidth="2.2" />
          <path d="M15 15l5 5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
        </svg>
        <span className="sr-only">찾기</span>
      </button>
      <button
        type="button"
        className={cn('flex size-12 items-center justify-center rounded-full border border-primary bg-primary text-primary-foreground shadow-md transition-colors hover:bg-primary/90 [&_svg]:size-5', panel === 'menu' && 'ring-[3px] ring-ring/30')}
        aria-expanded={panel === 'menu'}
        aria-controls="fab-menu"
        aria-label="메뉴"
        onPointerEnter={(e) => e.pointerType === 'mouse' && hoverOpen('menu')}
        onClick={() => toggle('menu')}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M5 7h14M5 12h14M5 17h14" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
        </svg>
        <span className="sr-only">메뉴</span>
      </button>
    </div>
  )
}
