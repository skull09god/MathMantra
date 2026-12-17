import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'

type TestRow = { id: string; title: string; description: string; type: string; duration_minutes: number; max_attempts: number; start_at: string | null; end_at: string | null }
type Option = { id: string; label: string; text: string; image_path: string | null }
type SavedAnswer = { selected_option_id: string | null; marked_for_review: boolean; time_spent_seconds: number } | null
type TestQuestion = { question_id: string; section_id: string; section_name: string; stem: string; stem_image_path: string | null; language: string; difficulty: string; marks_centi: number; negative_centi: number; options: Option[]; saved_answer: SavedAnswer }
type AttemptPayload = { attempt_id: string; started_at: string; expires_at: string; status: string; questions: TestQuestion[]; resumed: boolean }
type AttemptResult = { attempt_id: string; status: string; score_centi: number; correct: number; wrong: number; skipped: number; submitted_at: string }
type ReviewQuestion = { question_id: string; stem: string; explanation: string; selected_option_id: string | null; correct_option_id: string; is_correct: boolean; options: Option[] }
type ReviewPayload = { attempt_id: string; status: string; score_centi: number; correct: number; wrong: number; skipped: number; questions: ReviewQuestion[] }

type Props = { client: SupabaseClient; refreshKey: number }


function secondsUntil(iso: string) {
  return Math.max(0, Math.ceil((new Date(iso).getTime() - Date.now()) / 1000))
}
function formatTime(totalSeconds: number) {
  const minutes = Math.floor(Math.max(0, totalSeconds) / 60)
  const seconds = Math.max(0, totalSeconds) % 60
  return String(minutes).padStart(2, '0') + ':' + String(seconds).padStart(2, '0')
}

export default function TestWorkspace({ client, refreshKey }: Props) {
  const [tests, setTests] = useState<TestRow[]>([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [attempt, setAttempt] = useState<AttemptPayload | null>(null)
  const [result, setResult] = useState<AttemptResult | null>(null)
  const [review, setReview] = useState<ReviewPayload | null>(null)
  const [currentIndex, setCurrentIndex] = useState(0)
  const [selected, setSelected] = useState<Record<string, string | null>>({})
  const [marked, setMarked] = useState<Record<string, boolean>>({})
  const [secondsLeft, setSecondsLeft] = useState(0)
  const submitting = useRef(false)
  const pendingSaves = useRef<Promise<boolean>[]>([])
  const autoSubmitAttempted = useRef(false)

  const loadTests = useCallback(async () => {
    setLoading(true); setError('')
    const { data, error: queryError } = await client.from('tests')
      .select('id,title,description,type,duration_minutes,max_attempts,start_at,end_at')
      .eq('status', 'published').order('created_at', { ascending: false })
    if (queryError) setError(queryError.message) 
    else setTests((data ?? []) as TestRow[])
    setLoading(false)
  }, [client])

  useEffect(() => {
    const timer = window.setTimeout(() => { void loadTests() }, 0)
    return () => window.clearTimeout(timer)
  }, [loadTests, refreshKey])

  const activeQuestion = attempt?.questions[currentIndex]
  const answeredCount = useMemo(() => Object.values(selected).filter(Boolean).length, [selected])
  const markedCount = useMemo(() => Object.values(marked).filter(Boolean).length, [marked])

  const submitAttempt = useCallback(async () => {
    if (!attempt || submitting.current || result) return
    submitting.current = true; setBusy(true); setError('')
    const savesCompleted = await Promise.all([...pendingSaves.current])
    if (savesCompleted.some(saved => !saved)) {
      setError('One or more answers could not be saved. Resolve the save error before submitting.')
      submitting.current = false; setBusy(false)
      return
    }
    const { data, error: submitError } = await client.rpc('submit_test', { p_attempt_id: attempt.attempt_id })
    if (submitError) {
      setError(submitError.message)
      submitting.current = false; setBusy(false)
      return
    }
    const finalResult = data as AttemptResult
    setResult(finalResult)
    if (finalResult.status === 'submitted') {
      const { data: rankData } = await client.rpc('get_attempt_rank', { p_attempt_id: attempt.attempt_id })
      if (rankData && typeof rankData === 'object') setNotice('Rank ' + String((rankData as {rank:number}).rank) + ' of ' + String((rankData as {total:number}).total))
    } else setNotice('The time limit expired. Your saved answers have been graded.')
    submitting.current = false; setBusy(false)
  }, [attempt, client, result])

  useEffect(() => {
    if (!attempt || result) return
    const updateClock = () => {
      const remaining = Math.max(0, Math.ceil((new Date(attempt.expires_at).getTime() - Date.now()) / 1000))
      setSecondsLeft(remaining)
      if (remaining === 0 && !submitting.current && !autoSubmitAttempted.current) { autoSubmitAttempted.current = true; void submitAttempt() }
    }
    const initial = window.setTimeout(updateClock, 0)
    const timer = window.setInterval(updateClock, 1000)
    return () => { window.clearTimeout(initial); window.clearInterval(timer) }
  }, [attempt, result, submitAttempt])

  async function startTest(test: TestRow) {
    setBusy(true); setError(''); setNotice(''); setReview(null); setResult(null); submitting.current = false; autoSubmitAttempted.current = false
    const { data, error: startError } = await client.rpc('start_test', { p_test_id: test.id })
    if (startError) setError(startError.message)
    else {
      const payload = data as AttemptPayload
      setAttempt(payload)
      setSecondsLeft(secondsUntil(payload.expires_at))
      setCurrentIndex(0)
      const selectedAnswers: Record<string, string | null> = {}
      const reviewFlags: Record<string, boolean> = {}
      for (const question of payload.questions) {
        selectedAnswers[question.question_id] = question.saved_answer?.selected_option_id ?? null
        reviewFlags[question.question_id] = question.saved_answer?.marked_for_review ?? false
      }
      setSelected(selectedAnswers); setMarked(reviewFlags)
      setNotice(payload.resumed ? 'Your previous attempt has been restored.' : 'Your attempt has started. Answers save automatically.')
    }
    setBusy(false)
  }

  async function saveAnswer(question: TestQuestion, optionId: string | null, markedForReview: boolean) {
    if (!attempt || result) return false
    const savePromise = (async () => {
      const { error: saveError } = await client.rpc('save_test_answer', {
        p_attempt_id: attempt.attempt_id,
        p_question_id: question.question_id,
        p_selected_option_id: optionId,
        p_marked_for_review: markedForReview,
        p_time_spent_seconds: 0,
      })
      if (saveError) {
        setError('Autosave failed: ' + saveError.message + '. Please retry your selection.')
        return false
      }
      setError('')
      return true
    })()
    pendingSaves.current.push(savePromise)
    const saved = await savePromise
    pendingSaves.current = pendingSaves.current.filter(pending => pending !== savePromise)
    return saved
  }

  async function chooseOption(optionId: string) {
    if (!activeQuestion || result) return
    setSelected(current => ({ ...current, [activeQuestion.question_id]: optionId }))
    await saveAnswer(activeQuestion, optionId, Boolean(marked[activeQuestion.question_id]))
  }

  async function toggleMarked() {
    if (!activeQuestion || result) return
    const next = !marked[activeQuestion.question_id]
    setMarked(current => ({ ...current, [activeQuestion.question_id]: next }))
    await saveAnswer(activeQuestion, selected[activeQuestion.question_id] ?? null, next)
  }

  async function openReview() {
    if (!result || !attempt) return
    setBusy(true); setError('')
    const { data, error: reviewError } = await client.rpc('get_attempt_review', { p_attempt_id: attempt.attempt_id })
    if (reviewError) setError(reviewError.message)
    else setReview(data as ReviewPayload)
    setBusy(false)
  }

  function leaveAttempt() {
    setAttempt(null); setResult(null); setReview(null); setNotice(''); setError(''); submitting.current = false; autoSubmitAttempted.current = false
    void loadTests()
  }

  if (attempt && result) return <section className="workspace-section test-workspace">
    <div className="workspace-heading"><div><div className="eyebrow">TEST RESULT</div><h2>{result.status === 'submitted' ? 'Test submitted' : 'Time expired'}</h2></div><button className="secondary-button" onClick={leaveAttempt}>Back to tests</button></div>
    <div className="result-grid"><div><strong>{(result.score_centi / 100).toFixed(2)}</strong><span>Score</span></div><div><strong>{result.correct}</strong><span>Correct</span></div><div><strong>{result.wrong}</strong><span>Wrong</span></div><div><strong>{result.skipped}</strong><span>Skipped</span></div></div>
    {notice && <p className="form-notice" role="status">{notice}</p>}{error && <p className="form-error" role="alert">{error}</p>}
    {!review ? <button className="primary-button compact-button" onClick={()=>void openReview()} disabled={busy}>{busy ? 'Loading review…' : 'Review answers'}</button> : <div className="review-list">{review.questions.map((question,index)=><article className="review-card" key={question.question_id}><div className="review-card-heading"><strong>Question {index+1}</strong><span className={question.is_correct ? 'answer-correct' : 'answer-incorrect'}>{question.is_correct ? 'Correct' : question.selected_option_id ? 'Incorrect' : 'Skipped'}</span></div><p>{question.stem}</p><div className="review-options">{question.options.map(option=><div className={'review-option ' + (option.id === question.correct_option_id ? 'is-correct' : option.id === question.selected_option_id ? 'is-selected-wrong' : '')} key={option.id}>{option.label}. {option.text}{option.id === question.correct_option_id ? ' — Correct answer' : option.id === question.selected_option_id ? ' — Your answer' : ''}</div>)}</div>{question.explanation && <p className="review-explanation">{question.explanation}</p>}</article>)}</div>}
  </section>

  if (attempt) return <section className="workspace-section test-workspace">
    <div className="test-topbar"><div><div className="eyebrow">LIVE ASSESSMENT</div><h2>Question {currentIndex+1} of {attempt.questions.length}</h2></div><div className={'test-timer ' + (secondsLeft < 300 ? 'timer-warning' : '')}><span>TIME LEFT</span><strong>{formatTime(secondsLeft)}</strong></div></div>
    <div className="test-progress"><span style={{width: (attempt.questions.length ? (answeredCount/attempt.questions.length)*100 : 0)+'%'}}/></div>
    <div className="test-layout">
      <main className="question-panel">
        {activeQuestion && <><div className="question-meta"><span>{activeQuestion.section_name}</span><span>{activeQuestion.difficulty}</span><span>{(activeQuestion.marks_centi/100).toFixed(2)} marks · −{(activeQuestion.negative_centi/100).toFixed(2)}</span></div><h3>{activeQuestion.stem}</h3>{activeQuestion.stem_image_path && <p className="muted-copy">Question image: {activeQuestion.stem_image_path}</p>}
          <div className="answer-options">{activeQuestion.options.map(option=><button type="button" className={'answer-option ' + (selected[activeQuestion.question_id] === option.id ? 'option-selected' : '')} key={option.id} onClick={()=>void chooseOption(option.id)} disabled={busy}><span>{option.label}</span>{option.text}</button>)}</div>
          <div className="question-actions"><button className="secondary-button" type="button" onClick={()=>void toggleMarked()}>{marked[activeQuestion.question_id] ? 'Remove review mark' : 'Mark for review'}</button><div><button className="secondary-button" type="button" onClick={()=>setCurrentIndex(index=>Math.max(0,index-1))} disabled={currentIndex===0}>Previous</button><button className="primary-button compact-button" type="button" onClick={()=>setCurrentIndex(index=>Math.min(attempt.questions.length-1,index+1))} disabled={currentIndex===attempt.questions.length-1}>Next</button></div></div>
        </>}
      </main>
      <aside className="question-navigator"><strong>Question palette</strong><div className="question-number-grid">{attempt.questions.map((question,index)=><button type="button" key={question.question_id} className={(index===currentIndex?'current ':'')+(selected[question.question_id]?'answered ':'')+(marked[question.question_id]?'marked':'')} onClick={()=>setCurrentIndex(index)} aria-label={'Go to question '+(index+1)}>{index+1}</button>)}</div><div className="palette-legend"><span>Answered: {answeredCount}</span><span>Review: {markedCount}</span></div><button className="submit-test-button" type="button" onClick={()=>{if(window.confirm('Submit this test now? You cannot change answers after submission.')) void submitAttempt()}} disabled={busy}>{busy ? 'Submitting…' : 'Submit test'}</button></aside>
    </div>
    {error && <p className="form-error" role="alert">{error}</p>}
  </section>

  return <section className="workspace-section test-workspace">
    <div className="workspace-heading"><div><div className="eyebrow">ASSESSMENTS</div><h2>Mock tests & practice</h2></div><button className="secondary-button" type="button" onClick={()=>void loadTests()} disabled={loading}>Refresh tests</button></div>
    {error && <p className="form-error" role="alert">{error}</p>}{notice && <p className="form-notice" role="status">{notice}</p>}
    {loading ? <p className="muted-copy">Loading published tests…</p> : tests.length === 0 ? <div className="empty-state"><strong>No published tests available</strong><span>Enroll in a course and check again when your teacher publishes a test.</span></div> : <div className="test-list">{tests.map(test=><article className="test-card" key={test.id}><div className="course-card-top"><span className="course-family">{test.type.replace('_',' ')}</span><span className="course-status">{test.duration_minutes} minutes</span></div><h3>{test.title}</h3><p>{test.description}</p><div className="test-card-footer"><span>Up to {test.max_attempts} attempts</span><button className="primary-button compact-button" type="button" onClick={()=>void startTest(test)} disabled={busy}>{busy ? 'Starting…' : 'Start / resume'}</button></div></article>)}</div>}
  </section>
}
