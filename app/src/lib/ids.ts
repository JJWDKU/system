/** 화면 안에서만 쓰는 짧은 id */
export const uid = () => Math.random().toString(36).slice(2, 9)

/** 오늘 날짜 (YYYY-MM-DD, 기기 시간 기준) */
export function today(): string {
  const d = new Date()
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}
