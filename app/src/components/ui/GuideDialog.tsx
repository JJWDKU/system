import { useNavigate } from 'react-router'
import { cn } from '@/lib/utils'
import { Badge } from './badge'
import { Button } from './button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from './dialog'

// 처음 쓰는 운영자를 위한 이용 안내. 헤더의 "이용안내"나 들어올 때 뜨는 안내 팝업(NoticePopup)을 누르면 열린다.
// 처음 보는 사람이 1분 안에 읽도록 짧게: 꼭 하는 일 다섯 줄 + 접어 둔 나머지 화면 한 줄씩.
// 말투는 짧은 "~해요" (벤치마킹: clap.company 평가 소개 페이지의 기능 한 줄 설명)
// 내용은 docs.md 2장 업무 흐름을 따른다.
interface GuideLine {
  to: string
  title: string
  /** 한 문장 */
  text: string
}

const MAIN: readonly GuideLine[] = [
  { to: '/companies', title: '평가 파일 넣기', text: '파일을 넣으면 고객사와 프로젝트가 자동으로 만들어져요.' },
  { to: '/criteria', title: '평가 기준 만들기', text: '평가표(PDF·Word)를 올리면 항목과 배점이 채워져요.' },
  { to: '/upload', title: '점수 올리기', text: '채점 엑셀을 올리고 빈 칸이 없는지 봐요.' },
  { to: '/comments', title: '코멘트 확정하기', text: 'AI 초안을 읽고, 고객사 확인을 받으면 확정해요.' },
  { to: '/reports', title: '보고서 받기', text: '대상자마다 PPT 보고서를 내려받아요.' },
]

const OTHERS: readonly GuideLine[] = [
  { to: '/rubric-link', title: '기준 연결 확인', text: '엑셀 항목과 평가표 기준이 맞게 이어졌는지 봐요.' },
  { to: '/validation', title: '입력 검증', text: '이름 중복, 빈 칸, 배점 초과를 찾아 줘요.' },
  { to: '/score-check', title: '점수-근거 검증', text: '점수와 근거가 크게 다른 곳을 보여 줘요.' },
  { to: '/results', title: '결과 비교', text: '대상자별 점수를 5점 척도로 비교해요.' },
  { to: '/ranking', title: '개인 순위', text: '평가자 참고용이에요. 보고서에는 들어가지 않아요.' },
  { to: '/guide', title: '자기개발 가이드', text: '2.5점 미만 역량의 실천 방법을 정리해요.' },
]

export default function GuideDialog({ open, startAt, onClose }: { open: boolean; startAt?: string; onClose: () => void }) {
  const navigate = useNavigate()

  const go = (to: string) => {
    navigate(to)
    onClose()
  }

  const row = (line: GuideLine) => (
    <li key={line.to} className={cn('flex items-center justify-between gap-4 border-b px-2 py-3', line.to === startAt && 'bg-accent')}>
      <div className="grid gap-0.5">
        <p className="flex items-center gap-2 font-semibold">
          {line.title}
          {line.to === startAt && <Badge variant="secondary">지금 화면</Badge>}
        </p>
        <p className="text-sm text-muted-foreground">{line.text}</p>
      </div>
      <Button variant="outline" size="sm" className="shrink-0" onClick={() => go(line.to)}>
        바로 가기
      </Button>
    </li>
  )

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle className="text-xl">이용 안내</DialogTitle>
          <DialogDescription>이 순서대로 하면 돼요.</DialogDescription>
        </DialogHeader>
        <ol className="border-t">{MAIN.map(row)}</ol>

        <p className="text-sm text-muted-foreground">막히면 대시보드 "처리할 일"을 위에서부터 누르면 돼요.</p>

        <details className="group" open={OTHERS.some((l) => l.to === startAt)}>
          <summary className="cursor-pointer text-sm font-semibold text-primary">다른 화면 설명 보기</summary>
          <ul className="mt-2 border-t">{OTHERS.map(row)}</ul>
        </details>
      </DialogContent>
    </Dialog>
  )
}
