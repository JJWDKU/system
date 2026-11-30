import type { ReactNode } from 'react'
import { useLocation } from 'react-router'
import { questionOf } from '../layout/menu'

interface PageHeadProps {
  title: string
  /** 제목 위 작은 줄: 지금 작업 중인 고객사 · 프로젝트 */
  context?: string
  description?: ReactNode
  /** 제목 오른쪽에 둘 버튼 등 */
  actions?: ReactNode
}

// 제목 바로 아래에 이 화면에서 확인할 것을 묻는 한 줄(menu.ts의 question)을 둔다. 설명이 있는 화면은 같은 말을 두 번 하지 않게 설명만 둔다.
export default function PageHead({ title, context, description, actions }: PageHeadProps) {
  const question = questionOf(useLocation().pathname)
  return (
    <div className="flex flex-wrap items-end justify-between gap-4 border-b pb-5">
      <div className="grid gap-1.5">
        {context && <p className="text-sm font-semibold text-primary">{context}</p>}
        <h1 className="text-3xl font-bold tracking-tight">{title}</h1>
        {question && !description && <p className="text-base font-medium text-muted-foreground">{question}</p>}
        {description && <p className="text-base text-muted-foreground">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  )
}
