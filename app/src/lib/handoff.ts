// 시작 화면에서 고른 평가표(PDF·Word)를 평가 기준 화면으로 넘긴다. 파일은 메모리에만 두고 저장하지 않는다.
// 평가 기준 화면이 열리면 꺼내 AI 초안 만들기를 바로 시작한다. (새로고침하면 사라지므로 다시 올리면 된다)
let pending: { projectId: string; file: File } | null = null

export function setPendingRubricFile(projectId: string, file: File): void {
  pending = { projectId, file }
}

export function takePendingRubricFile(projectId: string): File | null {
  if (!pending || pending.projectId !== projectId) return null
  const f = pending.file
  pending = null
  return f
}
