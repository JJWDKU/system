import { useEffect, useState } from 'react'
import { api } from '../api/client'
import type { ScoreResult } from '../types/api'
import type { EvaluationProject } from '../types/domain'

export interface ScoringState {
  data: ScoreResult | null
  loading: boolean
  error: string
}

// 평가표·점수가 바뀌면 서버에서 계산 결과를 다시 받는다. (입력 중 과호출을 막으려고 150ms 기다린다)
// 도윤 브랜치 src/lib/useScoring.js에서 옮김.
export function useScoring(project: EvaluationProject | null): ScoringState {
  const [state, setState] = useState<{ forId: string | null } & ScoringState>({ forId: null, data: null, loading: true, error: '' })
  const id = project?.id ?? null
  const rubric = project?.rubric
  const rows = project?.rows
  const policy = project?.rankPolicy ?? 'convert'

  useEffect(() => {
    if (!id || !rubric || !rows) return
    const ctl = new AbortController()
    const timer = setTimeout(async () => {
      setState((s) => ({ ...s, loading: true }))
      try {
        const data = await api.score(rubric, rows, policy, ctl.signal)
        setState({ forId: id, data, loading: false, error: '' })
      } catch (e) {
        if ((e as Error).name !== 'AbortError') setState((s) => ({ ...s, loading: false, error: (e as Error).message }))
      }
    }, 150)
    return () => {
      clearTimeout(timer)
      ctl.abort()
    }
  }, [id, rubric, rows, policy])

  // 다른 프로젝트의 이전 결과가 잠깐 보이지 않게 한다.
  return { data: state.forId === id ? state.data : null, loading: state.loading, error: state.error }
}
