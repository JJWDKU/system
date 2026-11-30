import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './app/App'
import { startAtDashboard } from './lib/startPage'
// Tailwind + shadcn/ui 테마. 아직 옮기지 않은 화면용 기존 CSS도 이 파일이 낮은 층(legacy)으로 불러온다.
import './styles/app.css'

// 새로고침해도 항상 대시보드에서 시작
startAtDashboard(window.location, window.history)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
