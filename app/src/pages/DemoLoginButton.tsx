import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { useAuth } from '../store/authContext'

// 데모용 바로 로그인. 계정을 만들지 않고 "데모 운영자"로 바로 들어간다.
// 정식 오픈 때 지우는 법: 이 파일과 LoginPage.tsx의 <DemoLoginButton /> 한 줄·import
const DEMO = { name: '데모 운영자', loginId: 'demo', password: 'demo-1234' }

export default function DemoLoginButton() {
  const { login, register } = useAuth()
  const [error, setError] = useState('')

  async function enter() {
    setError('')
    try {
      await login(DEMO.loginId, DEMO.password, false)
    } catch {
      try {
        await register(DEMO.name, DEMO.loginId, DEMO.password)
      } catch (e) {
        setError((e as Error).message)
      }
    }
  }

  return (
    <div className="grid gap-2 border-t border-dashed pt-4 text-center">
      <Button variant="outline" size="lg" onClick={enter}>
        데모로 바로 들어가기
      </Button>
      <p className="text-xs text-muted-foreground">데모 버전 전용입니다. "데모 운영자" 작업 공간으로 들어갑니다.</p>
      {error && <p className="text-sm text-destructive">{error}</p>}
    </div>
  )
}
