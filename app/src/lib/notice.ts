// 들어올 때 뜨는 안내 팝업(NoticePopup). 운영자마다 따로 기억한다.
// - "24시간 동안 보지 않기"를 누르면 24시간 동안 안 뜬다.
// - 한 번 뜬 뒤에는 이번 로그인(브라우저 탭) 동안 다시 뜨지 않는다. (시작 화면을 지나 대시보드에 들어올 때마다 뜨지 않게)
const HIDE_KEY = (operatorId: string) => `fniedu-demo3:notice-hide-until:${operatorId}`
const SEEN_KEY = (operatorId: string) => `fniedu-demo6:notice-seen:${operatorId}`
const DAY_MS = 24 * 60 * 60 * 1000

/** 지금 팝업을 보여 줄지 */
export function noticeVisible(operatorId: string): boolean {
  try {
    if (sessionStorage.getItem(SEEN_KEY(operatorId))) return false
    return Date.now() > Number(localStorage.getItem(HIDE_KEY(operatorId)) ?? 0)
  } catch {
    return true
  }
}

/** 팝업이 한 번 떴다고 기억한다 (이번 탭 동안) */
export function markNoticeSeen(operatorId: string) {
  try {
    sessionStorage.setItem(SEEN_KEY(operatorId), '1')
  } catch {
    // 기억하지 못하면 다음에 다시 뜰 뿐이다.
  }
}

export function hideNoticeForADay(operatorId: string) {
  try {
    localStorage.setItem(HIDE_KEY(operatorId), String(Date.now() + DAY_MS))
  } catch {
    // 기억하지 못하면 다음에 다시 뜰 뿐이다.
  }
}
