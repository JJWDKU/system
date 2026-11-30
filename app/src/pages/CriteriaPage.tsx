import { useEffect, useRef, useState, type DragEvent } from 'react'
import { useLocation } from 'react-router'
import { api } from '../api/client'
import { useAsk } from '../components/ui/useAsk'
import NoProject from '../components/ui/NoProject'
import PageHead from '../components/ui/PageHead'
import { takePendingRubricFile } from '../lib/handoff'
import { uid } from '../lib/ids'
import { useStore } from '../store/context'
import type { RubricDraft } from '../types/api'
import type { Rubric, RubricItem } from '../types/domain'

// 평가 기준(평가표). 도윤 브랜치 src/tabs/RubricTab.jsx에서 옮김. 역량 Pool 선택은 팀 결정으로 뺐다.
const ACCEPT = '.pdf,.docx'
const MAX_MB = 10

function checkFile(file: File): string {
  if (!/\.(pdf|docx)$/i.test(file.name)) return 'PDF 또는 Word(.docx) 파일만 올릴 수 있습니다. (.doc는 .docx로 저장해 주세요)'
  if (file.size > MAX_MB * 1024 * 1024) return `파일이 너무 큽니다. (최대 ${MAX_MB}MB)`
  return ''
}

type Upload =
  | { status: 'idle' }
  | { status: 'loading'; file: string }
  | { status: 'error'; file: string; message: string }
  | { status: 'draft'; file: string; draft: RubricDraft }

export default function CriteriaPage() {
  const { activeProject: project, activeCompany, patchActive, projects, companies } = useStore()
  const fileRef = useRef<HTMLInputElement>(null)
  const [up, setUp] = useState<Upload>({ status: 'idle' })
  // 기준 연결 확인의 "바로가기"로 오면 그 평가 항목을 표시하고 커서를 둔다.
  const location = useLocation()
  const focusItem = (location.state as { focusItem?: string } | null)?.focusItem ?? null
  useEffect(() => {
    if (!focusItem) return
    const t = window.setTimeout(() => {
      const el = document.getElementById(`item-${focusItem}`) as HTMLInputElement | null
      el?.scrollIntoView?.({ block: 'center', behavior: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
      el?.focus({ preventScroll: true })
    }, 0)
    return () => window.clearTimeout(t)
  }, [focusItem, location.key])
  const [over, setOver] = useState(false)
  const [askDialog, ask] = useAsk()
  const [copyFrom, setCopyFrom] = useState('')

  // 시작 화면에서 평가표 파일을 골랐으면 바로 AI 초안을 만든다 (lib/handoff.ts)
  const projectId = project?.id
  useEffect(() => {
    if (!projectId) return
    const f = takePendingRubricFile(projectId)
    if (!f) return
    void Promise.resolve()
      .then(() => {
        setUp({ status: 'loading', file: f.name })
        return api.extractRubric(f)
      })
      .then((draft) => setUp({ status: 'draft', file: f.name, draft }))
      .catch((e: Error) => setUp({ status: 'error', file: f.name, message: e.message }))
  }, [projectId])

  if (!project) return <NoProject title="평가 기준" />
  const { rubric } = project
  const total = rubric.items.reduce((a, it) => a + it.max, 0)

  const setRubric = (fn: (r: Rubric) => Rubric) => patchActive((p) => ({ rubric: fn(p.rubric) }))
  const setItem = <K extends keyof RubricItem>(id: string, key: K, val: RubricItem[K]) =>
    setRubric((r) => ({ ...r, items: r.items.map((it) => (it.id === id ? { ...it, [key]: val } : it)) }))

  // PDF·Word 업로드 → AI 초안 → 사람이 확인한 뒤 적용
  async function onFile(file: File | undefined) {
    if (!file) return
    const bad = checkFile(file)
    if (bad) {
      setUp({ status: 'error', file: file.name, message: bad })
      return
    }
    setUp({ status: 'loading', file: file.name })
    try {
      setUp({ status: 'draft', file: file.name, draft: await api.extractRubric(file) })
    } catch (e) {
      setUp({ status: 'error', file: file.name, message: (e as Error).message })
    }
    if (fileRef.current) fileRef.current.value = ''
  }

  async function applyDraft(draft: RubricDraft) {
    const n = project?.rows.length ?? 0
    if (
      n > 0 &&
      !(await ask({
        title: '평가 항목 바꾸기',
        message: (
          <p>
            이 프로젝트에는 평가 기록 {n}건이 있습니다. 평가 항목을 바꾸면 기존 점수는 새 항목과 연결되지 않아 <b>미입력</b>으로 표시됩니다.
          </p>
        ),
        actions: [{ label: '항목 바꾸기', value: true, tone: 'primary' }],
      }))
    )
      return
    setRubric((r) => ({ ...r, name: draft.rubric.name, items: draft.rubric.items.map((it) => ({ id: uid(), ...it })) }))
    setUp({ status: 'idle' })
  }

  // 다른 프로젝트의 평가 기준을 그대로 복사한다. (벤치마킹: roothr의 "지난 평가 기준 복사해 새 평가 만들기")
  const sources = projects.filter((p) => p.id !== project.id && p.rubric.items.length > 0)
  async function copyRubric() {
    const src = sources.find((p) => p.id === copyFrom)
    if (!src || !project) return
    const n = project.rows.length
    if (
      (n > 0 || project.rubric.items.length > 0) &&
      !(await ask({
        title: '평가 기준 복사',
        message: (
          <p>
            지금 평가표({project.rubric.items.length}개 항목)를 <b>{src.title}</b>의 평가표({src.rubric.items.length}개 항목)로 바꿉니다.
            {n > 0 && ' 기존 점수는 새 항목과 연결되지 않아 미입력으로 표시됩니다.'}
          </p>
        ),
        actions: [{ label: '복사해서 바꾸기', value: true, tone: 'primary' }],
      }))
    )
      return
    setRubric(() => ({ name: src.rubric.name, bei: src.rubric.bei, items: src.rubric.items.map((it) => ({ ...it, id: uid() })) }))
    setCopyFrom('')
  }

  const onDrop = (e: DragEvent) => {
    e.preventDefault()
    setOver(false)
    onFile(e.dataTransfer.files[0])
  }

  return (
    <div className="l-stack">
      {askDialog}
      <PageHead title="평가 기준" context={`${activeCompany?.name ?? ''} · ${project.title} (${project.targetLevel})`} />

      <section
        className={`c-card c-drop${over ? ' is-over' : ''}`}
        onDragOver={(e) => {
          e.preventDefault()
          setOver(true)
        }}
        onDragLeave={() => setOver(false)}
        onDrop={onDrop}
      >
        <h2 className="c-card__title">PDF · Word 평가표로 시작하기</h2>
        <p className="c-card__text">
          평가표(PDF 또는 .docx)를 올리면 AI가 역량·항목·배점을 읽어 초안을 만듭니다. 적용하기 전에 내용을 확인하고, 적용한 뒤에도 아래 표에서 고칠 수 있습니다.
          텍스트가 든 파일이어야 하며(스캔 이미지는 못 읽음), <b>파일 내용은 서버를 거쳐 외부 AI에 전달</b>됩니다. 이름이 든 문서는 익명화한 뒤 올려 주세요.
        </p>
        <div className="c-row">
          <button className="c-button c-button--primary" disabled={up.status === 'loading'} onClick={() => fileRef.current?.click()}>
            {up.status === 'loading' ? '읽는 중…' : '파일 선택 (.pdf, .docx)'}
          </button>
          <span className="u-muted u-small">또는 이 상자에 파일을 끌어다 놓기 (최대 {MAX_MB}MB)</span>
          <input ref={fileRef} type="file" accept={ACCEPT} hidden onChange={(e) => onFile(e.target.files?.[0])} />
        </div>
        {up.status === 'loading' && (
          <p className="c-alert c-alert--info" role="status">
            “{up.file}”에서 항목과 배점을 뽑고 있습니다. 수십 초 걸릴 수 있습니다.
          </p>
        )}
        {up.status === 'error' && (
          <p className="c-alert c-alert--error" role="alert">
            {up.message}
          </p>
        )}
        {up.status === 'draft' && (
          <div className="l-stack">
            <div className="c-row c-row--between">
              <b>AI 추출 초안 · {up.draft.rubric.name}</b>
              <span className="u-muted u-small">{up.file}</span>
            </div>
            <p className="u-small">
              항목 <b>{up.draft.itemCount}</b>개 · 배점 합계 <b>{up.draft.totalMax}</b>점 <span className="u-muted">(합계는 서버 코드가 계산)</span>
            </p>
            {up.draft.warnings.map((w) => (
              <p key={w} className="c-alert c-alert--warn">
                {w}
              </p>
            ))}
            <div className="c-table-wrap">
              <table className="c-table c-table--dense">
                <thead>
                  <tr>
                    <th>#</th>
                    <th>역량</th>
                    <th>평가 항목</th>
                    <th className="is-num">배점</th>
                  </tr>
                </thead>
                <tbody>
                  {up.draft.rubric.items.map((it, i) => (
                    <tr key={i}>
                      <td>{i + 1}</td>
                      <td>{it.competency}</td>
                      <td>{it.name}</td>
                      <td className="is-num">{it.max}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="c-row">
              <button className="c-button c-button--primary" onClick={() => applyDraft(up.draft)}>
                이 초안으로 평가표 채우기
              </button>
              <button className="c-button" onClick={() => setUp({ status: 'idle' })}>
                취소
              </button>
              <span className="u-muted u-small">원문과 다를 수 있으니 적용 전에 항목·배점을 확인해 주세요.</span>
            </div>
          </div>
        )}
      </section>

      {sources.length > 0 && (
        <section className="c-card">
          <h2 className="c-card__title">다른 프로젝트 기준 복사</h2>
          <p className="c-card__text">같은 고객사의 지난 평가처럼 기준이 같으면, 만들어 둔 평가표를 그대로 가져와 고쳐 쓸 수 있습니다.</p>
          <div className="c-row">
            <select className="c-select u-grow" id="copy-rubric" aria-label="복사할 프로젝트" value={copyFrom} onChange={(e) => setCopyFrom(e.target.value)}>
              <option value="">복사할 프로젝트 고르기</option>
              {sources.map((p) => (
                <option key={p.id} value={p.id}>
                  {companies.find((c) => c.id === p.companyId)?.name} · {p.title} ({p.rubric.items.length}개 항목)
                </option>
              ))}
            </select>
            <button type="button" className="c-button c-button--primary" disabled={!copyFrom} onClick={copyRubric}>
              기준 복사
            </button>
          </div>
        </section>
      )}

      <section className="c-card">
        <div className="c-row c-row--between">
          <h2 className="c-card__title">평가표 편집</h2>
          <label className="c-check">
            <input type="checkbox" checked={rubric.bei} onChange={(e) => setRubric((r) => ({ ...r, bei: e.target.checked }))} />
            BEI 평가 포함
          </label>
        </div>
        <div className="c-row">
          <label className="c-field u-grow">
            평가표 이름
            <input className="c-input" value={rubric.name} onChange={(e) => setRubric((r) => ({ ...r, name: e.target.value }))} />
          </label>
          <p className="u-small">
            항목 <b>{rubric.items.length}</b>개 · 배점 합계 <b>{total}</b>점
          </p>
        </div>
        <div className="c-table-wrap">
          <table className="c-table">
            <thead>
              <tr>
                <th>#</th>
                <th>역량</th>
                <th>평가 항목</th>
                <th className="is-num">배점</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {rubric.items.map((it, i) => (
                <tr key={it.id} className={it.id === focusItem ? 'is-target' : undefined}>
                  <td>{i + 1}</td>
                  <td>
                    <input
                      className="c-input"
                      aria-label={`${i + 1}번 역량`}
                      value={it.competency}
                      onChange={(e) => setItem(it.id, 'competency', e.target.value)}
                    />
                  </td>
                  <td>
                    <input id={`item-${it.id}`} className="c-input" aria-label={`${i + 1}번 평가 항목`} value={it.name} onChange={(e) => setItem(it.id, 'name', e.target.value)} />
                  </td>
                  <td className="is-num">
                    <input
                      className="c-input c-input--num"
                      aria-label={`${i + 1}번 배점`}
                      type="number"
                      min="1"
                      value={it.max}
                      onChange={(e) => setItem(it.id, 'max', Number(e.target.value) || 1)}
                    />
                  </td>
                  <td>
                    <button
                      className="c-button c-button--small c-button--danger"
                      aria-label={`${i + 1}번 항목 삭제`}
                      onClick={() => setRubric((r) => ({ ...r, items: r.items.filter((x) => x.id !== it.id) }))}
                    >
                      삭제
                    </button>
                  </td>
                </tr>
              ))}
              {!rubric.items.length && (
                <tr>
                  <td colSpan={5} className="c-empty">
                    항목이 없습니다. 위에서 평가표 파일을 올리거나 아래에서 항목을 추가하세요.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <div>
          <button
            className="c-button"
            onClick={() =>
              setRubric((r) => ({ ...r, items: [...r.items, { id: uid(), competency: r.items.at(-1)?.competency ?? '역량', name: '새 항목', max: 5 }] }))
            }
          >
            + 항목 추가
          </button>
        </div>
      </section>
    </div>
  )
}
