// 이름 비식별화. AI에는 실명 대신 "대상자 A" 라벨만 보내고, 응답을 받은 뒤 라벨을 실명으로 되돌린다.
// 도윤 브랜치 src/lib/anonymize.js에서 옮김.

/** 0 → 대상자 A, 25 → 대상자 Z, 26 → 대상자 AA … */
export function labelFor(index: number): string {
  let n = index
  let s = ''
  do {
    s = String.fromCharCode(65 + (n % 26)) + s
    n = Math.floor(n / 26) - 1
  } while (n >= 0)
  return `대상자 ${s}`
}

/**
 * 응답 속 라벨을 실명으로 되돌린다. 문자열·배열·객체 안의 문자열을 모두 바꾼다.
 * "대상자 AB"가 "대상자 A"로 오인되지 않도록 뒤에 영문 대문자가 이어지면 건너뛴다.
 */
export function restoreNames<T>(value: T, label: string, name: string): T {
  if (typeof value === 'string') {
    // 실명에 $ 같은 특수문자가 있어도 그대로 들어가도록 함수로 바꾼다.
    return value.replace(new RegExp(`${escapeRegExp(label)}(?![A-Z])`, 'g'), () => name) as T
  }
  if (Array.isArray(value)) return value.map((v) => restoreNames(v, label, name)) as T
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, restoreNames(v, label, name)])) as T
  }
  return value
}

const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
