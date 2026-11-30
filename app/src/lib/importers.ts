// 채점 엑셀(.xlsx)·CSV 읽기. 도윤 브랜치 src/lib/importers.js에서 옮김.
// TODO(확인 필요): 엑셀 읽기를 서버(openpyxl)로 옮길지 팀 결정 전까지는 브라우저에서 읽는다.
import { readSheet } from 'read-excel-file/browser'
import type { Rubric, RowType, ScoreRow } from '../types/domain'
import { ROW_TYPE_LABEL } from '../types/domain'
import { toCsv } from './download'
import { uid } from './ids'
import { isNum } from './scoreRules'

export type Cell = string | number | boolean | null | undefined
export type Table = Cell[][]

export function parseCsv(text: string): Table {
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let quoted = false
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') {
        cell += '"'
        i++
      } else if (ch === '"') quoted = false
      else cell += ch
    } else if (ch === '"') quoted = true
    else if (ch === ',') {
      row.push(cell)
      cell = ''
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++
      row.push(cell)
      rows.push(row)
      row = []
      cell = ''
    } else cell += ch
  }
  if (cell !== '' || row.length) {
    row.push(cell)
    rows.push(row)
  }
  return rows.filter((r) => r.some((c) => c.trim() !== ''))
}

const isBlankRow = (r: Cell[]) => !r.some((c) => c != null && String(c).trim() !== '')

export async function readTable(file: File): Promise<Table> {
  if (/\.csv$/i.test(file.name)) return parseCsv((await file.text()).replace(/^﻿/, ''))
  if (/\.xlsx$/i.test(file.name)) {
    const data = (await readSheet(file)) as unknown as Table
    return data.filter((r) => !isBlankRow(r))
  }
  throw new Error('.xlsx 또는 .csv 파일만 읽을 수 있습니다. (.xls는 .xlsx로 저장해 주세요)')
}

const norm = (s: Cell) => String(s ?? '').replace(/[\s·・\-_/]/g, '').toLowerCase()

/** 이름이나 유형 칸에 "평균"이 있으면 개인과 분리한다. */
function detectType(name: string, typeCell: Cell): RowType {
  const t = `${typeCell ?? ''} ${name}`
  if (/전체/.test(t) && /평균/.test(t)) return 'overall_avg'
  if (/평가위원|평균/.test(t)) return 'rater_avg'
  return 'individual'
}

export interface ImportResult {
  rows: ScoreRow[]
  /** 평가표에 없는 열 이름 (무시됨) */
  unmatched: string[]
  /** 평가표 항목과 맞춘 열 수 */
  matched: number
}

/**
 * 헤더: 이름, (유형), 항목명… 항목명은 "항목" 또는 "역량 · 항목"으로 평가표와 맞춘다.
 * 빈 칸이나 숫자가 아닌 칸은 0점이 아니라 미입력(null)이다.
 */
export function importScores(rubric: Rubric, table: Table): ImportResult {
  const [head = [], ...body] = table
  const typeCol = head.findIndex((h, i) => i > 0 && /유형|구분|type/i.test(String(h ?? '')))
  const colMap: [number, string][] = []
  const unmatched: string[] = []
  head.forEach((h, i) => {
    if (i === 0 || i === typeCol) return
    const key = norm(h)
    const item = rubric.items.find((it) => norm(it.name) === key || norm(`${it.competency}${it.name}`) === key)
    if (item) colMap.push([i, item.id])
    else if (String(h ?? '').trim()) unmatched.push(String(h))
  })
  const rows = body.map((r): ScoreRow => {
    const name = String(r[0] ?? '').trim()
    const type = detectType(name, typeCol >= 0 ? r[typeCol] : '')
    const scores: ScoreRow['scores'] = {}
    for (const [i, id] of colMap) {
      const raw = r[i]
      const v = typeof raw === 'number' ? raw : parseFloat(String(raw ?? '').replace(',', '.'))
      scores[id] = isNum(v) ? v : null
    }
    const row: ScoreRow = { id: uid(), name, type, scores }
    if (type === 'rater_avg') row.target = name.replace(/\s*(평가위원)?\s*평균\s*$/, '').trim()
    return row
  })
  return { rows, unmatched, matched: colMap.length }
}

/** 평가표에 맞춘 빈 입력 양식(CSV) */
export function templateCsv(rubric: Rubric): string {
  const head = ['이름', '유형', ...rubric.items.map((it) => `${it.competency} · ${it.name}`)]
  const example = ['대상자 A', ROW_TYPE_LABEL.individual, ...rubric.items.map(() => '')]
  return toCsv([head, example])
}

/**
 * 평가 기준이 아직 없을 때: 채점 엑셀 머리줄의 "역량 · 항목" 열로 평가 항목을 만든다. (시작 화면에서 파일 하나로 시작)
 * 배점은 그 열에 들어 있는 가장 큰 점수로 정한다: 5점 이하 → 5, 10점 이하 → 10, 그 밖 → 100.
 * "역량 · 항목" 모양의 열이 하나도 없으면 null (평가 기준은 따로 만들어야 한다).
 */
export function rubricFromHeader(table: Table, name = '채점 엑셀에서 만든 평가표'): Rubric | null {
  const [head = [], ...body] = table
  const typeCol = head.findIndex((h, i) => i > 0 && /유형|구분|type/i.test(String(h ?? '')))
  const items: Rubric['items'] = []
  head.forEach((h, i) => {
    if (i === 0 || i === typeCol) return
    const m = String(h ?? '').match(/^\s*(.+?)\s*[·・|]\s*(.+?)\s*$/)
    if (!m) return
    let top = 0
    for (const r of body) {
      const v = typeof r[i] === 'number' ? (r[i] as number) : parseFloat(String(r[i] ?? ''))
      if (isNum(v)) top = Math.max(top, v)
    }
    items.push({ id: uid(), competency: m[1], name: m[2], max: top <= 5 ? 5 : top <= 10 ? 10 : 100 })
  })
  return items.length ? { name, bei: items.some((it) => /인터뷰|BEI/i.test(it.name)), items } : null
}
