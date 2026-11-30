/** 브라우저에서 파일을 내려받게 한다. */
export function download(name: string, content: Blob | string, type = 'text/csv;charset=utf-8') {
  const blob = content instanceof Blob ? content : new Blob([content], { type })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}

/** 값 목록 → CSV 문자열. 엑셀에서 한글이 깨지지 않도록 BOM을 붙인다. */
export function toCsv(lines: (string | number | null | undefined)[][]): string {
  const cell = (c: string | number | null | undefined) => `"${String(c ?? '').replace(/"/g, '""')}"`
  return '﻿' + lines.map((l) => l.map(cell).join(',')).join('\n')
}
