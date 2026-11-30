// 점수 규칙. 계산은 백엔드(server/app/scoring.py) 한 곳에서만 하고, 화면은 결과를 보여 주기만 한다.
//
// 1. 화면은 합계·평균·100점 환산·순위를 계산하지 않는다. /api/score 결과만 쓴다.
// 2. 미입력은 0점이 아니다. 빈 칸은 null로 보내고, 입력된 항목의 만점 기준으로 환산된 점수에 "N개 미입력"을 붙인다.
// 3. 순위는 개인끼리만 매긴다. 평가위원 평균·전체 평균 행은 순위에서 빼고 참고표로 따로 보여 준다.
// 4. 동점은 공동 순위다. (1, 1, 3)
// 5. 점수는 5점 척도로 보이고, 수준은 고객이 확정한 8구간 문구다. (lib/scale5.ts) 100점 환산은 보여 주지 않는다.
import type { RankEntry, RowStats } from '../types/api'

export const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)

/** 순위 표시. 동점이면 "공동 1위", 순위가 없으면 "순위 제외" */
export function rankLabel(entry: RankEntry | undefined): string {
  if (!entry) return '순위 제외'
  return `${entry.tied ? '공동 ' : ''}${entry.rank}위`
}

/** 미입력 배지 문구. 미입력이 없으면 빈 문자열 */
export function missingLabel(stats: Pick<RowStats, 'missing'> | undefined): string {
  return stats && stats.missing > 0 ? `${stats.missing}개 미입력` : ''
}

/**
 * 점수 칸 입력값을 해석한다.
 * 빈 칸 → null (미입력. 0점이 아님) / 숫자 → 그 값 / 숫자가 아님 → undefined (입력을 무시)
 */
export function parseScoreInput(raw: string): number | null | undefined {
  const t = raw.trim()
  if (t === '') return null
  const v = Number(t.replace(',', '.'))
  return Number.isFinite(v) ? v : undefined
}

/** 점수 표시. 미입력은 0이 아니라 '–' */
export const showScore = (v: number | null | undefined) => (isNum(v) ? String(v) : '–')
