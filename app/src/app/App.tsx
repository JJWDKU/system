import { useEffect, useRef, useState } from 'react'
import { BrowserRouter, Route, Routes, useNavigate } from 'react-router'
import AppLayout from '../components/layout/AppLayout'
import Intro from '../components/layout/Intro'
import ScrollToTop from '../components/layout/ScrollToTop'
import CommentsPage from '../pages/CommentsPage'
import CompaniesPage from '../pages/CompaniesPage'
import CriteriaPage from '../pages/CriteriaPage'
import DashboardPage from '../pages/DashboardPage'
import GuidePage from '../pages/GuidePage'
import RankingPage from '../pages/RankingPage'
import ReportsPage from '../pages/ReportsPage'
import ResultsPage from '../pages/ResultsPage'
import RubricLinkPage from '../pages/RubricLinkPage'
import ScoreCheckPage from '../pages/ScoreCheckPage'
import UploadPage from '../pages/UploadPage'
import ValidationPage from '../pages/ValidationPage'
import LoginPage from '../pages/LoginPage'
import StartPage from '../pages/StartPage'
import { StartContext } from '../store/startContext'
import { hasEntered, markEntered } from '../lib/startPage'
import { dataKeyFor } from '../lib/auth'
import AuthProvider from '../store/AuthProvider'
import { useAuth } from '../store/authContext'
import ProjectStoreProvider from '../store/ProjectStoreProvider'

export default function App() {
  return (
    <AuthProvider>
      <Intro />
      <Gate />
    </AuthProvider>
  )
}

// 로그인 전에는 로그인 화면, 로그인 후에는 시작 화면(새 프로젝트 · 최근 고객사)을 거쳐 그 운영자의 작업 공간을 연다.
// key로 운영자가 바뀌면 저장소를 새로 읽는다.
function Gate() {
  const { operator, ready, serverToken, shared } = useAuth()
  if (!ready) return null
  if (!operator) return <LoginPage />
  return <Workspace key={operator.id} operatorId={operator.id} operatorName={operator.name} serverToken={serverToken} shared={shared} />
}

function Workspace({
  operatorId,
  operatorName,
  serverToken,
  shared,
}: {
  operatorId: string
  operatorName: string
  serverToken: string | null
  shared: boolean
}) {
  const [entered, setEntered] = useState(() => hasEntered(operatorId))
  // 시작 화면에서 "평가 기준 만들기"처럼 바로 갈 화면을 고르면, 라우터가 뜬 뒤 그 화면으로 한 번 옮긴다.
  const [startTo, setStartTo] = useState<string | undefined>()
  const enter = (to?: string) => {
    markEntered(operatorId)
    setStartTo(to)
    setEntered(true)
  }
  // 앱 안에서 "새 프로젝트"를 누르면 시작 화면으로 돌아간다
  const openStart = () => {
    markEntered(null)
    setEntered(false)
  }
  return (
    <ProjectStoreProvider storageKey={dataKeyFor(operatorId)} operatorName={operatorName} remoteToken={serverToken} shared={shared}>
      <StartContext value={openStart}>
        {!entered ? (
          <StartPage onEnter={enter} />
        ) : (
          <BrowserRouter>
            <ScrollToTop />
            <GoOnce to={startTo} />
            <Routes>
              <Route element={<AppLayout />}>
                <Route index element={<DashboardPage />} />
                <Route path="companies" element={<CompaniesPage />} />
                <Route path="criteria" element={<CriteriaPage />} />
                <Route path="rubric-link" element={<RubricLinkPage />} />
                <Route path="upload" element={<UploadPage />} />
                <Route path="validation" element={<ValidationPage />} />
                <Route path="score-check" element={<ScoreCheckPage />} />
                <Route path="results" element={<ResultsPage />} />
                <Route path="ranking" element={<RankingPage />} />
                <Route path="comments" element={<CommentsPage />} />
                <Route path="guide" element={<GuidePage />} />
                <Route path="reports" element={<ReportsPage />} />
              </Route>
            </Routes>
          </BrowserRouter>
        )}
      </StartContext>
    </ProjectStoreProvider>
  )
}

/** 들어올 때 한 번: 시작 화면에서 고른 화면, 없으면 대시보드로. (로그아웃 전에 보던 주소가 남아 있어도 대시보드에서 시작) */
function GoOnce({ to }: { to?: string }) {
  const navigate = useNavigate()
  // navigate는 화면을 옮길 때마다 새로 만들어지므로, 처음 한 번만 옮기도록 기억해 둔다. (안 그러면 메뉴를 눌러도 대시보드로 돌아온다)
  const done = useRef(false)
  useEffect(() => {
    if (done.current) return
    done.current = true
    navigate(to ?? '/', { replace: true })
  }, [to, navigate])
  return null
}
