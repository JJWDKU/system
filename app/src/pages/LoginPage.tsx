import { useState, type FormEvent } from 'react'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useAuth } from '../store/authContext'
import DemoLoginButton from './DemoLoginButton'

// 운영자 로그인. 운영자마다 작업 공간(고객사·프로젝트)이 따로 있어서 여러 명이 써도 서로 덮어쓰지 않는다.
// 처음 쓰는 브라우저면 운영자 등록부터 보여 준다.
export default function LoginPage() {
  const { hasAccounts, login, register, signup, demoLogin } = useAuth()
  const [mode, setMode] = useState<'login' | 'register'>(hasAccounts ? 'login' : 'register')
  const [name, setName] = useState('')
  const [loginId, setLoginId] = useState('')
  const [password, setPassword] = useState('')
  const [code, setCode] = useState('')
  const [remember, setRemember] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setError('')
    setBusy(true)
    try {
      if (mode === 'login') await login(loginId, password, remember)
      else await register(name, loginId, password, code)
    } catch (err) {
      setError((err as Error).message)
      setBusy(false)
    }
  }

  // 로그인 ↔ 운영자 등록을 바꾸면 적던 값을 모두 비운다 (로그인용 아이디가 등록 칸에 남아 헷갈리지 않게)
  const switchTo = (m: 'login' | 'register') => {
    if (m === mode) return
    setMode(m)
    setError('')
    setName('')
    setLoginId('')
    setPassword('')
    setCode('')
    setRemember(false)
  }

  return (
    <div className="grid min-h-screen bg-muted/40 lg:grid-cols-[5fr_6fr]">
      <section className="hidden flex-col justify-start border-r bg-background px-12 pt-[16vh] pb-12 lg:flex">
        <div className="grid gap-2">
          <p className="text-xl font-bold text-primary">FN이노에듀</p>
          <h1 className="text-6xl font-bold tracking-tight">평가 시스템</h1>
        </div>
      </section>

      <section className="flex items-center justify-center p-6">
        <div className="grid w-full max-w-md gap-4">
          <p className="text-center text-xl font-bold text-primary lg:hidden">FN이노에듀 평가 시스템</p>
          <Card>
            <CardHeader>
              <Tabs value={mode} onValueChange={(v) => switchTo(v as 'login' | 'register')} className="mb-2">
                <TabsList className="grid w-full grid-cols-2">
                  <TabsTrigger value="login">로그인</TabsTrigger>
                  <TabsTrigger value="register">운영자 등록</TabsTrigger>
                </TabsList>
              </Tabs>
              <CardTitle className="text-2xl">{mode === 'login' ? '운영자 로그인' : '새 운영자 등록'}</CardTitle>
              <CardDescription>
                {mode === 'login'
                  ? '등록한 아이디와 비밀번호를 입력하세요.'
                  : signup === 'code'
                    ? '관리자에게 받은 등록 코드가 있어야 등록할 수 있습니다.'
                    : '이름과 아이디, 비밀번호를 정하면 바로 내 작업 공간이 만들어집니다.'}
              </CardDescription>
            </CardHeader>
            <CardContent>
              {mode === 'register' && signup === 'closed' ? (
                <Alert>
                  <AlertDescription>지금은 운영자 등록이 닫혀 있습니다. 계정이 필요하면 관리자에게 문의해 주세요.</AlertDescription>
                </Alert>
              ) : (
                <form className="grid gap-4" onSubmit={onSubmit}>
                  {mode === 'register' && (
                    <div className="grid gap-2">
                      <Label htmlFor="login-name">이름</Label>
                      <Input id="login-name" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} placeholder="예: 김운영" />
                    </div>
                  )}
                  <div className="grid gap-2">
                    <Label htmlFor="login-id">아이디</Label>
                    <Input id="login-id" autoComplete="username" value={loginId} onChange={(e) => setLoginId(e.target.value)} placeholder="영문·숫자 3~20자" />
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor="login-password">비밀번호</Label>
                    <Input
                      id="login-password"
                      type="password"
                      autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="6자 이상"
                    />
                  </div>

                  {mode === 'register' && signup === 'code' && (
                    <div className="grid gap-2">
                      <Label htmlFor="login-code">등록 코드</Label>
                      <Input
                        id="login-code"
                        autoComplete="off"
                        autoCapitalize="none"
                        autoCorrect="off"
                        spellCheck={false}
                        value={code}
                        onChange={(e) => setCode(e.target.value)}
                        placeholder="관리자에게 받은 코드"
                      />
                    </div>
                  )}

                  {mode === 'login' && (
                    <div className="flex items-center gap-2">
                      <Checkbox id="login-remember" checked={remember} onCheckedChange={(v) => setRemember(v === true)} />
                      <Label htmlFor="login-remember" className="font-normal">
                        로그인 유지 (개인 컴퓨터에서만)
                      </Label>
                    </div>
                  )}

                  {error && (
                    <Alert variant="destructive">
                      <AlertDescription>{error}</AlertDescription>
                    </Alert>
                  )}

                  <Button type="submit" size="lg" disabled={busy}>
                    {mode === 'login' ? '로그인' : '등록하고 시작하기'}
                  </Button>
                </form>
              )}
            </CardContent>
          </Card>

          {/* 데모용: 정식 오픈 때 이 줄과 DemoLoginButton.tsx를 지운다 */}
          {demoLogin && <DemoLoginButton />}
        </div>
      </section>
    </div>
  )
}
