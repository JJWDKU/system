import { useEffect } from 'react'
import { useLocation } from 'react-router'

// 화면을 옮기면 항상 맨 위에서 시작한다. (팀 피드백)
export default function ScrollToTop() {
  const { pathname } = useLocation()
  useEffect(() => {
    try {
      window.scrollTo(0, 0)
    } catch {
      // 스크롤을 지원하지 않는 환경에서는 건너뛴다.
    }
  }, [pathname])
  return null
}
