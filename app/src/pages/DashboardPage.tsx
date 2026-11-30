import { useState } from 'react'
import { useNavigate } from 'react-router'
import { ArrowRight, Circle, Pencil, Plus, Trash2 } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardAction, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Progress as Bar } from '@/components/ui/progress'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { LAST_PAGE, labelOf, type LastPage } from '../components/layout/menu'
import DateField from '../components/ui/DateField'
import ProjectInfoDialog from '../components/ui/ProjectInfoDialog'
import StageProgress from '../components/ui/StageProgress'
import { useAsk } from '../components/ui/useAsk'
import { download, toCsv } from '../lib/download'
import { today } from '../lib/ids'
import { allTasks, checklist, dueBadge, projectLoad, type TaskLevel } from '../lib/workload'
import { useAuth } from '../store/authContext'
import { NEXT_ROUTE, STATUS_ORDER, projectStatus, useStore } from '../store/context'
import type { EvaluationProject } from '../types/domain'
import { useOpenStart } from '../store/startContext'

// 대시보드. 인사 담당자가 들어오자마자 "오늘 무엇을 먼저 할지" 보게 한다.
// 위: 오늘 처리할 일 건수와 다음에 할 일 한 줄. 화면은 Tailwind + shadcn/ui.
// 가운데: 왼쪽 처리할 일(건수 탭) · 오른쪽 이어서 하기, 지금 프로젝트(기간 · 진행 단계 · 마감 전 확인 건수)
// 새 프로젝트는 시작 화면에서 만든다(위 "새 프로젝트" 버튼). 같은 할 일을 두 번 보여 주지 않는다.
// 전체 프로젝트 표는 처리할 일 아래(왼쪽 칸)에 둔다. 할 일이 적어도 빈 공간이 생기지 않게 (정지원 요청)
// 숫자 카드·도넛 차트 대신 목록과 표로 보여 준다. (참고: Odoo 평가 목록, GitHub 이슈 목록, KRDS)
type Filter = 'all' | Exclude<TaskLevel, 'done'>

const FILTERS: { id: Filter; label: string }[] = [
  { id: 'all', label: '전체' },
  { id: 'block', label: '확정 막힘' },
  { id: 'review', label: '검토 대기' },
  { id: 'todo', label: '입력 필요' },
]

const LEVEL_LABEL: Record<TaskLevel, string> = { block: '확정 막힘', review: '검토 대기', todo: '입력 필요', done: '완료' }

function readLast(operatorId: string): LastPage | null {
  try {
    return JSON.parse(localStorage.getItem(LAST_PAGE(operatorId)) ?? 'null') as LastPage | null
  } catch {
    return null
  }
}

const todayLabel = new Intl.DateTimeFormat('ko-KR', { year: 'numeric', month: 'long', day: 'numeric', weekday: 'long' }).format(new Date())

export default function DashboardPage() {
  const { companies, projects, activeProject, activeCompany, selectProject, removeProject, patchProject } = useStore()
  const openStart = useOpenStart()
  const [editing, setEditing] = useState<EvaluationProject | null>(null)
  const { operator } = useAuth()
  const navigate = useNavigate()
  const [filter, setFilter] = useState<Filter>('all')
  const [search, setSearch] = useState('')
  const [companyFilter, setCompanyFilter] = useState('')
  const now = today()
  const [askDialog, ask] = useAsk()

  const companyName = (id: string) => companies.find((c) => c.id === id)?.name ?? '-'
  const projectById = (id: string) => projects.find((p) => p.id === id)
  const loads = new Map(projects.map((p) => [p.id, projectLoad(p)]))
  const tasks = allTasks(projects)
  const open = tasks.filter((t) => t.level !== 'done')
  const doneTasks = tasks.filter((t) => t.level === 'done')
  const shown = filter === 'all' ? open : open.filter((t) => t.level === filter)
  const countOf = (f: Filter) => (f === 'all' ? open.length : open.filter((t) => t.level === f).length)
  const blocked = open.filter((t) => t.level === 'block').reduce((n, t) => n + t.count, 0)
  const last = operator ? readLast(operator.id) : null
  const lastProject = last?.projectId ? projectById(last.projectId) : undefined
  const lastLabel = last ? labelOf(last.path) : ''
  const checks = activeProject ? checklist(activeProject) : []
  const q = search.trim()
  const listed = projects.filter((p) => (!companyFilter || p.companyId === companyFilter) && (!q || `${companyName(p.companyId)} ${p.title}`.includes(q)))
  const editedLabel = (at?: number) =>
    at ? new Intl.DateTimeFormat('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }).format(at) : '–'

  // 전체 프로젝트 표를 CSV로 (보상·승진 심의, 주간 보고용)
  function exportCsv() {
    download(
      `평가프로젝트_${now}.csv`,
      toCsv([
        ['고객사', '평가 프로젝트', '진단 대상', '마감일', '대상자', '점수 입력 완료', '코멘트 확정 완료', '진행 단계', '마지막 수정', '수정한 운영자'],
        ...listed.map((p) => {
          const l = loads.get(p.id)!
          return [
            companyName(p.companyId),
            p.title,
            p.targetLevel,
            p.dueDate ?? '',
            l.people,
            l.peopleScored,
            l.peopleConfirmed,
            projectStatus(p),
            editedLabel(p.updatedAt),
            p.updatedBy ?? '',
          ]
        }),
      ]),
    )
  }

  const go = (projectId: string, to: string) => {
    selectProject(projectId)
    navigate(to)
  }

  async function onRemove(id: string, title: string) {
    const ok = await ask({
      title: '평가 프로젝트 삭제',
      message: (
        <p>
          <b>{title}</b>의 기준·점수·코멘트·자기개발 가이드를 모두 삭제합니다. 되돌릴 수 없습니다.
        </p>
      ),
      actions: [{ label: '프로젝트 삭제', value: true, tone: 'danger' }],
    })
    if (ok) removeProject(id)
  }

  // 처리할 일 분류 색 (상태 색은 tokens.css 그대로)
  const LEVEL_STYLE: Record<TaskLevel, string> = {
    block: 'border-l-[var(--color-level-low)] [&_[data-level]]:text-[var(--color-level-low)]',
    review: 'border-l-primary [&_[data-level]]:text-primary',
    todo: 'border-l-border [&_[data-level]]:text-muted-foreground',
    done: 'border-l-[var(--color-level-good)]',
  }
  const ALL_COMPANIES = '__all'

  return (
    <div className="grid gap-6 [&>*]:min-w-0">
      {askDialog}
      {editing && <ProjectInfoDialog key={editing.id} project={editing} open onOpenChange={(v) => !v && setEditing(null)} />}

      <header className="flex flex-wrap items-end justify-between gap-4 border-b pb-5">
        <div className="grid gap-1">
          <p className="text-sm font-medium text-muted-foreground">
            {todayLabel} · {operator?.name} 작업 공간
          </p>
          <h1 className="text-3xl font-bold tracking-tight">
            오늘 처리할 일 <span className="text-primary tabular-nums">{open.length}</span>건
          </h1>
          <p className="text-muted-foreground">
            {!projects.length
              ? '"새 프로젝트"에서 평가 파일을 넣으면 고객사와 첫 프로젝트가 만들어집니다.'
              : blocked
                ? `근거가 없어 확정할 수 없는 코멘트 ${blocked}건을 먼저 확인하세요.`
                : open.length
                  ? '목록 위에서부터 차례로 처리하면 됩니다.'
                  : '모든 프로젝트의 할 일을 마쳤습니다.'}
          </p>
        </div>
        <Button size="lg" onClick={openStart}>
          <Plus className="size-4" aria-hidden="true" />
          새 프로젝트
        </Button>
      </header>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.75fr)_minmax(320px,1fr)]">
        <div className="grid min-w-0 gap-6">

          <Card className="gap-0 py-0">
            <CardHeader className="border-b py-4">
              <CardTitle className="whitespace-nowrap">처리할 일</CardTitle>
              <CardAction>
                <div className="flex flex-wrap gap-1" role="tablist" aria-label="처리할 일 거르기">
                  {FILTERS.map((f) => (
                    <Button
                      key={f.id}
                      type="button"
                      role="tab"
                      size="sm"
                      variant={filter === f.id ? 'default' : 'ghost'}
                      aria-selected={filter === f.id}
                      onClick={() => setFilter(f.id)}
                    >
                      {f.label}
                      <span className={cn('tabular-nums', filter !== f.id && f.id === 'block' && countOf('block') > 0 && 'text-[var(--color-level-low)]')}>{countOf(f.id)}</span>
                    </Button>
                  ))}
                </div>
              </CardAction>
            </CardHeader>
            <CardContent className="max-h-[520px] overflow-y-auto px-0">
              {shown.length ? (
                <ul>
                  {shown.map((t, i) => {
                    const p = projectById(t.projectId)
                    return (
                      <li key={`${t.projectId}-${t.label}-${i}`}>
                        <button
                          type="button"
                          className={cn(
                            'grid w-full grid-cols-[72px_minmax(0,1fr)_auto_64px_auto] items-center gap-4 border-b border-l-[3px] px-5 py-3 text-left transition-colors hover:bg-muted/60',
                            LEVEL_STYLE[t.level],
                          )}
                          onClick={() => go(t.projectId, t.to)}
                        >
                          <span data-level className="text-xs font-semibold">
                            {LEVEL_LABEL[t.level]}
                          </span>
                          <span className="grid min-w-0">
                            <b className="font-semibold">{t.label}</b>
                            <span className="truncate text-sm text-muted-foreground">{p ? `${companyName(p.companyId)} · ${p.title}` : ''}</span>
                          </span>
                          <span className="text-lg font-semibold tabular-nums">{t.count ? `${t.count}건` : ''}</span>
                          <span className="text-center">
                            <DueBadge due={t.dueDate} today={now} />
                          </span>
                          <ArrowRight className="size-4 text-muted-foreground" aria-hidden="true" />
                        </button>
                      </li>
                    )
                  })}
                </ul>
              ) : projects.length ? (
                <p className="px-6 py-8 text-muted-foreground">{filter === 'all' ? '남은 할 일이 없습니다.' : '이 분류의 할 일이 없습니다.'}</p>
              ) : (
                <ol className="grid gap-4 px-6 py-6">
                  {[
                    ['평가 파일 넣기', '위 "평가 파일 넣기"에 고객사 이름이 들어간 평가 파일을 넣습니다.'],
                    ['평가 기준 만들기', '평가표(PDF·Word)를 올리거나 항목을 직접 입력합니다.'],
                    ['평가 데이터 올리기', '채점 엑셀을 가져오면 할 일이 이 목록에 차례로 나타납니다.'],
                  ].map(([t, d]) => (
                    <li key={t} className="flex gap-3">
                      <Circle className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
                      <span className="grid">
                        <b className="font-semibold">{t}</b>
                        <span className="text-sm text-muted-foreground">{d}</span>
                      </span>
                    </li>
                  ))}
                </ol>
              )}
            </CardContent>
            {doneTasks.length > 0 && (
              <p className="border-t bg-muted/50 px-6 py-3 text-sm text-muted-foreground">
                보고서를 받을 수 있는 프로젝트 {doneTasks.length}개:{' '}
                {doneTasks.map((t, i) => (
                  <span key={t.projectId}>
                    {i > 0 && ', '}
                    <button type="button" className="font-medium text-primary underline-offset-4 hover:underline" onClick={() => go(t.projectId, '/reports')}>
                      {projectById(t.projectId)?.title}
                    </button>
                  </span>
                ))}
              </p>
            )}
          </Card>

        <Card className="min-w-0 gap-0 py-0">
          <CardHeader className="border-b py-4">
            <CardTitle>
              전체 프로젝트 <span className="text-primary tabular-nums">{listed.length}</span>
            </CardTitle>
            <CardAction>
              <div className="flex flex-wrap items-center gap-2">
                <Input
                  id="dash-search"
                  type="search"
                  className="h-8 w-48"
                  aria-label="프로젝트 검색"
                  placeholder="고객사·프로젝트 검색"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
                <Select value={companyFilter || ALL_COMPANIES} onValueChange={(v) => setCompanyFilter(v === ALL_COMPANIES ? '' : v)}>
                  <SelectTrigger size="sm" className="w-36" aria-label="고객사로 거르기">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={ALL_COMPANIES}>모든 고객사</SelectItem>
                    {companies.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Button variant="outline" size="sm" disabled={!listed.length} onClick={exportCsv}>
                  CSV로 내보내기
                </Button>
              </div>
            </CardAction>
          </CardHeader>
          <CardContent className="px-0">
            {listed.length ? (
              <Table>
                <TableHeader className="bg-muted/50">
                  <TableRow>
                    <TableHead className="pl-4">고객사 · 평가 프로젝트</TableHead>
                    <TableHead>마감일</TableHead>
                    <TableHead>진행</TableHead>
                    <TableHead>마지막 수정</TableHead>
                    <TableHead className="pr-4" />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {listed.map((p) => {
                    const status = projectStatus(p)
                    const load = loads.get(p.id)!
                    return (
                      <TableRow key={p.id}>
                        <TableCell className="pl-4">
                          <span className="block text-sm text-muted-foreground">
                            {companyName(p.companyId)} · {p.targetLevel}
                          </span>
                          <span className="inline-flex items-center gap-1 font-semibold">
                            {p.title}
                            <Button variant="ghost" size="icon" className="size-7 text-muted-foreground" aria-label={`${p.title} 정보 고치기`} title="정보 고치기" onClick={() => setEditing(p)}>
                              <Pencil className="size-3.5" aria-hidden="true" />
                            </Button>
                          </span>
                        </TableCell>
                        <TableCell>
                          <div className="grid justify-items-start gap-1">
                            <DateField
                              compact
                              id={`due-${p.id}`}
                              className="w-28"
                              label={`${p.title} 마감일`}
                              value={p.dueDate ?? ''}
                              onChange={(v) => patchProject(p.id, () => ({ dueDate: v || undefined }))}
                            />
                            <DueBadge due={p.dueDate} today={now} />
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="grid gap-1.5">
                            <Badge className="justify-self-start" variant={status === '리포트 완료' ? 'default' : 'secondary'}>
                              {status}
                            </Badge>
                            <Progress label="점수" done={load.peopleScored} total={load.people} />
                            <Progress label="확정" done={load.peopleConfirmed} total={load.people} />
                          </div>
                        </TableCell>
                        <TableCell className="text-sm">
                          <span className="block tabular-nums">{editedLabel(p.updatedAt)}</span>
                          {p.updatedBy && <span className="block text-muted-foreground">{p.updatedBy}</span>}
                        </TableCell>
                        <TableCell className="pr-4">
                          <div className="flex justify-end gap-1">
                            <Button variant="outline" size="sm" onClick={() => go(p.id, NEXT_ROUTE[status].to)}>
                              {NEXT_ROUTE[status].label}
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="size-8 text-destructive hover:text-destructive"
                              aria-label={`${p.title} 삭제`}
                              title="삭제"
                              onClick={() => onRemove(p.id, p.title)}
                            >
                              <Trash2 className="size-4" aria-hidden="true" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    )
                  })}
                </TableBody>
              </Table>
            ) : (
              <p className="px-6 py-8 text-muted-foreground">
                {projects.length ? '찾는 조건에 맞는 프로젝트가 없습니다.' : '등록된 프로젝트가 없습니다. "새 프로젝트"에서 등록하면 여기에 나타납니다.'}
              </p>
            )}
          </CardContent>
        </Card>
        </div>

        <aside className="grid min-w-0 gap-6">
          <Card>
            <CardHeader>
              <CardTitle>이어서 하기</CardTitle>
            </CardHeader>
            <CardContent>
              {last && lastLabel && (!last.projectId || lastProject) ? (
                <button
                  type="button"
                  className="group grid w-full gap-0.5 text-left"
                  onClick={() => (lastProject ? go(lastProject.id, last.path) : navigate(last.path))}
                >
                  <span className="flex items-center gap-1 text-lg font-semibold text-primary">
                    {lastLabel}
                    <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                  </span>
                  <span className="text-sm text-muted-foreground">{lastProject ? `${companyName(lastProject.companyId)} · ${lastProject.title}` : '마지막으로 연 화면'}</span>
                </button>
              ) : (
                <p className="text-sm text-muted-foreground">마지막으로 작업한 화면이 여기에 나타납니다.</p>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>지금 프로젝트</CardTitle>
              {activeProject && (
                <CardAction>
                  <DueBadge due={activeProject.dueDate} today={now} />
                </CardAction>
              )}
            </CardHeader>
            <CardContent>
              {activeProject ? (
                <div className="grid gap-3">
                  <p className="text-sm text-muted-foreground">
                    {activeCompany?.name} · <b className="font-semibold text-foreground">{activeProject.title}</b>
                  </p>
                  <p className="text-sm tabular-nums">
                    기간 {activeProject.startDate ? activeProject.startDate.replaceAll('-', '.') : '?'} ~ {activeProject.dueDate ? activeProject.dueDate.replaceAll('-', '.') : '?'}
                    {activeProject.createdBy && <span className="text-muted-foreground"> · 등록 {activeProject.createdBy}</span>}
                  </p>
                  <StageProgress at={STATUS_ORDER.indexOf(projectStatus(activeProject))} />
                  <p className="text-sm">
                    마감 전 확인 <b className="font-semibold tabular-nums">{checks.filter((c) => c.ok).length}/{checks.length}</b> 완료
                    {checks.some((c) => !c.ok) && <span className="text-muted-foreground"> · 남은 일은 왼쪽 "처리할 일"에 있어요</span>}
                  </p>
                  <div>
                    <Button variant="ghost" size="sm" className="px-0 font-semibold text-primary hover:text-primary" onClick={() => setEditing(activeProject)}>
                      정보 고치기
                    </Button>
                  </div>
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">위쪽 "평가 프로젝트"에서 프로젝트를 고르면 기간과 진행 단계가 나타납니다.</p>
              )}
            </CardContent>
          </Card>
        </aside>
      </div>
    </div>
  )
}

/** 마감 D-day 표시 (지남 = 빨강, 3일 이내 = 주황) */
function DueBadge({ due, today }: { due?: string; today: string }) {
  const b = dueBadge(due, today)
  if (!b) return null
  const tone = {
    over: 'border-transparent bg-[var(--color-level-low)] text-white',
    soon: 'border-transparent bg-[var(--color-level-mid-soft)] text-[var(--color-level-mid)]',
    ok: 'text-muted-foreground',
  }[b.tone]
  return (
    <Badge variant="outline" className={cn('tabular-nums', tone)}>
      {b.text}
    </Badge>
  )
}

/** 완료 인원 막대: 점수 n/m명 */
function Progress({ label, done, total }: { label: string; done: number; total: number }) {
  if (!total) return <span className="text-sm text-muted-foreground">{label} –</span>
  return (
    <div className="flex items-center gap-2" aria-label={`${label}: ${total}명 중 ${done}명 완료`}>
      <span className="w-7 text-xs text-muted-foreground">{label}</span>
      <Bar value={(done / total) * 100} className="h-1.5 w-16" />
      <span className="text-xs tabular-nums">
        {done}/{total}명
      </span>
    </div>
  )
}
