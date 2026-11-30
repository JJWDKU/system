import { useState } from 'react'
import FileImport from '../ui/FileImport'
import { groupIssues, parsePreprocessReview, type IssueTone } from '../../lib/pipelineFiles'
import { useStore } from '../../store/context'

// 전처리 도구(ai_work의 preprocess.py)가 평가결과 엑셀에서 찾은 문제(preprocess_review.json)를 보여 준다.
// 같은 유형·사유는 한 줄로 묶어 반복되는 참고 항목에 중요한 경고가 묻히지 않게 한다.
// TODO(서버 연결 후): 서버를 추후 OpenRouter로 연결하면 파일 가져오기 대신 서버에서 받는다.
const TONE: Record<IssueTone, { label: string; alert: string; badge: string }> = {
  error: { label: '오류', alert: 'c-alert--error', badge: 'c-badge--low' },
  warn: { label: '경고', alert: 'c-alert--warn', badge: 'c-badge--mid' },
  info: { label: '참고', alert: 'c-alert--info', badge: 'c-badge--none' },
}

export default function PreprocessSection() {
  const { activeProject: project, patchActive } = useStore()
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [showInfo, setShowInfo] = useState(false)
  if (!project) return null

  const issues = project.pipeline.preprocessReview
  const groups = groupIssues(issues ?? [])
  const shown = showInfo ? groups : groups.filter((g) => g.tone !== 'info')
  const countOf = (tone: IssueTone) => groups.filter((g) => g.tone === tone).reduce((a, g) => a + g.건수, 0)

  async function onFiles(files: File[]) {
    const file = files[0]
    const res = parsePreprocessReview(await file.text())
    if (!res.ok) {
      setMsg({ ok: false, text: `${file.name}: ${res.error}` })
      return
    }
    patchActive((p) => ({ pipeline: { ...p.pipeline, preprocessReview: res.data } }))
    setMsg({ ok: true, text: `${file.name}: 문제 ${res.data.length}건을 가져왔습니다.` })
  }

  return (
    <>
      <FileImport
        title="엑셀 전처리 결과 가져오기"
        description={
          <>
            전처리 도구(<code>ai_work</code>의 <code>preprocess.py</code>)가 실제 평가결과 엑셀(평가자별 행, 점수 근거)에서 찾은 문제 목록 <code>preprocess_review.json</code>을
            가져옵니다. 파일은 이 브라우저 안에서만 읽고 서버로 보내지 않습니다.
          </>
        }
        buttonLabel="preprocess_review.json 선택"
        accept=".json,application/json"
        onFiles={onFiles}
      >
        {msg && (
          <p className={`c-alert ${msg.ok ? 'c-alert--ok' : 'c-alert--error'}`} role={msg.ok ? 'status' : 'alert'}>
            {msg.text}
          </p>
        )}
      </FileImport>

      {issues && (
        <section className="c-card">
          <div className="c-row c-row--between">
            <h2 className="c-card__title">엑셀 전처리 검증</h2>
            <div className="c-row">
              <span className="c-badge c-badge--low">오류 {countOf('error')}건</span>
              <span className="c-badge c-badge--mid">경고 {countOf('warn')}건</span>
              <span className="c-badge c-badge--none">참고 {countOf('info')}건</span>
              <button
                className="c-button c-button--small c-button--danger"
                onClick={() => {
                  patchActive((p) => ({ pipeline: { ...p.pipeline, preprocessReview: undefined } }))
                  setMsg(null)
                }}
              >
                지우기
              </button>
            </div>
          </div>
          <label className="c-check">
            <input type="checkbox" checked={showInfo} onChange={(e) => setShowInfo(e.target.checked)} />
            참고 항목도 보기
          </label>

          {!shown.length ? (
            <p className="c-alert c-alert--ok">{groups.length ? '오류와 경고가 없습니다. 참고 항목만 있습니다.' : '전처리에서 찾은 문제가 없습니다.'}</p>
          ) : (
            <div className="c-check-list">
              {shown.map((g) => (
                <details key={`${g.유형}|${g.사유}`} className="c-details">
                  <summary>
                    <span className="c-row">
                      <span className={`c-badge ${TONE[g.tone].badge}`}>{g.유형}</span>
                      <span>{g.사유}</span>
                      {g.건수 > 1 && <span className="u-muted u-small">{g.건수}건</span>}
                    </span>
                    {g.위치.length > 0 && <span className="u-muted u-small">{g.위치.slice(0, 2).join(' · ')}{g.위치.length > 2 ? ' …' : ''}</span>}
                  </summary>
                  {g.위치.length > 0 && (
                    <div className="c-details__body u-small">
                      {g.위치.map((w, i) => (
                        <span key={`${w}|${i}`}>{w}</span>
                      ))}
                    </div>
                  )}
                </details>
              ))}
            </div>
          )}
          <p className="c-card__text u-small">
            누락·형식 오류는 엑셀에서 고쳐야 하는 오류, 평가자 엄격도 차이·이름 불일치 의심은 확인할 경고입니다. 평가자 엄격도 차이는 평가한 대상자가 달라서 생긴 것일 수도 있습니다.
          </p>
        </section>
      )}
    </>
  )
}
