import SyncStatus from '../ui/SyncStatus'
import { useEffect, useRef, useState } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router'
import { ChevronLeft, ChevronRight, Menu } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { useAuth } from '../../store/authContext'
import { useStore } from '../../store/context'
import { markNoticeSeen, noticeVisible } from '../../lib/notice'
import GuideDialog from '../ui/GuideDialog'
import FloatingMenu from './FloatingMenu'
import PeopleSearch from './PeopleSearch'
import NoticePopup from '../ui/NoticePopup'
import { isCurrent, LAST_PAGE, MENU, STEPS } from './menu'

// 상단 메뉴(GNB). 마우스를 올리면 그 묶음의 하위 메뉴가 아래 판에 펼쳐진다. 스타일은 Tailwind + shadcn/ui.
// 화면 목록은 menu.ts. 단계 화면 아래에는 이전/다음 단계 단추를 둔다.

// 메가메뉴 판의 한 줄 설명. 정지원 브랜치 이용 안내(GuideDialog)의 짧은 "~해요" 문장을 따른다.
const MEGA_DESC: Record<string, string> = {
  '/': '오늘 처리할 일과 프로젝트 진행 상황을 봐요.',
  '/companies': '파일을 넣으면 고객사와 프로젝트가 자동으로 만들어져요.',
  '/criteria': '평가표(PDF·Word)를 올리면 항목과 배점이 채워져요.',
  '/rubric-link': '엑셀 항목과 평가표 기준이 맞게 이어졌는지 봐요.',
  '/upload': '채점 엑셀을 올리고 빈 칸이 없는지 봐요.',
  '/validation': '이름 중복, 빈 칸, 배점 초과를 찾아 줘요.',
  '/score-check': '점수와 근거가 크게 다른 곳을 보여 줘요.',
  '/results': '대상자별 점수를 5점 척도로 비교해요.',
  '/ranking': '평가자 참고용이에요. 보고서에는 들어가지 않아요.',
  '/comments': 'AI 초안을 읽고, 고객사 확인을 받으면 확정해요.',
  '/guide': '2.5점 미만 역량의 실천 방법을 정리해요.',
  '/reports': '대상자마다 PPT 보고서를 내려받아요.',
}

export default function AppLayout() {
  const { companies, projects, activeProjectId, selectProject } = useStore()
  const { operator, logout } = useAuth()
  const { pathname } = useLocation()
  // 이용 가이드는 헤더의 "이용 가이드"나 들어올 때 뜨는 안내 팝업을 눌러 연다.
  const [guideOpen, setGuideOpen] = useState(false)
  const [noticeOpen, setNoticeOpen] = useState(() => {
    const show = !!operator && noticeVisible(operator.id)
    if (show && operator) markNoticeSeen(operator.id)
    return show
  })
  const [megaOpen, setMegaOpen] = useState(false)
  // 메가메뉴에 보일 묶음. 메뉴 칸에 마우스를 올리면 그 묶음만, "전체메뉴"를 누르면 전체(null)
  const [megaGroup, setMegaGroup] = useState<string | null>(null)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const headerRef = useRef<HTMLElement>(null)
  const hoverTimer = useRef<number | undefined>(undefined)
  // 오른쪽 아래 "빠른 찾기"에서 고른 고객사를 헤더 검색창에 넘긴다.
  const [searchPreset, setSearchPreset] = useState<{ companyId: string; n: number } | null>(null)
  const openMega = () => setMegaOpen(true)
  // 마우스를 올리면 0.08초 뒤 열고, 벗어나면 0.2초 기다렸다 닫는다. 메뉴 사이를 옮겨 다녀도 깜빡이지 않게 한다.
  const openSoon = () => {
    window.clearTimeout(hoverTimer.current)
    if (!megaOpen) hoverTimer.current = window.setTimeout(openMega, 80)
  }
  const closeSoon = () => {
    window.clearTimeout(hoverTimer.current)
    hoverTimer.current = window.setTimeout(() => setMegaOpen(false), 200)
  }
  const currentGroup = MENU.find((g) => g.items.some((i) => isCurrent(i.to, pathname)))
  const stepIndex = STEPS.findIndex((st) => st.to === pathname)
  const prevStep = stepIndex > 0 ? STEPS[stepIndex - 1] : null
  const nextStep = stepIndex >= 0 && stepIndex < STEPS.length - 1 ? STEPS[stepIndex + 1] : null

  // 마지막으로 연 화면과 프로젝트를 기억해 대시보드의 "이어서 하기"에 쓴다.
  useEffect(() => {
    if (!operator || pathname === '/') return
    try {
      localStorage.setItem(LAST_PAGE(operator.id), JSON.stringify({ path: pathname, projectId: activeProjectId, at: Date.now() }))
    } catch {
      // 기억하지 못해도 작업에는 지장이 없다.
    }
  }, [operator, pathname, activeProjectId])

  const closeAll = () => {
    window.clearTimeout(hoverTimer.current)
    setMegaOpen(false)
    setDrawerOpen(false)
  }

  // 메가메뉴: 바깥을 누르거나 Esc를 누르면 닫는다. (작은 화면 메뉴는 shadcn Sheet가 스스로 닫는다)
  useEffect(() => {
    if (!megaOpen) return
    const onDown = (e: PointerEvent) => {
      if (!headerRef.current?.contains(e.target as Node)) setMegaOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMegaOpen(false)
    }
    document.addEventListener('pointerdown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [megaOpen])

  // 메가메뉴·전체 메뉴 안의 링크나 로고를 누르면 메뉴를 닫는다. 위 메뉴 칸을 누르면 화면을 옮기고 메가메뉴는 연다.
  const linkClass = ({ isActive }: { isActive: boolean }) =>
    cn('block rounded-md px-3 py-2 text-sm transition-colors hover:bg-accent hover:text-accent-foreground', isActive && 'bg-accent font-semibold text-primary')

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <header
        className="sticky top-0 z-40 border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/80"
        ref={headerRef}
        onClick={(e) => {
          if ((e.target as HTMLElement).closest('[data-close-menu] a, [data-logo]')) closeAll()
        }}
      >
        <div className="mx-auto flex h-16 max-w-screen-2xl items-center gap-4 px-4 lg:px-8">
          <Link to="/" data-logo className="flex shrink-0 items-baseline gap-2">
            <span className="text-xl font-bold text-primary">FN이노에듀</span>
            <span className="hidden text-sm font-semibold text-muted-foreground sm:inline">역량평가 시스템</span>
          </Link>

          {/* 검색창: 로고와 평가 프로젝트 사이 가운데 */}
          <div className="mx-auto hidden w-full max-w-md md:block">
            <PeopleSearch
              preset={searchPreset}
              megaOpen={megaOpen}
              onOpen={() => {
                window.clearTimeout(hoverTimer.current)
                setMegaOpen(false)
                setDrawerOpen(false)
              }}
            />
          </div>

          <div className="ml-auto flex shrink-0 items-center gap-3">
            {projects.length > 0 && (
              <Select value={activeProjectId ?? ''} onValueChange={selectProject}>
                <SelectTrigger size="sm" className="w-44 lg:w-56" aria-label="평가 프로젝트">
                  <SelectValue placeholder="평가 프로젝트" />
                </SelectTrigger>
                <SelectContent>
                  {companies.map((c) => (
                    <SelectGroup key={c.id}>
                      <SelectLabel>{c.name}</SelectLabel>
                      {projects
                        .filter((p) => p.companyId === c.id)
                        .map((p) => (
                          <SelectItem key={p.id} value={p.id}>
                            {p.title}
                          </SelectItem>
                        ))}
                    </SelectGroup>
                  ))}
                </SelectContent>
              </Select>
            )}
            {/* 상단 글자 링크: 이용안내 | 전체메뉴 | 이름 님 | 로그아웃 */}
            <div className="hidden items-center gap-1 text-sm xl:flex">
              <SyncStatus compact className="mr-1 2xl:hidden" />
              <SyncStatus className="mr-2 hidden 2xl:inline-flex" />
              <Button variant="ghost" size="sm" onClick={() => setGuideOpen(true)}>
                이용안내
              </Button>
              <Button
                variant="ghost"
                size="sm"
                className="font-semibold text-primary"
                aria-expanded={megaOpen}
                aria-controls="mega-menu"
                onClick={() => {
                  if (megaOpen && megaGroup === null) setMegaOpen(false)
                  else {
                    setMegaGroup(null)
                    openMega()
                  }
                }}
              >
                전체메뉴
              </Button>
              {operator && (
                <>
                  <span className="px-2 text-muted-foreground">
                    <b className="font-semibold text-foreground">{operator.name}</b> 님
                  </span>
                  <Button variant="outline" size="sm" onClick={logout}>
                    로그아웃
                  </Button>
                </>
              )}
            </div>
            <Button variant="outline" size="icon" className="xl:hidden" aria-expanded={drawerOpen} aria-controls="drawer-menu" onClick={() => setDrawerOpen(true)}>
              <Menu />
              <span className="sr-only">메뉴 열기</span>
            </Button>
          </div>
        </div>

        {/* 큰 화면: 상단 메뉴 + 메가메뉴 */}
        <nav
          className="relative hidden border-t lg:block"
          aria-label="주 메뉴"
          onPointerEnter={(e) => {
            if (e.pointerType === 'mouse') openSoon()
          }}
          onPointerLeave={(e) => {
            if (e.pointerType === 'mouse') closeSoon()
          }}
          onFocus={() => {
            if (!megaOpen) openMega()
          }}
          onBlur={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget as Node)) setMegaOpen(false)
          }}
        >
          <ul className="mx-auto grid max-w-screen-2xl grid-cols-6 px-4 lg:px-8">
            {MENU.map((group) => {
              const hovering = megaOpen && megaGroup !== null
              const lit = hovering ? megaGroup === group.label : group === currentGroup
              return (
              <li
                key={group.label}
                onPointerEnter={(e) => {
                  if (e.pointerType === 'mouse') setMegaGroup(group.label)
                }}
              >
                <Link
                  to={group.items[0].to}
                  className={cn(
                    'relative flex h-12 items-center justify-center text-[15px] font-semibold text-muted-foreground transition-colors hover:text-foreground',
                    'after:absolute after:inset-x-6 after:bottom-0 after:h-0.5 after:rounded-full after:bg-primary after:opacity-0 after:transition-opacity',
                    lit && 'after:opacity-100',
                    lit && (hovering ? 'text-foreground' : 'text-primary'),
                  )}
                  aria-expanded={megaOpen && megaGroup === group.label}
                  aria-controls="mega-menu"
                  onFocus={() => setMegaGroup(group.label)}
                  onClick={() => {
                    window.clearTimeout(hoverTimer.current)
                    setMegaGroup(group.label)
                    openMega()
                  }}
                >
                  {group.label}
                </Link>
              </li>
              )
            })}
          </ul>

          <div
            id="mega-menu"
            data-close-menu
            inert={!megaOpen}
            className={cn(
              'absolute inset-x-0 top-full border-y bg-background shadow-sm transition-all duration-300',
              megaOpen ? 'visible translate-y-0 opacity-100' : 'invisible -translate-y-1 opacity-0',
            )}
          >
            <div className="mx-auto max-w-screen-2xl px-4 py-5 lg:px-8">
              {megaGroup ? (
                (() => {
                  const group = MENU.find((g) => g.label === megaGroup) ?? MENU[0]
                  return (
                    <div
                      className="grid grid-cols-[160px_minmax(0,1fr)] overflow-hidden rounded-[10px] border animate-in fade-in duration-300 motion-reduce:animate-none"
                      key={group.label}
                    >
                      <p className="border-r bg-muted/60 px-5 py-4 text-[15px] font-bold">{group.label}</p>
                      <ul className="grid grid-cols-3 divide-x" aria-label={group.label}>
                        {group.items.map((item) => (
                          <li key={item.to} className="min-w-0">
                            <NavLink
                              to={item.to}
                              end={item.to === '/'}
                              className={({ isActive }) =>
                                cn('grid h-full gap-1 p-4 transition-colors hover:bg-accent/60', isActive && 'bg-accent/40 [&>span:first-child]:text-primary')
                              }
                            >
                              <span className="font-semibold">{item.label}</span>
                              {MEGA_DESC[item.to] && <span className="text-sm text-muted-foreground">{MEGA_DESC[item.to]}</span>}
                            </NavLink>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )
                })()
              ) : (
                <div className="grid grid-cols-6 divide-x overflow-hidden rounded-[10px] border">
                  {MENU.map((group) => (
                    <ul key={group.label} className="grid content-start gap-0.5 pb-3" aria-label={group.label}>
                      <li className="mb-2 border-b bg-muted/60 px-4 py-2.5 text-sm font-bold" aria-hidden="true">
                        {group.label}
                      </li>
                      {group.items.map((item) => (
                        <li key={item.to} className="px-2">
                          <NavLink to={item.to} end={item.to === '/'} className={linkClass}>
                            {item.label}
                          </NavLink>
                        </li>
                      ))}
                    </ul>
                  ))}
                </div>
              )}
            </div>
          </div>
        </nav>

        {/* 작은 화면: 오른쪽에서 나오는 전체 메뉴 (shadcn Sheet) */}
        <Sheet open={drawerOpen} onOpenChange={setDrawerOpen}>
          <SheetContent id="drawer-menu" side="right" className="w-80 overflow-y-auto" data-close-menu>
            <SheetHeader>
              <SheetTitle>전체메뉴</SheetTitle>
            </SheetHeader>
            <nav className="grid gap-5 px-4 pb-6 [&>*]:min-w-0" aria-label="전체 메뉴" onClick={(e) => (e.target as HTMLElement).closest('a') && setDrawerOpen(false)}>
              <div className="md:hidden">
                <PeopleSearch preset={searchPreset} megaOpen={false} onOpen={() => undefined} />
              </div>
              {MENU.map((group) => (
                <div key={group.label}>
                  <p className="px-3 pb-1 text-xs font-semibold text-muted-foreground">{group.label}</p>
                  <ul className="grid gap-0.5">
                    {group.items.map((item) => (
                      <li key={item.to}>
                        <NavLink to={item.to} end={item.to === '/'} className={linkClass}>
                          {item.label}
                        </NavLink>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
              <div className="grid gap-2 border-t pt-4">
                <Button
                  variant="outline"
                  onClick={() => {
                    setDrawerOpen(false)
                    setGuideOpen(true)
                  }}
                >
                  이용 가이드
                </Button>
                <Button variant="outline" onClick={logout}>
                  로그아웃{operator ? ` (${operator.name})` : ''}
                </Button>
              </div>
            </nav>
          </SheetContent>
        </Sheet>
      </header>

      <main className="flex-1">
        {/* 오른쪽 아래 둥근 버튼(FloatingMenu)이 표 끝·버튼을 가리지 않게 큰 화면에서는 오른쪽을 비워 둔다 */}
        <div className="mx-auto max-w-screen-2xl px-4 py-8 lg:pr-24 lg:pl-8">
          {/* 단계 묶음 화면: 묶음 이름과 단계 탭 */}
          {currentGroup?.steps && (
            <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm font-semibold text-muted-foreground">{currentGroup.label}</p>
              <nav className="inline-flex flex-wrap gap-1 rounded-lg bg-muted p-1" aria-label={`${currentGroup.label} 단계`}>
                {currentGroup.items.map((item) => (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    className={({ isActive }) =>
                      cn('rounded-md px-3 py-1.5 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground', isActive && 'bg-background text-foreground shadow-sm')
                    }
                  >
                    {item.label}
                  </NavLink>
                ))}
              </nav>
            </div>
          )}
          {/* 화면을 옮길 때 새 화면이 살짝 떠오르며 나타난다 (움직임 줄이기 설정이면 바로) */}
          <div className="animate-in fade-in slide-in-from-bottom-1 duration-300 motion-reduce:animate-none" key={pathname}>
            <Outlet />
          </div>

          {/* 단계 화면 아래: 이전·다음 단계로 바로 가기 */}
          {stepIndex >= 0 && (
            <nav className="mt-10 flex justify-between gap-4 border-t pt-6" aria-label="단계 이동">
              {prevStep ? (
                <Button variant="outline" size="lg" asChild>
                  <Link to={prevStep.to}>
                    <ChevronLeft />
                    <span className="text-muted-foreground">이전</span> {prevStep.label}
                  </Link>
                </Button>
              ) : (
                <span />
              )}
              {nextStep && (
                <Button size="lg" asChild>
                  <Link to={nextStep.to}>
                    <span className="opacity-80">다음</span> {nextStep.label}
                    <ChevronRight />
                  </Link>
                </Button>
              )}
            </nav>
          )}
        </div>
      </main>

      <FloatingMenu onOpenGuide={() => setGuideOpen(true)} onFindPeople={(id) => setSearchPreset((p) => ({ companyId: id, n: (p?.n ?? 0) + 1 }))} />
      <GuideDialog open={guideOpen} startAt={pathname} onClose={() => setGuideOpen(false)} />
      {noticeOpen && operator && <NoticePopup operatorId={operator.id} onOpenGuide={() => setGuideOpen(true)} onClose={() => setNoticeOpen(false)} />}

      <footer className="border-t bg-muted/50">
        <div className="mx-auto flex max-w-screen-2xl flex-wrap items-baseline gap-x-4 gap-y-1 px-4 py-6 text-sm text-muted-foreground lg:px-8">
          <strong className="font-semibold text-foreground">FN이노에듀</strong>
          <p>역량평가 시스템 · 입력한 평가 데이터는 이 브라우저에만 저장됩니다</p>
        </div>
      </footer>
    </div>
  )
}
