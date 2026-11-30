// 상단 메뉴·메가메뉴·이용 가이드·이전/다음 단계가 같이 쓰는 화면 목록.
// 평가 단계는 실제 업무 순서(docs.md 2장)를 따른다.
export interface MenuItem {
  to: string
  label: string
  step?: number
  /** 이 화면에서 확인할 것을 묻는 한 줄 (벤치마킹: leadersinsight.co.kr의 질문형 소제목) */
  question?: string
}

export interface MenuGroup {
  label: string
  items: readonly MenuItem[]
  /** 단계 묶음이면 본문 위에 묶음 제목과 단계 탭을 보여 준다 */
  steps?: boolean
}

export const MENU: readonly MenuGroup[] = [
  { label: '대시보드', items: [{ to: '/', label: '처리할 일' }] },
  { label: '고객사 관리', items: [{ to: '/companies', label: '고객사·프로젝트', question: '이번에 평가할 고객사와 프로젝트가 등록되어 있습니까?' }] },
  {
    label: '평가 준비',
    steps: true,
    items: [
      { to: '/criteria', label: '평가 기준', step: 1, question: '평가 항목과 배점이 고객사 평가표와 같습니까?' },
      { to: '/rubric-link', label: '기준 연결 확인', step: 2, question: '엑셀의 하위요소가 평가표의 기준과 맞게 연결되었습니까?' },
      { to: '/upload', label: '평가 데이터', step: 3, question: '모든 대상자의 점수를 빠짐없이 넣었습니까?' },
    ],
  },
  {
    label: '검증',
    steps: true,
    items: [
      { to: '/validation', label: '입력 검증', step: 4, question: '이름 중복, 빈 칸, 배점 초과는 없습니까?' },
      { to: '/score-check', label: '점수-근거 검증', step: 5, question: '평가자가 준 점수와 근거가 서로 맞습니까?' },
    ],
  },
  {
    label: '분석',
    steps: true,
    items: [
      { to: '/results', label: '결과 비교', step: 6, question: '대상자별 결과를 5점 척도로 비교해 보셨습니까?' },
      { to: '/ranking', label: '개인 순위', step: 7, question: '순위는 평가자 참고용으로만 쓰고 있습니까?' },
    ],
  },
  {
    label: '결과물',
    steps: true,
    items: [
      { to: '/comments', label: '코멘트 검토', step: 8, question: '고객사 담당자가 코멘트를 검수한 뒤 확정했습니까?' },
      { to: '/guide', label: '자기개발 가이드', step: 9, question: '2.5점 미만 역량에 실천 행동과 현업 과제를 정했습니까?' },
      { to: '/reports', label: '보고서', step: 10, question: '확정한 코멘트로 대상자별 보고서를 받을 준비가 되었습니까?' },
    ],
  },
]

/** 1~10단계 화면, 순서대로 */
export const STEPS: readonly MenuItem[] = MENU.flatMap((g) => g.items.filter((i) => i.step))

export const isCurrent = (to: string, pathname: string) => (to === '/' ? pathname === '/' : pathname === to)

/** 화면 이름 (이어서 하기 등에 쓴다) */
export const labelOf = (pathname: string) => MENU.flatMap((g) => g.items).find((i) => isCurrent(i.to, pathname))?.label ?? ''

/** 운영자가 마지막으로 연 화면 (대시보드의 "이어서 하기") */
export const LAST_PAGE = (operatorId: string) => `fniedu-demo3:last:${operatorId}`

export interface LastPage {
  path: string
  projectId: string | null
  at: number
}

/** 화면의 확인 질문 */
export const questionOf = (pathname: string) => MENU.flatMap((g) => g.items).find((i) => isCurrent(i.to, pathname))?.question ?? ''
