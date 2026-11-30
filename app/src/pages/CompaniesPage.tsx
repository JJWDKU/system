import { useState, type FormEvent } from 'react'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardAction, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { useAsk } from '../components/ui/useAsk'
import FileImport from '../components/ui/FileImport'
import PageHead from '../components/ui/PageHead'
import { COMPANY_FILE_ACCEPT, registerFiles, type RegisterResult } from '../lib/companyFromFile'
import { projectStatus, useStore } from '../store/context'
import type { TargetLevel } from '../types/domain'

export default function CompaniesPage() {
  const { companies, projects, activeProjectId, addCompany, renameCompany, removeCompany, addProject, removeProject, selectProject, patchProject } = useStore()
  const [name, setName] = useState('')
  const [added, setAdded] = useState<RegisterResult[]>([])
  const [renaming, setRenaming] = useState<{ id: string; name: string } | null>(null)
  const [askDialog, ask] = useAsk()

  async function onRemoveCompany(id: string, name: string, count: number) {
    const ok = await ask({
      title: '고객사 삭제',
      message: (
        <p>
          <b>{name}</b>와 이 고객사의 평가 프로젝트 {count}개(기준·점수·코멘트·자기개발 가이드)를 모두 삭제합니다. 되돌릴 수 없습니다.
        </p>
      ),
      actions: [{ label: '고객사 삭제', value: true, tone: 'danger' }],
    })
    if (ok) removeCompany(id)
  }

  async function onRemoveProject(id: string, title: string) {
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

  // 평가 파일을 넣으면 고객사·프로젝트를 만든다. 같은 이름의 고객사가 있으면 그 아래에 프로젝트만 더한다.
  async function onFiles(files: File[]) {
    setAdded(await registerFiles(files, companies, addCompany, addProject))
  }

  function onAddCompany(e: FormEvent) {
    e.preventDefault()
    const n = name.trim()
    if (!n) return
    addCompany(n)
    setName('')
  }

  return (
    <div className="grid gap-6 [&>*]:min-w-0">
      {askDialog}
      <PageHead
        title="고객사 관리"
        description="고객사별로 평가 프로젝트를 만듭니다. 평가 기준·점수·피드백은 프로젝트마다 따로 저장되어 다른 고객사와 섞이지 않습니다."
      />

      <FileImport
        title="평가 파일 넣기"
        description={
          <>
            평가 결과 엑셀·평가표 파일을 넣으면 <b className="text-foreground">고객사와 평가 프로젝트가 바로 만들어집니다.</b> 파일 안의 "고객사·회사명" 칸을 먼저
            보고, 없으면 파일 이름에서 찾습니다. (예: <code className="rounded bg-muted px-1">(주)한빛전자_2026 하반기 팀장 역량진단.xlsx</code>) 파일은 이 브라우저
            안에서만 읽습니다.
          </>
        }
        buttonLabel="파일 선택"
        accept={COMPANY_FILE_ACCEPT}
        multiple
        onFiles={onFiles}
      >
        {added.length > 0 && (
          <ul className="grid gap-2">
            {added.map((a, i) => (
              <li key={i}>
                {a.error ? (
                  <Alert variant="destructive">
                    <AlertDescription>
                      <span>
                        <b>{a.file}</b>: {a.error} 파일 이름 앞에 고객사 이름을 붙여 다시 넣거나, 아래 "직접 입력"을 쓰세요.
                      </span>
                    </AlertDescription>
                  </Alert>
                ) : (
                  <Alert>
                    <AlertDescription className="flex flex-wrap items-center justify-between gap-2">
                      <span>
                        <b className="text-foreground">{a.company}</b> {a.isNewCompany ? '고객사를 등록하고' : '고객사에'} 「{a.project}」 프로젝트를 만들었습니다.
                        <span className="text-xs text-muted-foreground">
                          {' '}
                          ({a.source === 'content' ? '파일 안의 고객사 칸' : '파일 이름'}에서 찾음 · {a.file})
                        </span>
                      </span>
                      {a.companyId && (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => setRenaming({ id: a.companyId!, name: companies.find((c) => c.id === a.companyId)?.name ?? a.company ?? '' })}
                        >
                          이름 고치기
                        </Button>
                      )}
                    </AlertDescription>
                  </Alert>
                )}
              </li>
            ))}
          </ul>
        )}
      </FileImport>

      <details className="rounded-lg border bg-card px-5 py-3">
        <summary className="cursor-pointer text-sm font-semibold text-muted-foreground">파일 없이 직접 입력</summary>
        <form className="mt-3 flex gap-2" onSubmit={onAddCompany}>
          <Input id="new-company" aria-label="고객사 이름" placeholder="고객사 이름" value={name} onChange={(e) => setName(e.target.value)} />
          <Button variant="outline" type="submit">
            고객사 등록
          </Button>
        </form>
      </details>

      {!companies.length && (
        <Card>
          <CardContent>
            <p className="text-muted-foreground">등록된 고객사가 없습니다. 위에 평가 파일을 넣으면 고객사가 나타납니다.</p>
          </CardContent>
        </Card>
      )}

      {companies.map((c) => {
        const list = projects.filter((p) => p.companyId === c.id)
        return (
          <Card key={c.id} className="gap-0 py-0">
            <CardHeader className="border-b py-4">
              {renaming?.id === c.id ? (
                <form
                  className="flex gap-2"
                  onSubmit={(e) => {
                    e.preventDefault()
                    const n = renaming.name.trim()
                    if (n) renameCompany(c.id, n)
                    setRenaming(null)
                    setAdded((list) => list.map((a) => (a.companyId === c.id && n ? { ...a, company: n } : a)))
                  }}
                >
                  <Input
                    id={`rename-${c.id}`}
                    aria-label="고객사 이름"
                    autoFocus
                    className="h-8"
                    value={renaming.name}
                    onChange={(e) => setRenaming({ id: c.id, name: e.target.value })}
                  />
                  <Button size="sm" type="submit">
                    저장
                  </Button>
                  <Button size="sm" variant="outline" type="button" onClick={() => setRenaming(null)}>
                    취소
                  </Button>
                </form>
              ) : (
                <CardTitle className="flex items-center gap-2 text-lg">
                  {c.name}
                  <Button variant="link" size="sm" className="h-auto px-0 text-xs" onClick={() => setRenaming({ id: c.id, name: c.name })}>
                    이름 고치기
                  </Button>
                </CardTitle>
              )}
              <CardAction className="flex items-center gap-3">
                <span className="text-sm text-muted-foreground">
                  등록 {c.createdAt} · 프로젝트 {list.length}개
                </span>
                <Button variant="ghost" size="sm" className="text-destructive hover:text-destructive" onClick={() => onRemoveCompany(c.id, c.name, list.length)}>
                  고객사 삭제
                </Button>
              </CardAction>
            </CardHeader>

            <CardContent className="grid gap-4 px-0 pb-5">
              {list.length > 0 && (
                <Table>
                  <TableHeader className="bg-muted/50">
                    <TableRow>
                      <TableHead className="pl-6">평가 프로젝트</TableHead>
                      <TableHead>진단 대상</TableHead>
                      <TableHead>진행 단계</TableHead>
                      <TableHead>만든 날짜</TableHead>
                      <TableHead>마감일</TableHead>
                      <TableHead className="pr-6" />
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {list.map((p) => (
                      <TableRow key={p.id}>
                        <TableCell className="pl-6 font-semibold">{p.title}</TableCell>
                        <TableCell>{p.targetLevel}</TableCell>
                        <TableCell>
                          <Badge variant="secondary">{projectStatus(p)}</Badge>
                        </TableCell>
                        <TableCell className="tabular-nums">{p.createdAt}</TableCell>
                        <TableCell>
                          <Input
                            type="date"
                            id={`company-due-${p.id}`}
                            className="h-8 w-36"
                            aria-label={`${p.title} 마감일`}
                            value={p.dueDate ?? ''}
                            onChange={(e) => patchProject(p.id, () => ({ dueDate: e.target.value || undefined }))}
                          />
                        </TableCell>
                        <TableCell className="pr-6">
                          <div className="flex justify-end gap-1">
                            <Button variant="outline" size="sm" disabled={p.id === activeProjectId} onClick={() => selectProject(p.id)}>
                              {p.id === activeProjectId ? '작업 중' : '이 프로젝트로 작업'}
                            </Button>
                            <Button variant="ghost" size="sm" className="text-destructive hover:text-destructive" onClick={() => onRemoveProject(p.id, p.title)}>
                              삭제
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}

              <div className="px-6">
                <NewProjectForm onAdd={(title, level) => addProject(c.id, title, level)} />
              </div>
            </CardContent>
          </Card>
        )
      })}
    </div>
  )
}

function NewProjectForm({ onAdd }: { onAdd: (title: string, level: TargetLevel) => void }) {
  const [title, setTitle] = useState('')
  const [level, setLevel] = useState<TargetLevel>('팀장급')

  function onSubmit(e: FormEvent) {
    e.preventDefault()
    const t = title.trim()
    if (!t) return
    onAdd(t, level)
    setTitle('')
  }

  return (
    <form className="flex flex-wrap gap-2" onSubmit={onSubmit}>
      <Input
        className="min-w-60 flex-1"
        aria-label="평가 프로젝트 이름"
        placeholder="새 평가 프로젝트 이름 (예: 2026 하반기 팀장 역량진단)"
        value={title}
        onChange={(e) => setTitle(e.target.value)}
      />
      <Select value={level} onValueChange={(v) => setLevel(v as TargetLevel)}>
        <SelectTrigger className="w-48" aria-label="진단 대상">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="팀장급">팀장급 (부하육성)</SelectItem>
          <SelectItem value="임원급">임원급 (인재육성)</SelectItem>
        </SelectContent>
      </Select>
      <Button variant="outline" type="submit">
        프로젝트 만들기
      </Button>
    </form>
  )
}
