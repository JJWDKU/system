import { createContext, useContext } from 'react'

/** 앱 안에서 시작 화면(새 프로젝트 · 최근 고객사)으로 돌아가기. App.tsx의 Workspace가 준다. */
export const StartContext = createContext<() => void>(() => undefined)

export const useOpenStart = () => useContext(StartContext)
