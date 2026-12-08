import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'

type Topic = { id: string; title: string; subject_id: string }
type Question = { id: string; topic_id: string; stem: string; difficulty: string; status: string; created_at: string }
type Test = { id: string; title: string; type: string; duration_minutes: number; max_attempts: number; status: string; created_at: string }
type Props = { client: SupabaseClient; courseId: string; topics: Topic[]; userId: string }

export default function AssessmentManager({ client, courseId, topics, userId }: Props) {
  const [questions, setQuestions] = useState<Question[]>([])
  const [tests, setTests] = useState<Test[]>([])
  const [filterTopicId, setFilterTopicId] = useState('all')
  const [questionTopicId, setQuestionTopicId] = useState('')
  const [stem, setStem] = useState('')
  const [optionTexts, setOptionTexts] = useState(['', '', '', ''])
  const [correctLabel, setCorrectLabel] = useState('A')
  const [explanation, setExplanation] = useState('')
  const [csvText, setCsvText] = useState('')
  const [csvPreview, setCsvPreview] = useState<Array<{stem:string; options:string[]; correct:string; explanation:string; difficulty:string; marks:number; negative:number}>>([])
  const [difficulty, setDifficulty] = useState('easy')
  const [marks, setMarks] = useState('1')
  const [negative, setNegative] = useState('0.25')
  const [testTitle, setTestTitle] = useState('')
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

  function parseCsv(text: string): string[][] {
    const rows: string[][] = []
    let row: string[] = [], cell = '', quoted = false
    for (let i = 0; i < text.length; i++) {
      const char = text[i]
      if (char === '"') {
        if (quoted && text[i + 1] === '"') { cell += '"'; i++ }
        else quoted = !quoted
      } else if (char === ',' && !quoted) { row.push(cell.trim()); cell = '' }
      else if ((char === '\\n' || char === '\\r') && !quoted) {
        if (char === '\\r' && text[i + 1] === '\\n') i++
        row.push(cell.trim()); cell = ''
        if (row.some(value => value !== '')) rows.push(row)
        row = []
      } else cell += char
    }
    if (quoted) throw new Error('CSV contains an unclosed quoted field.')
    row.push(cell.trim())
    if (row.some(value => value !== '')) rows.push(row)
    return rows
  }

  function previewCsv() {
    setError(''); setNotice('')
    try {
      const rows = parseCsv(csvText)
      if (rows.length < 2) throw new Error('Paste a header row and at least one question.')
      const headers = rows[0].map(value => value.toLowerCase().replace(/\\s+/g, '_'))
      const required = ['question','option_a','option_b','option_c','option_d','correct_answer']
      const missing = required.filter(name => !headers.includes(name))
      if (missing.length) throw new Error('Missing CSV columns: ' + missing.join(', '))
      if (rows.length - 1 > 500) throw new Error('Import is limited to 500 questions per batch.')
      const at = (row:string[], key:string, fallback='') => { const index=headers.indexOf(key); return index < 0 ? fallback : (row[index] ?? fallback).trim() }
      const parsed = rows.slice(1).map((row,index) => {
        const options = ['a','b','c','d'].map(letter=>at(row,'option_'+letter))
        const correct = at(row,'correct_answer').toUpperCase()
        const difficulty = (at(row,'difficulty','easy') || 'easy').toLowerCase()
        const marks = Number(at(row,'marks','1') || 1), negative = Number(at(row,'negative_marks','0') || 0)
        if (!at(row,'question')) throw new Error('Row '+(index+2)+': question is empty.')
        if (options.some(value=>!value) || new Set(options).size !== 4) throw new Error('Row '+(index+2)+': provide four different non-empty options.')
        if (!['A','B','C','D'].includes(correct)) throw new Error('Row '+(index+2)+': correct_answer must be A, B, C or D.')
        if (!['easy','medium','hard'].includes(difficulty)) throw new Error('Row '+(index+2)+': difficulty must be easy, medium or hard.')
        if (!Number.isFinite(marks)||marks<0||!Number.isFinite(negative)||negative<0) throw new Error('Row '+(index+2)+': marks must be non-negative numbers.')
        return {stem:at(row,'question'),options,correct,explanation:at(row,'explanation'),difficulty,marks,negative}
      })
      setCsvPreview(parsed)
      setNotice(parsed.length+' questions passed validation. Review the preview before importing.')
    } catch (caught) { setCsvPreview([]); setError(caught instanceof Error ? caught.message : 'Could not parse CSV.') }
  }

  async function importCsvQuestions() {
    const topic = topics.find(item=>item.id===questionTopicId)
    if (!topic || !csvPreview.length) return
    setBusy(true); setError(''); setNotice('')
    const {data:batch,error:batchError}=await client.from('import_batches').insert({uploaded_by:userId,filename:'pasted-questions.csv',total_rows:csvPreview.length,ok_rows:csvPreview.length,error_rows:0,status:'previewed'}).select('id').single()
    if(batchError){setError(batchError.message);setBusy(false);return}
    const created:string[]=[]
    for(const item of csvPreview){
      const {data:q,error:qError}=await client.from('questions').insert({subject_id:topic.subject_id,topic_id:topic.id,difficulty:item.difficulty,language:'EN',stem:item.stem,explanation:item.explanation,marks_centi:Math.round(item.marks*100),negative_centi:Math.round(item.negative*100),import_batch_id:batch.id,status:'draft',created_by:userId}).select('id').single()
      if(qError||!q){setError('Import stopped: '+(qError?.message??'Question creation failed')+'. '+created.length+' questions were imported before the error.');break}
      created.push(q.id)
      const {data:opts,error:optError}=await client.from('options').insert(item.options.map((option,index)=>({question_id:q.id,label:String.fromCharCode(65+index),option_text:option,position:index}))).select('id,label')
      if(optError||!opts){await client.from('questions').delete().eq('id',q.id);created.pop();setError('Import stopped: '+(optError?.message??'Option creation failed')+'.');break}
      const correct=opts.find(option=>option.label===item.correct)
      const {error:keyError}=await client.from('question_keys').insert({question_id:q.id,correct_option_id:correct?.id})
      if(keyError){await client.from('questions').delete().eq('id',q.id);created.pop();setError('Import stopped: '+keyError.message);break}
      const {error:publishError}=await client.from('questions').update({status:'published'}).eq('id',q.id)
      if(publishError){await client.from('questions').delete().eq('id',q.id);created.pop();setError('Import stopped: '+publishError.message);break}
    }
    await client.from('import_batches').update({ok_rows:created.length,error_rows:csvPreview.length-created.length,status:created.length===csvPreview.length?'committed':'previewed'}).eq('id',batch.id)
    if(created.length){setNotice('Imported '+created.length+' of '+csvPreview.length+' questions.');setCsvText('');setCsvPreview([]);await refresh()}
    setBusy(false)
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
      test_id: test.id, name: 'General', position: 0,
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
      setTestTitle(''); setSelectedQuestionIds([])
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

    <div className="course-create-form">
      <h3>Bulk import questions (CSV)</h3>
      <p className="muted-copy">Choose a topic, paste CSV rows, preview validation, then import up to 500 multiple-choice questions.</p>
      <label>Import topic<select value={questionTopicId} onChange={e=>setQuestionTopicId(e.target.value)} required>{topics.map(topic=><option key={topic.id} value={topic.id}>{topic.title}</option>)}</select></label>
      <label>CSV content<textarea value={csvText} onChange={e=>setCsvText(e.target.value)} rows={7} placeholder={'question,option_a,option_b,option_c,option_d,correct_answer,explanation,difficulty,marks,negative_marks\\nWhat is 2+2?,3,4,5,6,B,Basic addition,easy,1,0.25'}/></label>
      <div className="session-actions"><button className="secondary-button" type="button" onClick={previewCsv} disabled={busy||!csvText.trim()}>Validate & preview</button><button className="primary-button compact-button" type="button" onClick={()=>void importCsvQuestions()} disabled={busy||!csvPreview.length||!questionTopicId}>{busy?'Importing…':'Import '+csvPreview.length+' questions'}</button></div>
      {csvPreview.length>0 && <p className="muted-copy">Preview: {csvPreview.length} valid questions. First question: {csvPreview[0].stem}</p>}
    </div>

    <div className="question-bank-panel">
      <div className="workspace-heading"><div><h3>Published questions ({questions.length})</h3></div><select value={filterTopicId} onChange={e=>setFilterTopicId(e.target.value)}><option value="all">All topics</option>{topics.map(topic=><option key={topic.id} value={topic.id}>{topic.title}</option>)}</select></div>
      {loading ? <p className="muted-copy">Loading question bank…</p> : visibleQuestions.length===0 ? <p className="muted-copy">No questions available for this filter.</p> : <><div className="question-bank-toolbar"><span>{selectedQuestionIds.length} selected for a test</span><button className="tiny-action" type="button" onClick={toggleAllVisible}>{visibleQuestions.every(question=>selectedQuestionIds.includes(question.id))?'Clear visible':'Select visible'}</button></div><div className="question-bank-list">{visibleQuestions.map(question=><label className="question-bank-row" key={question.id}><input type="checkbox" checked={selectedQuestionIds.includes(question.id)} onChange={()=>toggleQuestion(question.id)}/><span><strong>{question.stem}</strong><small>{topics.find(topic=>topic.id===question.topic_id)?.title} · {question.difficulty}</small></span></label>)}</div></>}
    </div>

    <form className="course-create-form test-builder-form" onSubmit={createTest}>
      <h3>Build and publish a test</h3>
      <label>Test title<input value={testTitle} onChange={e=>setTestTitle(e.target.value)} required maxLength={180} placeholder="SSC CGL Mock Test 03"/></label>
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
  </section>
}
