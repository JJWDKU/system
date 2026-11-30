import { useRef, useState, type DragEvent, type ReactNode } from 'react'
import { cn } from '@/lib/utils'
import { Button } from './button'

interface FileImportProps {
  title: string
  description: ReactNode
  buttonLabel: string
  accept: string
  multiple?: boolean
  onFiles: (files: File[]) => void
  /** 가져온 결과 안내 등 상자 아래에 둘 내용 */
  children?: ReactNode
  /** 상자에 덧붙일 클래스 (예: 대시보드의 진한 점선) */
  className?: string
}

// 파일 선택 + 끌어다 놓기 상자. AI 파트 결과 파일(JSON)을 가져오는 화면에서 같이 쓴다.
export default function FileImport({ title, description, buttonLabel, accept, multiple, onFiles, children, className }: FileImportProps) {
  const ref = useRef<HTMLInputElement>(null)
  const [over, setOver] = useState(false)

  const take = (list: FileList | null | undefined) => {
    const files = [...(list ?? [])]
    if (files.length) onFiles(multiple ? files : files.slice(0, 1))
    if (ref.current) ref.current.value = ''
  }
  const onDrop = (e: DragEvent) => {
    e.preventDefault()
    setOver(false)
    take(e.dataTransfer.files)
  }

  return (
    <section
      className={cn('grid gap-3 rounded-lg border border-dashed bg-card p-5 transition-colors', className, over && 'border-primary bg-accent')}
      onDragOver={(e) => {
        e.preventDefault()
        setOver(true)
      }}
      onDragLeave={() => setOver(false)}
      onDrop={onDrop}
    >
      <h2 className="text-lg font-semibold">{title}</h2>
      <p className="text-sm leading-relaxed text-muted-foreground">{description}</p>
      <div className="flex flex-wrap items-center gap-3">
        <Button onClick={() => ref.current?.click()}>{buttonLabel}</Button>
        <span className="text-sm text-muted-foreground">또는 이 상자에 파일을 끌어다 놓기</span>
        <input ref={ref} type="file" accept={accept} multiple={multiple} hidden onChange={(e) => take(e.target.files)} />
      </div>
      {children}
    </section>
  )
}
