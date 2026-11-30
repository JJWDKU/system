import type { ReactNode } from 'react'
import { Button } from './button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from './dialog'

// 화면 안에 뜨는 확인창 (shadcn Dialog). 쓰는 법은 useAsk.tsx
export interface AskAction<T> {
  label: string
  value: T
  tone?: 'primary' | 'danger'
}

export interface AskOptions<T> {
  title: string
  message: ReactNode
  actions: AskAction<T>[]
}

export interface Pending {
  opts: AskOptions<unknown>
  resolve: (v: unknown) => void
}

export default function AskDialog({ pending, onFinish }: { pending: Pending | null; onFinish: (v: unknown) => void }) {
  return (
    <Dialog open={!!pending} onOpenChange={(o) => !o && onFinish(null)}>
      <DialogContent showCloseButton={false} className="sm:max-w-md">
        {pending && (
          <>
            <DialogHeader>
              <DialogTitle>{pending.opts.title}</DialogTitle>
              <DialogDescription asChild>
                <div className="text-sm leading-relaxed text-foreground">{pending.opts.message}</div>
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button variant="outline" onClick={() => onFinish(null)}>
                취소
              </Button>
              {pending.opts.actions.map((a) => (
                <Button key={a.label} variant={a.tone === 'danger' ? 'destructive' : a.tone === 'primary' ? 'default' : 'outline'} onClick={() => onFinish(a.value)}>
                  {a.label}
                </Button>
              ))}
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}
