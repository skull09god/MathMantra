import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { parseQuestionCsv, QUESTION_CSV_TEMPLATE } from '../../lib/question-csv'

type Topic = { id: string; title: string; subject_id: string }
type Question = { id: string; topic_id: string; stem: string; difficulty: string; status: string; created_at: string }
type Test = { id: string; title: string; type: string; duration_minutes: number; max_attempts: number; status: string; created_at: string }
type ResultRow = { id: string; user_id: string; score_centi: number; correct: number; wrong: number; skipped: number; submitted_at: string | null; tests: { title: string; course_id: string } }
type Props = { client: SupabaseClient; courseId: string; topics: Topic[]; userId: string }

export default function AssessmentManager({ client, courseId, topics, userId }: Props) {
  const [questions, setQuestions] = useState<Question[]>([])
  const [tests, setTests] = useState<Test[]>([])
  const [results, setResults] = useState<ResultRow[]>([])
  const [csvFile, setCsvFile] = useState<File | null>(null)
  const [filterTopicId, setFilterTopicId] = useState('all')
  const [questionTopicId, setQuestionTopicId] = useState('')
  const [stem, setStem] = useState('')
  const [optionTexts, setOptionTexts] = useState(['', '', '', ''])
  const [correctLabel, setCorrectLabel] = useState('A')
  const [explanation, setExplanation] = useState('')
  const [difficulty, setDifficulty] = useState('easy')
  const [marks, setMarks] = useState('1')
  const [negative, setNegative] = useState('0.25')
  const [testTitle, setTestTitle] = useState('')
  const [sectionTitle, setSectionTitle] = useState('General')
  const [testType, setTestType] = useState('full')
  const [duration, setDuration] = useState('60')
  const [maxAttempts, setMaxAttempts] = useState('1')
  const [shuffle, setShuffle] = useState(true)
  const [selectedQuestionIds, setSelectedQuestionIds] = useState<string[]>([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const refresh = useCallback(async () => {
    setLoading(true); setError('')
    const topicIds = topics.map(topic => topic.id)
    if (topicIds.length) {
      const { data, error: questionError } = await client.from('questions')
        .select('id,topic_id,stem,difficulty,status,created_at').in('topic_id', topicIds).eq('status', 'published')
        .order('created_at', { ascending: false })
      if (questionError) setError(questionError.message)
      else setQuestions((data ?? []) as Question[])
    } else setQuestions([])
    const { data: testRows, error: testError } = await client.from('tests')
      .select('id,title,type,duration_minutes,max_attempts,status,created_at')
      .eq('course_id', courseId).order('created_at', { ascending: false })
    if (testError) setError(testError.message)
    else setTests((testRows ?? []) as Test[])
    const { data: resultRows, error: resultError } = await client.from('attempts')
      .select('id,user_id,score_centi,correct,wrong,skipped,submitted_at,tests!inner(title,course_id)')
      .eq('tests.course_id', courseId).in('status', ['submitted', 'expired'])
      .order('submitted_at', { ascending: false }).limit(100)
    if (resultError) setError(resultError.message)
    else setResults((resultRows ?? []) as unknown as ResultRow[])
    setLoading(false)
  }, [client, courseId, topics])

  useEffect(() => {
    const timer = window.setTimeout(() => { void refresh() }, 0)
    return () => window.clearTimeout(timer)
  }, [refresh])

  useEffect(() => {
    if (!topics.length || topics.some(topic => topic.id === questionTopicId)) return
    const timer = window.setTimeout(() => setQuestionTopicId(topics[0].id), 0)
    return () => window.clearTimeout(timer)
  }, [topics, questionTopicId])

  const visibleQuestions = useMemo(
    () => questions.filter(question => filterTopicId === 'all' || question.topic_id === filterTopicId),
    [questions, filterTopicId],
  )

  async function createQuestion(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const topic = topics.find(item => item.id === questionTopicId)
    if (!topic) { setError('Create a topic before adding questions.'); return }
    if (optionTexts.some(value => !value.trim())) { setError('Fill all four answer options.'); return }
    if (new Set(optionTexts.map(value => value.trim())).size !== 4) { setError('Each answer option must be different.'); return }
    if (!Number.isFinite(Number(marks)) || !Number.isFinite(Number(negative)) || Number(marks) < 0 || Number(negative) < 0) { setError('Marks and negative marks must be valid non-negative numbers.'); return }
    setBusy(true); setError(''); setNotice('')
    const { data: question, error: questionError } = await client.from('questions').insert({
      subject_id: topic.subject_id, topic_id: topic.id, difficulty, language: 'EN',
      stem: stem.trim(), explanation: explanation.trim(),
      marks_centi: Math.round(Number(marks) * 100), negative_centi: Math.round(Number(negative) * 100),
      status: 'draft', created_by: userId,
    }).select('id').single()
    if (questionError) { setError(questionError.message); setBusy(false); return }
    const { data: options, error: optionsError } = await client.from('options').insert(optionTexts.map((option, index) => ({
      question_id: question.id, label: String.fromCharCode(65 + index), option_text: option.trim(), position: index,
    }))).select('id,label')
    if (optionsError) {
      await client.from('questions').delete().eq('id', question.id)
      setError(optionsError.message); setBusy(false); return
    }
    const correct = options.find(option => option.label === correctLabel)
    if (!correct) {
      await client.from('questions').delete().eq('id', question.id)
      setError('Could not resolve the selected correct answer option.')
      setBusy(false)
      return
    }
    const { error: keyError } = await client.from('question_keys').insert({ question_id: question.id, correct_option_id: correct.id })
    if (keyError) {
      await client.from('questions').delete().eq('id', question.id)
      setError(keyError.message); setBusy(false); return
    }
    const { error: publishError } = await client.from('questions').update({ status: 'published' }).eq('id', question.id)
    if (publishError) {
      await client.from('questions').delete().eq('id', question.id)
      setError(publishError.message)
    } else {
      setStem(''); setOptionTexts(['', '', '', '']); setExplanation('')
      setNotice('Question published and added to the question bank.')
      await refresh()
    }
    setBusy(false)
  }

  async function importCsv(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!csvFile) return
    if (csvFile.size > 2 * 1024 * 1024) { setError('CSV file must be 2 MB or smaller.'); return }
    setBusy(true); setError(''); setNotice('')
    try {
      const rows = parseQuestionCsv(await csvFile.text())
      const { data, error: importError } = await client.rpc('import_question_batch', {
        p_course_id: courseId, p_filename: csvFile.name, p_rows: rows,
      })
      if (importError) throw importError
      const imported = Number((data as { imported?: number })?.imported ?? rows.length)
      setCsvFile(null)
      const input = document.getElementById('question-csv-file') as HTMLInputElement | null
      if (input) input.value = ''
      setNotice(`${imported} questions imported and published successfully. The entire batch was validated before commit.`)
      await refresh()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'CSV import failed. No questions were committed.')
    } finally { setBusy(false) }
  }

  async function createTest(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!selectedQuestionIds.length) { setError('Select at least one published question.'); return }
    setBusy(true); setError(''); setNotice('')
    const { data: test, error: testError } = await client.from('tests').insert({
      course_id: courseId, title: testTitle.trim(), description: 'Teacher-created assessment.',
      type: testType, duration_minutes: Number(duration), max_attempts: Number(maxAttempts),
      shuffle, status: 'draft', created_by: userId,
    }).select('id').single()
    if (testError) { setError(testError.message); setBusy(false); return }
    const { data: section, error: sectionError } = await client.from('test_sections').insert({
      test_id: test.id, name: sectionTitle.trim() || 'General', position: 0,
    }).select('id').single()
    if (sectionError) {
      await client.from('tests').delete().eq('id', test.id)
      setError(sectionError.message); setBusy(false); return
    }
    const { error: questionsError } = await client.from('test_questions').insert(selectedQuestionIds.map((questionId, index) => ({
      test_id: test.id, section_id: section.id, question_id: questionId, position: index,
    })))
    if (questionsError) {
      await client.from('tests').delete().eq('id', test.id)
      setError(questionsError.message); setBusy(false); return
    }
    const { error: publishError } = await client.from('tests').update({ status: 'published' }).eq('id', test.id)
    if (publishError) {
      await client.from('tests').delete().eq('id', test.id)
      setError(publishError.message)
    } else {
      setTestTitle(''); setSectionTitle('General'); setSelectedQuestionIds([])
      setNotice('Test published. Enrolled students can now start it.')
      await refresh()
    }
    setBusy(false)
  }

  async function changeTestStatus(test: Test) {
    const next = test.status === 'published' ? 'draft' : 'published'
    setBusy(true); setError(''); setNotice('')
    const { error: actionError } = await client.from('tests').update({ status: next }).eq('id', test.id)
    if (actionError) setError(actionError.message)
    else { setNotice(test.title + ' is now ' + next + '.'); await refresh() }
    setBusy(false)
  }

  function toggleQuestion(questionId: string) {
    setSelectedQuestionIds(current => current.includes(questionId) ? current.filter(id => id !== questionId) : [...current, questionId])
  }

  function toggleAllVisible() {
    const visibleIds = visibleQuestions.map(question => question.id)
    const allSelected = visibleIds.length > 0 && visibleIds.every(id => selectedQuestionIds.includes(id))
    setSelectedQuestionIds(current => allSelected ? current.filter(id => !visibleIds.includes(id)) : [...new Set([...current, ...visibleIds])])
  }

  return <section className="assessment-manager">
    <div className="workspace-heading"><div><div className="eyebrow">TEACHER TOOLS</div><h2>Question bank & test builder</h2></div><button className="secondary-button" type="button" onClick={()=>void refresh()} disabled={loading || busy}>Refresh</button></div>
    {error && <p className="form-error" role="alert">{error}</p>}{notice && <p className="form-notice" role="status">{notice}</p>}

    <form className="course-create-form" onSubmit={createQuestion}>
      <h3>Add a multiple-choice question</h3>
      <label>Topic<select value={questionTopicId} onChange={e=>setQuestionTopicId(e.target.value)} required>{topics.map(topic=><option key={topic.id} value={topic.id}>{topic.title}</option>)}</select></label>
      <label>Question<textarea value={stem} onChange={e=>setStem(e.target.value)} required maxLength={10000} rows={3} placeholder="Enter the question statement"/></label>
      <div className="question-authoring-options">{optionTexts.map((value,index)=><label key={index}>Option {String.fromCharCode(65+index)}<input value={value} onChange={e=>setOptionTexts(current=>current.map((item,i)=>i===index?e.target.value:item))} required maxLength={4000}/></label>)}</div>
      <div className="question-authoring-options meta-options">
        <label>Correct answer<select value={correctLabel} onChange={e=>setCorrectLabel(e.target.value)}>{['A','B','C','D'].map(label=><option key={label} value={label}>{label}</option>)}</select></label>
        <label>Difficulty<select value={difficulty} onChange={e=>setDifficulty(e.target.value)}><option value="easy">Easy</option><option value="medium">Medium</option><option value="hard">Hard</option></select></label>
        <label>Marks<input type="number" min="0" max="1000" step="0.25" value={marks} onChange={e=>setMarks(e.target.value)} required/></label>
        <label>Negative marks<input type="number" min="0" max="1000" step="0.25" value={negative} onChange={e=>setNegative(e.target.value)} required/></label>
      </div>
      <label>Explanation<textarea value={explanation} onChange={e=>setExplanation(e.target.value)} rows={2} maxLength={10000}/></label>
      <button className="primary-button compact-button" type="submit" disabled={busy || !topics.length || !stem.trim() || optionTexts.some(value=>!value.trim())}>{busy ? 'Saving…' : 'Publish question'}</button>
    </form>

    <form className="course-create-form" onSubmit={importCsv}>
      <h3>Bulk import questions (CSV)</h3>
      <p className="muted-copy">Use the template columns: topic, question, option_a, option_b, option_c, option_d, correct, difficulty, marks, negative, explanation. Topic must match a topic in this course. Maximum 500 rows per import.</p>
      <a href={`data:text/csv;charset=utf-8,${encodeURIComponent(QUESTION_CSV_TEMPLATE)}`} download="mathmantra-question-template.csv">Download CSV template</a>
      <label>CSV file<input id="question-csv-file" type="file" accept=".csv,text/csv" onChange={event=>setCsvFile(event.target.files?.[0] ?? null)} required/></label>
      <button className="primary-button compact-button" type="submit" disabled={busy || !csvFile || !topics.length}>{busy ? 'Importing…' : 'Validate and import CSV'}</button>
    </form>

    <div className="question-bank-panel">
      <div className="workspace-heading"><div><h3>Published questions ({questions.length})</h3></div><select value={filterTopicId} onChange={e=>setFilterTopicId(e.target.value)}><option value="all">All topics</option>{topics.map(topic=><option key={topic.id} value={topic.id}>{topic.title}</option>)}</select></div>
      {loading ? <p className="muted-copy">Loading question bank…</p> : visibleQuestions.length===0 ? <p className="muted-copy">No questions available for this filter.</p> : <><div className="question-bank-toolbar"><span>{selectedQuestionIds.length} selected for a test</span><button className="tiny-action" type="button" onClick={toggleAllVisible}>{visibleQuestions.every(question=>selectedQuestionIds.includes(question.id))?'Clear visible':'Select visible'}</button></div><div className="question-bank-list">{visibleQuestions.map(question=><label className="question-bank-row" key={question.id}><input type="checkbox" checked={selectedQuestionIds.includes(question.id)} onChange={()=>toggleQuestion(question.id)}/><span><strong>{question.stem}</strong><small>{topics.find(topic=>topic.id===question.topic_id)?.title} · {question.difficulty}</small></span></label>)}</div></>}
    </div>

    <form className="course-create-form test-builder-form" onSubmit={createTest}>
      <h3>Build and publish a test</h3>
      <label>Test title<input value={testTitle} onChange={e=>setTestTitle(e.target.value)} required maxLength={180} placeholder="SSC CGL Mock Test 03"/></label>
      <label>Section name<input value={sectionTitle} onChange={e=>setSectionTitle(e.target.value)} required maxLength={120} placeholder="General / Quantitative Aptitude"/></label>
      <div className="question-authoring-options meta-options">
        <label>Test type<select value={testType} onChange={e=>setTestType(e.target.value)}><option value="full">Full mock</option><option value="sectional">Sectional</option><option value="topic">Topic practice</option><option value="previous_year">Previous year</option></select></label>
        <label>Duration (minutes)<input type="number" min="1" max="600" value={duration} onChange={e=>setDuration(e.target.value)} required/></label>
        <label>Maximum attempts<input type="number" min="1" max="20" value={maxAttempts} onChange={e=>setMaxAttempts(e.target.value)} required/></label>
      </div>
      <label className="inline-check"><input type="checkbox" checked={shuffle} onChange={e=>setShuffle(e.target.checked)}/> Shuffle questions and options for each attempt</label>
      <p className="muted-copy">The test will contain {selectedQuestionIds.length} selected questions in one section. At least one published question is required.</p>
      <button className="primary-button compact-button" type="submit" disabled={busy || !testTitle.trim() || selectedQuestionIds.length===0}>{busy ? 'Publishing…' : 'Create and publish test'}</button>
    </form>

    <div className="question-bank-panel"><h3>Course tests</h3>{tests.length===0?<p className="muted-copy">No tests created yet.</p>:<div className="test-list">{tests.map(test=><article className="test-card" key={test.id}><div className="course-card-top"><span className="course-family">{test.type.replace('_',' ')}</span><span className={'course-status status-'+test.status}>{test.status}</span></div><h3>{test.title}</h3><p>{test.duration_minutes} minutes · {test.max_attempts} attempts</p><button className="secondary-button" type="button" onClick={()=>void changeTestStatus(test)} disabled={busy}>{test.status==='published'?'Unpublish test':'Publish test'}</button></article>)}</div>}</div>

    <div className="question-bank-panel">
      <div className="workspace-heading"><div><h3>Student results</h3><p className="muted-copy">Latest 100 submitted attempts across this course.</p></div><strong>{results.length} results</strong></div>
      {results.length===0 ? <p className="muted-copy">No submitted attempts yet. Results will appear here after students complete a test.</p> :
        <div className="admin-activity-list">{results.map(result=><article className="admin-activity-row" key={result.id}>
          <div><strong>{result.tests.title}</strong><span>Student {result.user_id.slice(0,8)} · {(result.score_centi/100).toFixed(2)} marks · {result.correct} correct · {result.wrong} wrong · {result.skipped} skipped</span></div>
          <time>{result.submitted_at ? new Date(result.submitted_at).toLocaleString() : '—'}</time>
        </article>)}</div>}
    </div>
  </section>
}
