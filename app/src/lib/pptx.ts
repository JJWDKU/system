// 보고서(.pptx) 만들기. 화면 미리보기(SlideView)와 같은 내용·같은 쪽 구성(lib/reportModel.ts planSlides)을 쓴다.
// 구성: 종합(육각 그래프 + 본인·전체 평균 막대그래프 + 강점 근거) → 역량별 코멘트(쪽당 2개) → 자기개발 가이드(별도 쪽, 쪽당 3개)
// TODO(확인 필요): 고객 PPT 템플릿 파일은 팀 드라이브에 있어 이 저장소에 없다. 지금은 템플릿 구조를 따른 임시 양식이며,
// 실제 템플릿에 채워 넣으려면 템플릿 파일을 받은 뒤 방식을 정해야 한다. (이 라이브러리는 새 파일을 만든다)
import PptxGenJS from 'pptxgenjs'
import { paragraphText } from './comments'
import { planSlides, type ReportCompetency, type ReportGuide, type ReportModel } from './reportModel'
import { GRADE_COLORS, gradeOf, showScore5 } from './scale5'

const FONT = '맑은 고딕'
const BRAND = '0076C9'
const TEXT = '262626'
const MUTED = '6F6F6F'
const LINE = 'E3E3E3'
const SOFT = 'F3F6F6'
const AVG = '9AA5AD' // 전체 평균 막대 (tokens.css --color-chart-avg)
const hex = (c: string) => c.replace('#', '').toUpperCase()

type Slide = ReturnType<PptxGenJS['addSlide']>

function frame(pptx: PptxGenJS, title: string, subtitle: string, page: string): Slide {
  const slide = pptx.addSlide()
  slide.background = { color: 'FFFFFF' }
  slide.addShape(pptx.ShapeType.rect, { x: 0, y: 0, w: 13.33, h: 0.85, fill: { color: BRAND }, line: { color: BRAND } })
  slide.addText(title, { x: 0.5, y: 0.1, w: 8.2, h: 0.65, fontFace: FONT, fontSize: 22, bold: true, color: 'FFFFFF', valign: 'middle' })
  slide.addText(subtitle, { x: 8.7, y: 0.1, w: 4.15, h: 0.65, fontFace: FONT, fontSize: 11, color: 'FFFFFF', align: 'right', valign: 'middle' })
  slide.addText(page, { x: 11.3, y: 7.05, w: 1.55, h: 0.3, fontFace: FONT, fontSize: 10, color: MUTED, align: 'right' })
  return slide
}

function summarySlide(pptx: PptxGenJS, model: ReportModel, subtitle: string, page: string) {
  const slide = frame(pptx, `${model.personName} 역량 진단 결과`, subtitle, page)
  const n = model.radar.labels.length

  // 왼쪽: 육각 그래프 (PowerPoint에서 고칠 수 있는 진짜 차트)
  if (n >= 3) {
    slide.addChart(
      pptx.ChartType.radar,
      [{ name: '역량 점수 (5점 척도)', labels: model.radar.labels, values: model.radar.values.map((v) => v ?? 0) }],
      {
        x: 0.4, y: 1.0, w: 6.2, h: 3.95,
        radarStyle: 'marker',
        chartColors: [BRAND],
        valAxisMinVal: 0, valAxisMaxVal: 5, valAxisMajorUnit: 1,
        valAxisLabelFontSize: 9, valAxisLabelColor: MUTED,
        catAxisLabelFontSize: 11, catAxisLabelFontFace: FONT, catAxisLabelColor: TEXT,
        valGridLine: { color: LINE, size: 1 },
        showLegend: false,
        showTitle: true, title: '역량별 점수 (5점 척도)', titleFontSize: 13, titleFontFace: FONT, titleColor: TEXT,
      },
    )
  }

  // 오른쪽: 막대그래프. 역량마다 본인 점수와 전체 평균. 역량 이름 옆에 수준 문구를 붙인다.
  const labels = model.competencies.map((c) => (c.grade ? `${c.name} · ${c.grade.label}` : c.name))
  const series = [{ name: '본인', labels, values: model.competencies.map((c) => c.score ?? 0) }]
  if (model.hasAverage) series.push({ name: '전체 평균', labels, values: model.competencies.map((c) => c.average ?? 0) })
  slide.addChart(pptx.ChartType.bar, series, {
    x: 6.75, y: 1.0, w: 6.15, h: 3.95,
    barDir: 'bar',
    barGrouping: 'clustered',
    barGapWidthPct: 60,
    catAxisOrientation: 'maxMin' as 'minMax', // 첫 역량이 위에 오도록. (라이브러리 타입에는 minMax만 있지만 maxMin도 파일에 그대로 쓰인다)
    chartColors: model.hasAverage ? [BRAND, AVG] : [BRAND],
    valAxisMinVal: 0, valAxisMaxVal: 5, valAxisMajorUnit: 1,
    valAxisHidden: true,
    valAxisLabelFontSize: 9, valAxisLabelColor: MUTED,
    catAxisLabelFontSize: 11, catAxisLabelFontFace: FONT, catAxisLabelColor: TEXT,
    valGridLine: { color: LINE, size: 1 },
    showValue: true, dataLabelFormatCode: '0.00', dataLabelFontSize: 10, dataLabelFontFace: FONT, dataLabelColor: TEXT, dataLabelPosition: 'outEnd',
    showLegend: true, legendPos: 'b', legendFontSize: 11, legendFontFace: FONT, legendColor: TEXT,
    showTitle: true, title: model.hasAverage ? '역량별 본인 점수와 전체 평균 (5점 척도)' : '역량별 본인 점수 (5점 척도)', titleFontSize: 13, titleFontFace: FONT, titleColor: TEXT,
  })

  // 아래: 강점 근거 (가장 높은 부문과 그 이유)
  slide.addShape(pptx.ShapeType.rect, { x: 0.5, y: 5.1, w: 12.35, h: 1.85, fill: { color: SOFT }, line: { color: LINE } })
  const s = model.strength
  const left: PptxGenJS.TextProps[] = [{ text: '강점 근거', options: { bold: true, fontSize: 13, color: TEXT, breakLine: true } }]
  const right: PptxGenJS.TextProps[] = []
  if (s) {
    left.push({ text: `${s.names.join(', ')} 역량이 ${showScore5(s.score)}점(${s.grade.label})으로 가장 높았습니다.`, options: { fontSize: 11, color: TEXT, breakLine: true } })
    for (const t of s.topItems) left.push({ text: `${t.name} ${t.score}/${t.max}점`, options: { fontSize: 11, color: TEXT, bullet: true, breakLine: true } })
    for (const x of s.sentences) right.push({ text: x.text, options: { fontSize: 11, color: TEXT, breakLine: true } })
  } else {
    left.push({ text: '점수가 있는 역량이 없습니다.', options: { fontSize: 11, color: MUTED } })
  }
  slide.addText(left, { x: 0.65, y: 5.17, w: 5.9, h: 1.7, fontFace: FONT, valign: 'top', margin: 4, paraSpaceAfter: 3 })
  if (right.length) slide.addText(right, { x: 6.8, y: 5.55, w: 5.9, h: 1.3, fontFace: FONT, valign: 'top', margin: 4, paraSpaceAfter: 3 })
}

function commentsSlide(pptx: PptxGenJS, model: ReportModel, items: ReportCompetency[], subtitle: string, page: string) {
  const slide = frame(pptx, '역량별 코멘트', `${model.personName} · ${subtitle}`, page)
  items.forEach((c, i) => {
    const y = 1.1 + i * 2.9
    const g = gradeOf(c.score)
    slide.addText(
      [
        { text: c.name, options: { bold: true, fontSize: 18, color: TEXT } },
        { text: `   ${showScore5(c.score)}점  `, options: { fontSize: 14, color: MUTED } },
        { text: g ? g.label : '점수 없음', options: { fontSize: 14, bold: true, color: g ? hex(GRADE_COLORS[g.id].text) : MUTED } },
        ...(c.comment && c.comment.status !== 'confirmed' ? [{ text: '   미확정 초안', options: { fontSize: 12, color: GRADE_COLORS[4].text.replace('#', '') } }] : []),
      ],
      { x: 0.5, y, w: 12.3, h: 0.45, fontFace: FONT, valign: 'middle' },
    )
    const paras = c.comment?.paragraphs.map(paragraphText).filter(Boolean) ?? []
    slide.addText(
      paras.length ? paras.map((t) => ({ text: t, options: { breakLine: true } })) : [{ text: '코멘트가 아직 없습니다.', options: { color: MUTED } }],
      // 코멘트 목표 분량 230~330자(경고 360자 초과)가 14pt로 2.35인치 안에 들어간다.
      { x: 0.5, y: y + 0.47, w: 12.3, h: 2.3, fontFace: FONT, fontSize: 14, color: TEXT, valign: 'top', paraSpaceAfter: 6, margin: 2 },
    )
    if (i < items.length - 1) slide.addShape(pptx.ShapeType.line, { x: 0.5, y: y + 2.82, w: 12.3, h: 0, line: { color: LINE, width: 1 } })
  })
}

function guideSlide(pptx: PptxGenJS, model: ReportModel, items: ReportGuide[], subtitle: string, page: string) {
  const slide = frame(pptx, '자기개발 가이드', `${model.personName} · ${subtitle}`, page)
  items.forEach((g, i) => {
    const y = 1.1 + i * 1.95 // 역량 1개당 쪽의 약 1/3
    const grade = gradeOf(g.score)
    slide.addText(
      [
        { text: g.competency, options: { bold: true, fontSize: 14, color: TEXT } },
        { text: `   ${showScore5(g.score)}점  `, options: { fontSize: 11, color: MUTED } },
        { text: grade ? grade.label : '', options: { fontSize: 11, bold: true, color: grade ? hex(GRADE_COLORS[grade.id].text) : MUTED } },
        ...(g.guide?.definition ? [{ text: `   ${g.guide.definition}`, options: { fontSize: 10, color: MUTED } }] : []),
      ],
      { x: 0.5, y, w: 12.3, h: 0.4, fontFace: FONT, valign: 'middle' },
    )
    const col = (title: string, list: string[], x: number) => {
      slide.addText(
        [
          { text: title, options: { bold: true, fontSize: 12, color: BRAND, breakLine: true } },
          ...(list.length ? list.map((t) => ({ text: t, options: { fontSize: 11, color: TEXT, bullet: true, breakLine: true } })) : [{ text: g.guide ? '(없음)' : '자기개발 가이드가 아직 없습니다.', options: { fontSize: 11, color: MUTED } }]),
        ],
        { x, y: y + 0.42, w: 6.0, h: 1.4, fontFace: FONT, valign: 'top', paraSpaceAfter: 3, margin: 2 },
      )
    }
    col('실천 행동', g.guide?.actions ?? [], 0.5)
    col('현업 적용 과제', g.guide?.tasks ?? [], 6.8)
    if (i < items.length - 1) slide.addShape(pptx.ShapeType.line, { x: 0.5, y: y + 1.88, w: 12.3, h: 0, line: { color: LINE, width: 1 } })
  })
}

/** 보고서 PPT 파일 내용(바이트) */
export async function buildReportPptxBytes(model: ReportModel): Promise<ArrayBuffer> {
  const pptx = new PptxGenJS()
  pptx.layout = 'LAYOUT_WIDE' // 13.33 x 7.5 인치 (16:9)
  pptx.title = `${model.personName} 역량 진단 보고서`
  pptx.company = model.companyName
  const plan = planSlides(model)
  const subtitle = `${model.companyName} · ${model.projectTitle}`
  plan.forEach((p, i) => {
    const page = `${i + 1} / ${plan.length}`
    if (p.kind === 'summary') summarySlide(pptx, model, subtitle, page)
    else if (p.kind === 'comments') commentsSlide(pptx, model, p.items, subtitle, page)
    else guideSlide(pptx, model, p.items, subtitle, page)
  })
  return (await pptx.write({ outputType: 'arraybuffer' })) as ArrayBuffer
}

export async function buildReportPptx(model: ReportModel): Promise<Blob> {
  return new Blob([await buildReportPptxBytes(model)], { type: 'application/vnd.openxmlformats-officedocument.presentationml.presentation' })
}
