import { useState } from 'react'
import { Button } from './button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from './dialog'
import { Input } from './input'
import { Label } from './label'
import DateField from './DateField'
import { useStore } from '../../store/context'
import type { EvaluationProject, TargetLevel } from '../../types/domain'

// 등록한 뒤 프로젝트 정보 고치기: 고객사 이름 · 프로젝트 이름 · 진단 대상 · 시작일 · 마감일.
// 고객사 이름을 바꾸면 그 고객사의 모든 프로젝트에 함께 바뀐다(고객사는 하나).
export default function ProjectInfoDialog({ project, open, onOpenChange }: { project: EvaluationProject; open: boolean; onOpenChange: (v: boolean) => void }) {
  const { companies, renameCompany, patchProject } = useStore()
  const company = companies.find((c) => c.id === project.companyId)
  const [name, setName] = useState(company?.name ?? '')
  const [title, setTitle] = useState(project.title)
  const [level, setLevel] = useState<TargetLevel>(project.targetLevel)
  const [start, setStart] = useState(project.startDate ?? '')
  const [due, setDue] = useState(project.dueDate ?? '')
  const [error, setError] = useState('')

  function save() {
    if (!name.trim() || !title.trim()) return setError('고객사와 프로젝트 이름을 비울 수 없어요.')
    if (start && due && due < start) return setError('마감일이 시작일보다 앞이에요.')
    if (company && name.trim() !== company.name) renameCompany(company.id, name.trim())
    patchProject(project.id, () => ({ title: title.trim(), targetLevel: level, startDate: start || undefined, dueDate: due || undefined }))
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>프로젝트 정보 고치기</DialogTitle>
          <DialogDescription>
            등록 운영자 {project.createdBy ?? '–'} · 등록일 {project.createdAt.replaceAll('-', '.')}
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-4">
          <div className="grid gap-2">
            <Label htmlFor="pi-company">고객사</Label>
            <Input id="pi-company" value={name} onChange={(e) => setName(e.target.value)} />
            <span className="text-sm text-muted-foreground">이 고객사의 다른 프로젝트에도 함께 바뀌어요.</span>
          </div>
          <div className="grid gap-2">
            <Label htmlFor="pi-title">프로젝트 이름</Label>
            <Input id="pi-title" value={title} onChange={(e) => setTitle(e.target.value)} />
          </div>
          <fieldset className="grid gap-2">
            <legend className="mb-2 text-sm font-medium">진단 대상</legend>
            <div className="flex gap-2">
              {(['팀장급', '임원급'] as const).map((l) => (
                <Button key={l} type="button" variant={level === l ? 'default' : 'outline'} aria-pressed={level === l} onClick={() => setLevel(l)}>
                  {l}
                </Button>
              ))}
            </div>
          </fieldset>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="grid gap-2">
              <Label htmlFor="pi-start">시작일</Label>
              <DateField id="pi-start" label="시작일" value={start} onChange={setStart} />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="pi-due">마감일</Label>
              <DateField id="pi-due" label="마감일" value={due} min={start || undefined} onChange={setDue} />
            </div>
          </div>
          {error && <p className="text-sm font-medium text-destructive">{error}</p>}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            취소
          </Button>
          <Button onClick={save}>저장</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
