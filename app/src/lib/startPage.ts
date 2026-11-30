// 창을 열거나 새로고침하면 항상 대시보드(/)에서 시작한다. (팀 피드백)
// 앱이 그려지기 전에 주소만 "/"로 바꾸므로, 다른 화면이 잠깐 보였다 사라지지 않는다.
// 마지막으로 하던 화면은 대시보드의 "이어서 하기"로 돌아갈 수 있다.
export function startAtDashboard(loc: Pick<Location, 'pathname' | 'search' | 'hash'>, history: Pick<History, 'replaceState' | 'state'>): boolean {
  if (loc.pathname === '/' && !loc.search && !loc.hash) return false
  history.replaceState(history.state, '', '/')
  return true
}

// 로그인 뒤 시작 화면(StartPage)을 지나 대시보드에 들어갔는지. 탭을 닫거나 로그아웃하면 다시 시작 화면부터.
const ENTERED_KEY = 'fniedu-demo6:entered'

export function hasEntered(operatorId: string): boolean {
  try {
    return sessionStorage.getItem(ENTERED_KEY) === operatorId
  } catch {
    return false
  }
}

export function markEntered(operatorId: string | null): void {
  try {
    if (operatorId) sessionStorage.setItem(ENTERED_KEY, operatorId)
    else sessionStorage.removeItem(ENTERED_KEY)
  } catch {
    // 저장소를 못 쓰면 이번 화면에서만 기억한다.
  }
}
