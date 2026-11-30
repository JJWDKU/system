import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { cn } from '@/lib/utils'
import { findPeople, matchCompanies, matchRange } from '../../lib/peopleSearch'
import { useStore } from '../../store/context'

// 헤더의 통합 검색창 (팀 피드백: 고객사 검색 → 대상자 검색). 모든 작업 화면에 있다.
// 포털 검색창처럼 상자 하나 + 돋보기. 목록은 메가메뉴 자리가 아니라 상자 바로 아래에 뜬다.
// 1) 고객사: 입력하는 동안 연관검색어(맞는 고객사)가 뜨고, 위아래 화살표 · 엔터 · 누르기로 고른다.
// 2) 고객사별 검색: 고객사를 고르면 검색창 앞에 고객사가 붙고, 목록에 그 고객사의 평가 프로젝트가 바로 뜬다(열기).
// 3) 고객사 안 대상자 검색: 고객사가 붙은 채로 이름을 입력하고 엔터나 돋보기를 누르면 그 고객사 안에서만 대상자를 찾는다.
// 고객사를 고르기 전에는 대상자 이름을 보여 주지 않는다.
const MAX_PEOPLE = 20
const LIST_ID = 'people-search'

function SearchIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="10.5" cy="10.5" r="6.5" fill="none" stroke="currentColor" strokeWidth="2.4" />
      <path d="M15.5 15.5l5 5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
    </svg>
  )
}

/** 검색어와 맞는 부분을 굵게 */
function Marked({ text, q }: { text: string; q: string }) {
  const r = matchRange(text, q)
  if (!r) return <>{text}</>
  return (
    <>
      {text.slice(0, r[0])}
      <mark>{text.slice(r[0], r[1])}</mark>
      {text.slice(r[1])}
    </>
  )
}

interface Props {
  /** 오른쪽 아래 "빠른 찾기"에서 고른 고객사. n이 바뀌면 그 고객사로 검색창을 맞춘다 */
  preset: { companyId: string; n: number } | null
  /** 메가메뉴가 열리면 목록을 닫는다 */
  megaOpen: boolean
  /** 목록을 열 때 메가메뉴·전체 메뉴를 닫게 알린다 */
  onOpen: () => void
}

export default function PeopleSearch({ preset, megaOpen, onOpen }: Props) {
  const { companies, projects, selectProject } = useStore()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const [companyId, setCompanyId] = useState<string | null>(null)
  const [q, setQ] = useState('')
  // 목록은 연 화면(주소)과 함께 기억해서 다른 화면으로 가면 닫힌다.
  // all: 빈 검색어로 엔터·돋보기를 눌러 고객사 전체를 본다. word: 대상자 검색은 엔터·돋보기를 누른 검색어로 찾는다.
  const [drop, setDrop] = useState<{ path: string; all: boolean; word: string } | null>(null)
  const [active, setActive] = useState(-1)
  const [seen, setSeen] = useState({ preset: 0, mega: megaOpen })
  const rootRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const open = drop !== null && drop.path === pathname
  const company = companies.find((c) => c.id === companyId) ?? null

  // 빠른 찾기에서 고객사를 고른 경우, 메가메뉴가 열린 경우 (렌더 중에 맞춘다)
  if (preset && preset.n !== seen.preset) {
    setSeen((s) => ({ ...s, preset: preset.n }))
    setCompanyId(preset.companyId)
    setQ('')
    setDrop({ path: pathname, all: false, word: '' })
  }
  if (megaOpen !== seen.mega) {
    setSeen((s) => ({ ...s, mega: megaOpen }))
    if (megaOpen) setDrop(null)
  }

  useEffect(() => {
    if (preset) inputRef.current?.focus()
  }, [preset])

  useEffect(() => {
    if (!open) return
    const onDown = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setDrop(null)
    }
    document.addEventListener('pointerdown', onDown)
    return () => document.removeEventListener('pointerdown', onDown)
  }, [open])

  // 고객사 연관검색어
  const suggestions = company ? [] : q.trim() ? matchCompanies(companies, q) : open && drop.all ? [...companies] : []
  const people = company && open ? findPeople(projects, company.id, drop.word) : []
  const companyProjects = company ? projects.filter((p) => p.companyId === company.id) : []
  const headCount = (rows: (typeof projects)[number]['rows']) => rows.filter((r) => r.type === 'individual').length
  const projectCount = (id: string) => projects.filter((p) => p.companyId === id).length

  const show = (all = false) => {
    onOpen()
    setDrop({ path: pathname, all, word: q.trim() })
  }
  const pickCompany = (id: string) => {
    setCompanyId(id)
    setQ('')
    setActive(-1)
    setDrop({ path: pathname, all: false, word: '' })
    inputRef.current?.focus()
  }
  const clearCompany = () => {
    setCompanyId(null)
    setQ('')
    setActive(-1)
    setDrop(null)
    inputRef.current?.focus()
  }
  const go = (projectId: string, to: string) => {
    selectProject(projectId)
    setDrop(null)
    navigate(to)
  }

  const submit = () => {
    if (!company) {
      // 고른 연관검색어가 있거나 맞는 고객사가 하나뿐이면 바로 고른다
      if (active >= 0 && suggestions[active]) return pickCompany(suggestions[active].id)
      if (q.trim() && suggestions.length === 1) return pickCompany(suggestions[0].id)
      return show(!q.trim())
    }
    show()
  }

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') {
      setDrop(null)
      setActive(-1)
      return
    }
    if (e.key === 'Backspace' && !q && company) {
      clearCompany()
      return
    }
    if (company || !suggestions.length) return
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      if (!open) show(!q.trim())
      const n = suggestions.length
      setActive((a) => (e.key === 'ArrowDown' ? (a + 1) % n : (a - 1 + n) % n))
    }
  }

  const companyListShown = open && !company && (suggestions.length > 0 || q.trim() !== '')
  const peopleShown = open && !!company
  const expanded = companyListShown || peopleShown
  const optionId = (i: number) => `${LIST_ID}-opt-${i}`

  return (
    <div className="relative w-full" ref={rootRef}>
      <form
        className={cn('flex h-9 items-center gap-1 rounded-md border bg-background px-2 shadow-xs transition-[box-shadow,border-color]', expanded ? 'border-ring ring-[3px] ring-ring/30' : 'focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/30')}
        role="search"
        aria-label="통합 검색"
        onSubmit={(e) => {
          e.preventDefault()
          submit()
        }}
      >
        {company && (
          <span className="flex shrink-0 items-center gap-1 rounded bg-accent px-2 py-0.5 text-xs font-semibold text-accent-foreground">
            {company.name}
            <button type="button" className="text-muted-foreground hover:text-foreground" aria-label={`${company.name} 지우고 고객사 다시 찾기`} onClick={clearCompany}>
              ×
            </button>
          </span>
        )}
        <input
          ref={inputRef}
          className="h-full min-w-0 flex-1 bg-transparent px-1 text-sm outline-none placeholder:text-muted-foreground [&::-webkit-search-cancel-button]:hidden"
          type="search"
          role="combobox"
          aria-expanded={expanded}
          aria-controls={LIST_ID}
          aria-autocomplete={company ? 'none' : 'list'}
          aria-activedescendant={!company && active >= 0 ? optionId(active) : undefined}
          enterKeyHint="search"
          autoComplete="off"
          aria-label={company ? `${company.name}의 대상자 이름` : '고객사 이름'}
          placeholder={company ? '대상자 이름' : '고객사 이름으로 대상자 찾기'}
          value={q}
          onChange={(e) => {
            setQ(e.target.value)
            setActive(-1)
            // 고객사는 입력하는 동안 연관검색어를 바로 보여 준다
            if (!company) {
              if (!open) onOpen()
              setDrop({ path: pathname, all: false, word: '' })
            }
          }}
          onKeyDown={onKeyDown}
        />
        <button type="submit" className="grid size-7 place-items-center rounded text-muted-foreground hover:text-foreground [&_svg]:size-4" aria-label="검색">
          <SearchIcon />
        </button>
      </form>

      {companyListShown && (
        <div className="absolute inset-x-0 top-full z-50 mt-1 overflow-hidden rounded-lg border bg-popover text-popover-foreground shadow-md">
          {suggestions.length ? (
            <ul id={LIST_ID} className="max-h-72 overflow-y-auto py-1" role="listbox" aria-label="연관 고객사">
              {suggestions.map((c, i) => (
                <li
                  key={c.id}
                  id={optionId(i)}
                  role="option"
                  aria-selected={i === active}
                  className={cn('flex cursor-pointer items-center justify-between gap-3 px-3 py-2 text-sm', i === active && 'bg-accent')}
                  // 누르는 동안 검색창 커서가 빠지지 않게
                  onMouseDown={(e) => e.preventDefault()}
                  onMouseEnter={() => setActive(i)}
                  onClick={() => pickCompany(c.id)}
                >
                  <span className="font-medium [&_mark]:bg-transparent [&_mark]:font-bold [&_mark]:text-primary">
                    <Marked text={c.name} q={q} />
                  </span>
                  <span className="text-xs text-muted-foreground">프로젝트 {projectCount(c.id)}개</span>
                </li>
              ))}
            </ul>
          ) : (
            <p id={LIST_ID} className="px-3 py-3 text-sm text-muted-foreground">
              "{q.trim()}"와 맞는 고객사가 없습니다.
            </p>
          )}
          <p className="border-t bg-muted/50 px-3 py-2 text-xs text-muted-foreground">고객사를 고르면 그 고객사의 프로젝트가 보이고, 이어서 대상자 이름으로 찾을 수 있습니다.</p>
        </div>
      )}

      {peopleShown && company && (
        <div id={LIST_ID} className="absolute inset-x-0 top-full z-50 mt-1 overflow-hidden rounded-lg border bg-popover text-popover-foreground shadow-md" role="region" aria-label="대상자 찾기 결과">
          {!drop.word ? (
            <>
              <p className="px-3 pt-3 text-xs font-semibold text-muted-foreground">
                {company.name} 프로젝트 {companyProjects.length}개
              </p>
              {companyProjects.length ? (
                <ul className="max-h-72 overflow-y-auto py-1" aria-label={`${company.name} 프로젝트`}>
                  {companyProjects.map((p) => (
                    <li key={p.id} className="flex items-center justify-between gap-3 px-3 py-2">
                      <span className="grid min-w-0 text-sm">
                        <b className="truncate">{p.title}</b>
                        <span className="text-xs text-muted-foreground">대상자 {headCount(p.rows)}명</span>
                      </span>
                      <span className="flex shrink-0 gap-1">
                        <button type="button" className="inline-flex h-7 items-center rounded-md border px-2 text-xs font-medium hover:bg-accent" onClick={() => go(p.id, '/results')}>
                          결과 비교
                        </button>
                        <button type="button" className="inline-flex h-7 items-center rounded-md border px-2 text-xs font-medium hover:bg-accent" onClick={() => go(p.id, '/reports')}>
                          보고서
                        </button>
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="px-3 py-2 text-sm text-muted-foreground">등록된 프로젝트가 없습니다.</p>
              )}
              <p className="border-t bg-muted/50 px-3 py-2 text-xs text-muted-foreground">
                <b>{company.name}</b> 안에서 대상자를 찾으려면 이름을 입력하고 엔터를 누르세요.
              </p>
            </>
          ) : people.length ? (
            <>
              <p className="px-3 pt-3 text-xs font-semibold text-muted-foreground">
                "{drop.word}" {people.length}명
              </p>
              <ul className="max-h-80 overflow-y-auto py-1">
                {people.slice(0, MAX_PEOPLE).map(({ project, row }) => (
                  <li key={`${project.id}-${row.id}`} className="flex items-center justify-between gap-3 px-3 py-2">
                    <span className="grid min-w-0 text-sm [&>span]:truncate [&>span]:text-xs [&>span]:text-muted-foreground [&_mark]:bg-transparent [&_mark]:font-bold [&_mark]:text-primary">
                      <b>
                        <Marked text={row.name} q={drop.word} />
                      </b>
                      <span>{project.title}</span>
                    </span>
                    <span className="flex shrink-0 gap-1">
                      <button type="button" className="inline-flex h-7 items-center rounded-md border px-2 text-xs font-medium hover:bg-accent" onClick={() => go(project.id, '/results')}>
                        결과 비교
                      </button>
                      <button type="button" className="inline-flex h-7 items-center rounded-md border px-2 text-xs font-medium hover:bg-accent" onClick={() => go(project.id, '/comments')}>
                        코멘트
                      </button>
                    </span>
                  </li>
                ))}
              </ul>
              {people.length > MAX_PEOPLE && <p className="border-t bg-muted/50 px-3 py-2 text-xs text-muted-foreground">{MAX_PEOPLE}명만 보여 줍니다. 이름을 더 입력해 주세요.</p>}
            </>
          ) : (
            <p className="px-3 py-3 text-sm text-muted-foreground">
              {company.name}에서 "{drop.word}"와 맞는 대상자가 없습니다.
            </p>
          )}
        </div>
      )}
    </div>
  )
}
