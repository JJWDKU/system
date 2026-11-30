import { useRef, useState, type DragEvent, type FormEvent, type ReactNode } from 'react'
import { ArrowRight, FileText, Plus } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import DateField from '../components/ui/DateField'
import ProjectInfoDialog from '../components/ui/ProjectInfoDialog'
import { COMPANY_FILE_ACCEPT, guessCompanyFromFile, guessLevel } from '../lib/companyFromFile'
import { setPendingRubricFile } from '../lib/handoff'
import { importScores, readTable, rubricFromHeader, type Table } from '../lib/importers'
import { today } from '../lib/ids'
import { dueBadge } from '../lib/workload'
import SyncStatus from '../components/ui/SyncStatus'
import { useAuth } from '../store/authContext'
import StageProgress from '../components/ui/StageProgress'
import { NEXT_ROUTE, STATUS_ORDER, projectStatus, useStore } from '../store/context'
import type { EvaluationProject, Rubric, TargetLevel } from '../types/domain'

// 시작 화면. 로그인 뒤, 대시보드 전에 한 번 나온다. (정지원 손그림 시안 '대시보드 바꾸기.pdf')
// 새 프로젝트는 평가 파일 → 고객사 · 이름 → 기간 → 확인 순서로 한 칸씩 넘어간다. (가로 줄에는 '평가 파일' 한 칸만)
// 오른쪽 "등록 정보"가 입력하는 대로 채워져서, 등록 운영자 · 등록일 · 기간을 바로 볼 수 있다.
// 라우터 밖(App의 Workspace)에서 그려지므로 화면 이동은 onEnter(가고 싶은 주소)로만 한다.
const RECENT_LIMIT = 5
const STEPS = ['평가 파일', '고객사 · 이름', '기간', '확인'] as const
type Step = 0 | 1 | 2 | 3

const sameName = (a: string, b: string) => a.replace(/\s+/g, '') === b.replace(/\s+/g, '')
const dot = (ymd?: string) => (ymd ? ymd.replaceAll('-', '.') : '–')
const short = (ymd?: string) => (ymd ? ymd.slice(5).replace('-', '.') : '')

function addDays(ymd: string, n: number): string {
  const d = new Date(`${ymd}T00:00:00`)
  d.setDate(d.getDate() + n)
  const p = (x: number) => String(x).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}
const daysBetween = (a: string, b: string) => Math.round((new Date(`${b}T00:00:00`).getTime() - new Date(`${a}T00:00:00`).getTime()) / 86_400_000)
const fileSize = (n: number) => (n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))}KB` : `${(n / 1024 / 1024).toFixed(1)}MB`)

export default function StartPage({ onEnter }: { onEnter: (to?: string) => void }) {
  const { companies, projects, addCompany, addProject, patchProject, selectProject } = useStore()
  const { operator, logout } = useAuth()
  const now = today()
  const fileRef = useRef<HTMLInputElement>(null)
  const [step, setStep] = useState<Step>(0)
  const [company, setCompany] = useState('')
  const [title, setTitle] = useState('')
  const [level, setLevel] = useState<TargetLevel>('팀장급')
  const [file, setFile] = useState<File | null>(null)
  const [foundIn, setFoundIn] = useState<'content' | 'filename' | null>(null)
  const [start, setStart] = useState(now)
  const [due, setDue] = useState(addDays(now, 28))
  const [over, setOver] = useState(false)
  const [error, setError] = useState('')
  // 고른 파일을 등록할 때 함께 넣는다: 채점 엑셀 → 평가 항목 + 점수, 평가표(PDF·Word) → 평가 기준 화면에서 AI 초안
  const [prepared, setPrepared] = useState<
    { kind: 'scores'; table: Table; rubric: Rubric | null; people: number } | { kind: 'rubric' } | { kind: 'none'; reason: string } | null
  >(null)
  const [query, setQuery] = useState('')
  const [showAll, setShowAll] = useState(false)
  const [editing, setEditing] = useState<EvaluationProject | null>(null)

  const known = companies.find((c) => sameName(c.name, company.trim()))
  const period = start && due && due > start ? daysBetween(start, due) : 0

  // 최근에 등록한 고객사가 위로 (등록일이 같으면 나중에 넣은 것이 위)
  // 찾기: 고객사 이름이나 프로젝트 이름에 들어 있으면
  const q = query.trim()
  const matched = companies
    .map((c, i) => ({ c, i }))
    .filter(({ c }) => !q || c.name.includes(q) || projects.some((p) => p.companyId === c.id && p.title.includes(q)))
    .sort((a, b) => b.c.createdAt.localeCompare(a.c.createdAt) || b.i - a.i)
    .map(({ c }) => c)
  const recent = showAll || q ? matched : matched.slice(0, RECENT_LIMIT)

  const goTo = (s: Step) => {
    setError('')
    setStep(s)
  }

  // 파일을 고르면 파일에서 찾은 고객사 · 이름으로 채우고 바로 다음 칸으로 넘어간다.
  async function pick(list: FileList | null | undefined) {
    const f = list?.[0]
    if (fileRef.current) fileRef.current.value = ''
    if (!f) return
    setFile(f)
    setError('')
    setPrepared(null)
    if (/\.(xlsx|csv)$/i.test(f.name)) {
      try {
        const table = await readTable(f)
        const rubric = rubricFromHeader(table)
        const people = rubric ? importScores(rubric, table).rows.filter((r) => r.type === 'individual').length : 0
        setPrepared({ kind: 'scores', table, rubric, people })
      } catch (e) {
        setPrepared({ kind: 'none', reason: (e as Error).message })
      }
    } else if (/\.(pdf|docx)$/i.test(f.name)) setPrepared({ kind: 'rubric' })
    const guess = await guessCompanyFromFile(f, { fallbackProject: false })
    if (guess) {
      setCompany(guess.company)
      setTitle(guess.project)
      setLevel(guess.targetLevel)
      setFoundIn(guess.source)
    } else {
      setFoundIn(null)
      setLevel(guessLevel(f.name))
    }
    setStep(1)
  }

  function onDrop(e: DragEvent) {
    e.preventDefault()
    setOver(false)
    void pick(e.dataTransfer.files)
  }

  // 고객사 · 이름 → 기간: 빈 칸과 같은 이름 프로젝트를 여기서 막는다.
  function nextFromNames() {
    const name = company.trim()
    const t = title.trim()
    if (!name || !t) return setError('고객사와 프로젝트 이름을 모두 써 주세요.')
    if (known && projects.some((p) => p.companyId === known.id && sameName(p.title, t)))
      return setError(`${known.name}에 "${t}" 프로젝트가 이미 있어요. 이름을 바꾸거나 아래 최근 고객사에서 고르세요.`)
    goTo(2)
  }

  function nextFromPeriod() {
    if (!start || !due) return setError('시작일과 마감일을 모두 정해 주세요.')
    if (due < start) return setError('마감일이 시작일보다 앞이에요.')
    goTo(3)
  }

  function register(to?: string) {
    const c = known ?? addCompany(company.trim())
    const p = addProject(c.id, title.trim(), level) // 새 프로젝트가 지금 프로젝트로 골라진다
    const extra =
      prepared?.kind === 'scores' && prepared.rubric ? { rubric: prepared.rubric, rows: importScores(prepared.rubric, prepared.table).rows } : {}
    patchProject(p.id, () => ({ startDate: start, dueDate: due, ...extra }))
    if (prepared?.kind === 'rubric' && file) setPendingRubricFile(p.id, file)
    onEnter(to)
  }
  // 등록한 뒤 바로 갈 화면: 점수까지 넣었으면 입력 검증, 평가표면 평가 기준(AI 초안), 아니면 평가 기준 만들기
  const nextAfter =
    prepared?.kind === 'scores' && prepared.rubric
      ? { to: '/validation', label: '등록하고 입력 검증 보기' }
      : prepared?.kind === 'rubric'
        ? { to: '/criteria', label: '등록하고 평가표 읽기' }
        : { to: '/criteria', label: '등록하고 평가 기준 만들기' }
  const loadNote =
    prepared?.kind === 'scores'
      ? prepared.rubric
        ? `채점 엑셀에서 평가 항목 ${prepared.rubric.items.length}개와 대상자 ${prepared.people}명의 점수를 함께 넣어요. 배점은 평가 기준에서 고칠 수 있어요.`
        : '채점 엑셀에 "역량 · 항목" 모양의 열이 없어 점수는 넣지 않아요. 평가 기준을 만든 뒤 평가 데이터에서 넣어 주세요.'
      : prepared?.kind === 'rubric'
        ? '평가표 파일은 평가 기준 화면에서 AI가 읽어 항목 초안을 만들어요. 파일 내용은 서버를 거쳐 외부 AI에 전달돼요.'
        : prepared?.kind === 'none'
          ? `파일을 읽지 못해 이름만 썼어요. (${prepared.reason})`
          : ''

  function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (step === 1) nextFromNames()
    else if (step === 2) nextFromPeriod()
    else if (step === 3) register()
  }

  const open = (projectId: string, to?: string) => {
    selectProject(projectId)
    onEnter(to)
  }

  return (
    <div className="flex min-h-screen flex-col bg-muted/30">
      <header className="border-b bg-background">
        <div className="mx-auto flex h-16 max-w-5xl items-center gap-4 px-4">
          <span className="flex items-baseline gap-2">
            <span className="text-xl font-bold text-primary">FN이노에듀</span>
            <span className="hidden text-sm font-semibold text-muted-foreground sm:inline">역량평가 시스템</span>
          </span>
          <SyncStatus className="ml-auto hidden sm:inline-flex" />
          <span className="text-sm max-sm:ml-auto">
            <b className="font-semibold">{operator?.name}</b> 님
          </span>
          <Button variant="outline" size="sm" onClick={logout}>
            로그아웃
          </Button>
        </div>
      </header>

      <main className="mx-auto grid w-full max-w-5xl flex-1 content-start gap-8 px-4 py-10 [&>*]:min-w-0">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h1 className="text-2xl font-bold tracking-tight">어떤 프로젝트를 할까요?</h1>
          <Button variant="ghost" className="font-semibold text-primary hover:text-primary" onClick={() => onEnter()}>
            대시보드로 바로 가기
            <ArrowRight className="size-4" aria-hidden="true" />
          </Button>
        </div>

        <Card className="gap-0 overflow-hidden py-0">
          <CardHeader className="border-b py-4">
            <CardTitle className="text-lg">새 프로젝트</CardTitle>
          </CardHeader>
          {/* 가로 줄에는 '평가 파일' 한 칸만 둔다 (정지원 요청). 진행은 아래 이전/다음 버튼과 오른쪽 등록 정보로 본다. */}
          <div className="border-b bg-muted/30 px-6">
            <span className="inline-flex border-b-2 border-primary py-3 text-sm font-bold">평가 파일</span>
          </div>

          <div className="grid lg:grid-cols-[minmax(0,1fr)_300px]">
            <form className="grid min-w-0 content-start gap-6 p-6" onSubmit={onSubmit} noValidate>
              {step === 0 && (
                <div className="grid gap-4">
                  <p className="text-[15px] text-muted-foreground">고객사 이름이 들어간 평가 파일을 넣으면 고객사와 프로젝트 이름을 채워 줘요.</p>
                  <button
                    type="button"
                    className={cn(
                      'grid h-48 place-items-center content-center gap-2 rounded-[10px] border-2 border-dashed border-muted-foreground/40 bg-background text-muted-foreground transition-colors hover:border-primary hover:text-primary',
                      over && 'border-primary bg-accent text-primary',
                    )}
                    onClick={() => fileRef.current?.click()}
                    onDragOver={(e) => {
                      e.preventDefault()
                      setOver(true)
                    }}
                    onDragLeave={() => setOver(false)}
                    onDrop={onDrop}
                  >
                    <Plus className="size-10" strokeWidth={1.5} aria-hidden="true" />
                    <span className="text-[15px] font-medium">파일 선택 또는 끌어다 놓기</span>
                    <span className="text-sm">엑셀 · CSV · PDF · Word</span>
                  </button>
                  <input ref={fileRef} type="file" accept={COMPANY_FILE_ACCEPT} hidden onChange={(e) => void pick(e.target.files)} />
                  <div>
                    <Button type="button" variant="link" className="h-auto p-0" onClick={() => goTo(1)}>
                      파일 없이 직접 입력하기
                    </Button>
                  </div>
                </div>
              )}

              {step === 1 && (
                <div className="grid gap-5">
                  {file && (
                    <div className="flex items-center gap-3 rounded-[10px] border bg-muted/40 px-4 py-3">
                      <FileText className="size-6 shrink-0 text-primary" aria-hidden="true" />
                      <span className="grid min-w-0">
                        <b className="truncate text-[15px] font-semibold">{file.name}</b>
                        <span className="text-sm text-muted-foreground">
                          {fileSize(file.size)} ·{' '}
                          {foundIn === 'content' ? '파일 안의 "고객사" 칸에서 찾았어요' : foundIn === 'filename' ? '파일 이름에서 찾았어요' : '고객사 이름을 못 찾았어요. 직접 써 주세요'}
                        </span>
                      </span>
                      <Button type="button" variant="ghost" size="sm" className="ml-auto shrink-0" onClick={() => goTo(0)}>
                        바꾸기
                      </Button>
                    </div>
                  )}
                  <Field id="new-company" label="고객사" hint={known ? '이미 등록한 고객사예요. 그 아래에 프로젝트를 더해요.' : company.trim() ? '새 고객사로 등록해요.' : ''}>
                    <Input
                      id="new-company"
                      list="company-names"
                      className="h-11 text-base"
                      placeholder="예: 한빛전자"
                      autoComplete="off"
                      autoFocus={!company}
                      value={company}
                      onChange={(e) => setCompany(e.target.value)}
                    />
                    <datalist id="company-names">
                      {companies.map((c) => (
                        <option key={c.id} value={c.name} />
                      ))}
                    </datalist>
                  </Field>
                  <Field id="new-title" label="프로젝트 이름">
                    <Input
                      id="new-title"
                      className="h-11 text-base"
                      placeholder="예: 2026 하반기 팀장 역량진단"
                      autoComplete="off"
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                    />
                  </Field>
                  <fieldset className="grid gap-2">
                    <legend className="mb-2 text-[15px] font-medium">진단 대상</legend>
                    <div className="flex gap-2">
                      {(['팀장급', '임원급'] as const).map((l) => (
                        <Button key={l} type="button" variant={level === l ? 'default' : 'outline'} aria-pressed={level === l} onClick={() => setLevel(l)}>
                          {l}
                        </Button>
                      ))}
                    </div>
                  </fieldset>
                </div>
              )}

              {step === 2 && (
                <div className="grid gap-5">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field id="new-start" label="시작일">
                      <DateField id="new-start" label="시작일" value={start} onChange={setStart} />
                    </Field>
                    <Field id="new-due" label="마감일">
                      <DateField id="new-due" label="마감일" value={due} min={start} onChange={setDue} />
                    </Field>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm text-muted-foreground">시작일부터</span>
                    {[14, 28, 56].map((n) => (
                      <Button key={n} type="button" variant={daysBetween(start, due) === n ? 'default' : 'outline'} size="sm" onClick={() => setDue(addDays(start, n))}>
                        {n / 7}주
                      </Button>
                    ))}
                  </div>
                  {period > 0 && (
                    <p className="text-[15px]">
                      평가 기간은 <b className="font-semibold">{period}일</b>이에요. 대시보드에 마감 {dueBadge(due, now)?.text}로 보여요.
                    </p>
                  )}
                </div>
              )}

              {step === 3 && (
                <div className="grid gap-3">
                  <p className="text-[15px]">오른쪽 등록 정보가 맞으면 등록하세요.</p>
                  {loadNote && <p className="rounded-[10px] border bg-muted/40 px-4 py-3 text-[15px]">{loadNote}</p>}
                  <div className="flex flex-wrap gap-2">
                    <Button type="submit" size="lg">
                      등록하고 대시보드로
                    </Button>
                    <Button type="button" size="lg" variant="outline" onClick={() => register(nextAfter.to)}>
                      {nextAfter.label}
                    </Button>
                  </div>
                </div>
              )}

              {error && (
                <Alert variant="destructive">
                  <AlertDescription>{error}</AlertDescription>
                </Alert>
              )}

              {(step === 1 || step === 2) && (
                <div className="flex items-center justify-between gap-3 border-t pt-5">
                  <Button type="button" variant="ghost" onClick={() => goTo((step - 1) as Step)}>
                    이전
                  </Button>
                  <Button type="submit" size="lg">
                    다음: {STEPS[step + 1]}
                    <ArrowRight className="size-4" aria-hidden="true" />
                  </Button>
                </div>
              )}
              {step === 3 && (
                <div className="border-t pt-5">
                  <Button type="button" variant="ghost" onClick={() => goTo(2)}>
                    이전
                  </Button>
                </div>
              )}
            </form>

            <aside className="border-t bg-muted/30 p-6 lg:border-t-0 lg:border-l" aria-label="등록 정보">
              <h2 className="mb-4 text-[15px] font-bold">등록 정보</h2>
              <dl className="grid grid-cols-[84px_minmax(0,1fr)] gap-x-3 gap-y-2.5 text-sm">
                <Info label="평가 파일" value={file?.name} edit={step > 0 ? () => goTo(0) : undefined} />
                <Info label="고객사" value={company.trim()} edit={step > 1 ? () => goTo(1) : undefined} />
                <Info label="프로젝트" value={title.trim()} />
                <Info label="진단 대상" value={step > 0 ? level : ''} />
                <Info label="기간" value={step > 1 && period > 0 ? `${dot(start)} ~ ${dot(due)} (${period}일)` : ''} edit={step > 2 ? () => goTo(2) : undefined} />
                <Info
                  label="함께 넣을 것"
                  value={
                    prepared?.kind === 'scores' && prepared.rubric
                      ? `항목 ${prepared.rubric.items.length}개 · 대상자 ${prepared.people}명`
                      : prepared?.kind === 'rubric'
                        ? '평가표 (AI 초안)'
                        : ''
                  }
                />
                <Info label="등록 운영자" value={operator?.name} />
                <Info label="등록일" value={dot(now)} />
              </dl>
            </aside>
          </div>
        </Card>

        <Card className="gap-0 py-0">
          <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3 border-b py-4">
            <CardTitle className="text-lg">최근 고객사</CardTitle>
            {companies.length > 0 && (
              <div className="flex items-center gap-2">
                <Input
                  id="recent-search"
                  type="search"
                  className="h-9 w-52"
                  aria-label="고객사·프로젝트 찾기"
                  placeholder="고객사·프로젝트 찾기"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
                {!q && companies.length > RECENT_LIMIT && (
                  <Button variant="ghost" size="sm" className="font-semibold text-primary hover:text-primary" onClick={() => setShowAll((v) => !v)}>
                    {showAll ? `최근 ${RECENT_LIMIT}곳만` : `전체 ${companies.length}곳 보기`}
                  </Button>
                )}
              </div>
            )}
          </CardHeader>
          <CardContent className="px-0">
            {recent.length ? (
              <ul className="divide-y">
                {recent.map((c) => {
                  const own = projects.filter((p) => p.companyId === c.id)
                  return (
                    <li key={c.id} className="grid gap-3 px-6 py-5">
                      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
                        <b className="text-lg font-bold">{c.name}</b>
                        <span className="text-sm text-muted-foreground">
                          등록 운영자 <b className="font-medium text-foreground">{c.createdBy ?? '–'}</b> · 등록일{' '}
                          <b className="font-medium text-foreground tabular-nums">{dot(c.createdAt)}</b>
                        </span>
                      </div>
                      {own.length ? (
                        <ul className="grid gap-2">
                          {own.map((p) => {
                            const status = projectStatus(p)
                            const at = STATUS_ORDER.indexOf(status)
                            const badge = dueBadge(p.dueDate, now)
                            const next = NEXT_ROUTE[status]
                            return (
                              <li key={p.id} className="grid gap-3 rounded-[10px] border bg-background px-4 py-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
                                <div className="grid min-w-0 gap-1.5">
                                  <button
                                    type="button"
                                    className="truncate text-left text-[15px] font-semibold underline-offset-4 hover:text-primary hover:underline"
                                    onClick={() => open(p.id)}
                                  >
                                    {p.title}
                                  </button>
                                  <span className="text-sm text-muted-foreground tabular-nums">
                                    {p.startDate || p.dueDate ? `${short(p.startDate) || '?'} ~ ${short(p.dueDate) || '?'}` : '기간 미정'}
                                    {badge && <b className={cn('ml-1.5 font-semibold', badge.tone === 'over' ? 'text-destructive' : badge.tone === 'soon' ? 'text-[var(--color-level-mid)]' : 'text-foreground')}>{badge.text}</b>}
                                    {p.createdBy && ` · ${p.createdBy}`}
                                  </span>
                                  <StageProgress at={at} />
                                </div>
                                <div className="flex flex-wrap gap-2 justify-self-start sm:justify-self-end">
                                  <Button variant="ghost" size="sm" onClick={() => setEditing(p)}>
                                    정보 고치기
                                  </Button>
                                  <Button variant="outline" size="sm" onClick={() => open(p.id, next.to)}>
                                    {next.label}
                                    <ArrowRight className="size-4" aria-hidden="true" />
                                  </Button>
                                </div>
                              </li>
                            )
                          })}
                        </ul>
                      ) : (
                        <span className="text-[15px] text-muted-foreground">프로젝트 없음</span>
                      )}
                    </li>
                  )
                })}
              </ul>
            ) : (
              <p className="px-6 py-10 text-center text-[15px] text-muted-foreground">
                {q ? `"${q}"에 맞는 고객사·프로젝트가 없어요.` : '아직 등록한 고객사가 없어요. 위에서 새 프로젝트를 등록하세요.'}
              </p>
            )}
          </CardContent>
        </Card>
      </main>
      {editing && <ProjectInfoDialog key={editing.id} project={editing} open onOpenChange={(v) => !v && setEditing(null)} />}
    </div>
  )
}

function Field({ id, label, hint, children }: { id: string; label: string; hint?: string; children: ReactNode }) {
  return (
    <div className="grid gap-2">
      <Label htmlFor={id} className="text-[15px]">
        {label}
      </Label>
      {children}
      {hint && <span className="text-sm text-muted-foreground">{hint}</span>}
    </div>
  )
}

function Info({ label, value, edit }: { label: string; value?: string; edit?: () => void }) {
  return (
    <>
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="flex min-w-0 items-start justify-between gap-2">
        <span className={cn('min-w-0 font-medium break-all', !value && 'font-normal text-muted-foreground')}>{value || '–'}</span>
        {edit && (
          <button type="button" className="shrink-0 text-xs font-semibold text-primary underline-offset-4 hover:underline" onClick={edit}>
            고치기
          </button>
        )}
      </dd>
    </>
  )
}
