import { useState, type ReactNode } from 'react'
import AskDialog, { type AskOptions, type Pending } from './AskDialog'

// 화면 안에 뜨는 확인창을 쓰는 함수. window.confirm은 미리보기 화면·일부 브라우저 창에서 뜨지 않고 바로 "취소"가 되어 삭제가 안 됐다.
// 쓰는 법: const [askDialog, ask] = useAsk() → {askDialog}를 화면에 두고, const v = await ask({...})
// Esc·바깥 클릭·"취소"는 null을 돌려준다.
export function useAsk(): [ReactNode, <T>(opts: AskOptions<T>) => Promise<T | null>] {
  const [pending, setPending] = useState<Pending | null>(null)
  const ask = <T,>(opts: AskOptions<T>) =>
    new Promise<T | null>((resolve) => setPending({ opts: opts as AskOptions<unknown>, resolve: resolve as (v: unknown) => void }))
  const finish = (v: unknown) => {
    pending?.resolve(v)
    setPending(null)
  }
  return [<AskDialog key="ask" pending={pending} onFinish={finish} />, ask]
}

