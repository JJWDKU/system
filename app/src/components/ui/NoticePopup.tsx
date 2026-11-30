// 들어올 때 뜨는 작은 안내 팝업. 고객사 홈페이지(fninnoedu.com)의 메인 팝업과 같은 방식이다:
// 팝업 본문을 누르면 안내(이용 가이드)가 열리고, 아래 띠에 "24시간 동안 보지 않기"와 "닫기"가 있다.
// "24시간 동안 보지 않기"는 운영자마다 따로 기억한다.
import { hideNoticeForADay } from '../../lib/notice'
import { Button } from './button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from './dialog'

interface NoticePopupProps {
  operatorId: string
  onOpenGuide: () => void
  onClose: () => void
}

export default function NoticePopup({ operatorId, onOpenGuide, onClose }: NoticePopupProps) {
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent showCloseButton={false} className="gap-0 overflow-hidden p-0 sm:max-w-sm">
        <div className="grid justify-items-start gap-3 p-6">
          <p className="text-xs font-semibold text-muted-foreground">FN이노에듀 평가 시스템</p>
          <DialogTitle className="text-xl leading-snug">처음 사용하는 분을 위한 이용 가이드</DialogTitle>
          <DialogDescription className="text-sm leading-relaxed">쓰는 순서를 다섯 줄로 정리했어요. 위쪽 "이용안내"에서도 볼 수 있어요.</DialogDescription>
          <Button
            className="mt-1"
            onClick={() => {
              onClose()
              onOpenGuide()
            }}
          >
            이용 가이드 보기
          </Button>
        </div>
        <div className="flex justify-between border-t bg-muted text-sm">
          <button
            type="button"
            className="px-5 py-3 font-medium text-muted-foreground hover:text-foreground"
            onClick={() => {
              hideNoticeForADay(operatorId)
              onClose()
            }}
          >
            24시간 동안 보지 않기
          </button>
          <button type="button" className="border-l px-5 py-3 font-medium text-muted-foreground hover:text-foreground" onClick={onClose}>
            닫기
          </button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
