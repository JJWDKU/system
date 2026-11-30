import type { Company, EvaluationProject, TargetLevel } from '../types/domain'
import { readTable, type Table } from './importers'

// 평가 파일 하나로 고객사·평가 프로젝트를 정한다. 사람이 고객사 이름을 직접 쓰지 않게 하려는 것이다.
// 1) 엑셀·CSV 안에 "고객사 / 회사명 / 기업명" 칸이 있으면 그 값
// 2) 없으면 파일 이름 (예: "(주)한빛전자_2026 하반기 팀장 역량진단.xlsx" → 한빛전자 / 2026 하반기 팀장 역량진단)
// 파일 내용은 브라우저 안에서만 읽고 서버로 보내지 않는다.

export interface FileCompanyGuess {
  company: string
  project: string
  targetLevel: TargetLevel
  /** 고객사 이름을 어디서 찾았는지 (화면 안내용) */
  source: 'content' | 'filename'
}

export const COMPANY_FILE_ACCEPT = '.xlsx,.csv,.pdf,.docx'

const COMPANY_LABEL = /^(고객사명?|회사명?|기업명?|고객명|소속\s*회사)$/
const PROJECT_LABEL = /^(평가\s*프로젝트(명)?|프로젝트(명)?|과정명|진단명|평가명)$/

// 파일 이름에서 고객사 이름이 아닌 낱말
const NOT_COMPANY =
  /^(\d+|\d+차|v\d+|상반기|하반기|평가|결과|평가결과|역량|진단|역량진단|역량평가|평가표|평가기준표|기준표|채점|채점표|점수|데이터|자료|엑셀|최종|수정|수정본|원본|보고서|팀장|임원|팀장급|임원급|리더|리더십|cp|bei|eval|result|results|score|scores|sample|rubric|final|copy|사본|case|presentation|interview|인터뷰|역량인터뷰|코멘트|코멘트초안|초안|자기개발가이드|가이드|양식|템플릿|template|draft)$/i

// 프로젝트 이름에서 뺄 낱말: 평가표·코멘트·가이드 같은 파일 종류, 과제 이름, 1-1. 같은 번호 (연도 2026은 남긴다)
const NOT_PROJECT =
  /^(\d{1,2}|\d{1,2}[.)]|\d+-\d+\.?|평가표|평가기준표|기준표|채점|채점표|평가결과|결과|코멘트|코멘트초안|초안|자기개발가이드|가이드|case|presentation|cp|bei|interview|역량인터뷰|인터뷰|양식|템플릿|template|draft|최종|수정|수정본|원본|사본|copy|final|v\d+)$/i

const LEGAL = /\(주\)|㈜|주식회사|\(유\)|유한회사|\(재\)|재단법인|\(사\)|사단법인/g

const clean = (s: string) => s.replace(LEGAL, ' ').replace(/\s+/g, ' ').trim()

export function guessLevel(text: string): TargetLevel {
  return /임원/.test(text) ? '임원급' : '팀장급'
}

/** 파일 이름으로 고객사·프로젝트 이름을 짐작한다. 고객사를 못 찾으면 빈 문자열. */
export function guessFromFileName(fileName: string): { company: string; project: string } {
  const base = fileName.replace(/\.[^.]+$/, '')
  const parts = base
    .replace(LEGAL, ' ')
    .split(/[_\-–—|[\]()（）{}·]+/)
    .map(clean)
    .filter(Boolean)

  let company = ''
  let companyIndex = -1
  // "(주)한빛전자" 처럼 법인 표기가 붙은 낱말이 있으면 그것을 고객사로 본다.
  const legal = base.match(/(?:\(주\)|㈜|주식회사)\s*([^_\-\s()[\]]+)|([^_\-\s()[\]]+)\s*(?:\(주\)|㈜)/)
  if (legal) company = clean(legal[1] ?? legal[2] ?? '')
  if (!company) {
    for (const [i, part] of parts.entries()) {
      const word = part.split(' ')[0]
      if (!NOT_COMPANY.test(word) && /[가-힣A-Za-z]/.test(word)) {
        company = word
        companyIndex = i
        break
      }
    }
  } else {
    companyIndex = parts.findIndex((p) => p.includes(company))
  }

  // 프로젝트 이름: 고객사 낱말을 뺀 나머지
  const rest = parts
    .map((p, i) => (i === companyIndex ? p.replace(company, '').trim() : p))
    .flatMap((p) => p.split(' '))
    .filter((w) => w && !NOT_PROJECT.test(w))
    .join(' ')
    .trim()
  return { company, project: rest }
}

/** 표 안에서 "고객사: 한빛전자" 또는 [고객사][한빛전자] 모양을 찾는다. */
export function findInTable(table: Table): { company: string; project: string } {
  const found = { company: '', project: '' }
  for (const row of table.slice(0, 15)) {
    for (const [i, cell] of row.entries()) {
      const text = String(cell ?? '').trim()
      if (!text) continue
      const m = text.match(/^([^:：]+)[:：]\s*(.+)$/)
      const label = (m ? m[1] : text).replace(/\s+/g, ' ').trim()
      const value = m ? m[2].trim() : String(row[i + 1] ?? '').trim()
      if (!value) continue
      if (!found.company && COMPANY_LABEL.test(label)) found.company = clean(value)
      else if (!found.project && PROJECT_LABEL.test(label)) found.project = value
    }
  }
  return found
}

const thisYear = () => new Date().getFullYear()

/** 파일 하나로 고객사·프로젝트를 정한다. 고객사를 끝내 못 찾으면 null. */
export async function guessCompanyFromFile(file: File, opts: { fallbackProject?: boolean } = {}): Promise<FileCompanyGuess | null> {
  let inTable = { company: '', project: '' }
  if (/\.(xlsx|csv)$/i.test(file.name)) {
    try {
      inTable = findInTable(await readTable(file))
    } catch {
      // 표를 못 읽으면 파일 이름으로만 정한다.
    }
  }
  const byName = guessFromFileName(file.name)
  const company = inTable.company || byName.company
  if (!company) return null
  // 평가표처럼 프로젝트 이름이 없는 파일이면 기본은 "올해 역량진단", fallbackProject: false면 비워 둔다 (시작 화면에서 직접 쓰게)
  const project = inTable.project || byName.project || (opts.fallbackProject === false ? '' : `${thisYear()} 역량진단`)
  return {
    company,
    project,
    targetLevel: guessLevel(`${project} ${file.name}`),
    source: inTable.company ? 'content' : 'filename',
  }
}

/** 파일 하나를 등록한 결과 */
export interface RegisterResult {
  file: string
  companyId?: string
  company?: string
  project?: string
  isNewCompany?: boolean
  source?: 'content' | 'filename'
  error?: string
}

const sameName = (a: string, b: string) => a.replace(/\s+/g, '') === b.replace(/\s+/g, '')

/** 평가 파일들로 고객사·프로젝트를 만든다. 같은 이름의 고객사가 있으면 그 아래에 프로젝트만 더한다. */
export async function registerFiles(
  files: File[],
  companies: Company[],
  addCompany: (name: string) => Company,
  addProject: (companyId: string, title: string, level: TargetLevel) => EvaluationProject,
): Promise<RegisterResult[]> {
  const known = [...companies]
  const results: RegisterResult[] = []
  for (const file of files) {
    const guess = await guessCompanyFromFile(file)
    if (!guess) {
      results.push({ file: file.name, error: '파일에서 고객사 이름을 찾지 못했습니다.' })
      continue
    }
    let company = known.find((c) => sameName(c.name, guess.company))
    const isNewCompany = !company
    if (!company) {
      company = addCompany(guess.company)
      known.push(company)
    }
    addProject(company.id, guess.project, guess.targetLevel)
    results.push({ file: file.name, companyId: company.id, company: company.name, project: guess.project, isNewCompany, source: guess.source })
  }
  return results
}
