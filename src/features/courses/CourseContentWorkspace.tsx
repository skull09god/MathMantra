import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import AssessmentManager from '../tests/AssessmentManager'
import { canManageCourse } from './course-access'

type Role = 'student' | 'teacher' | 'admin'
type Course = { id: string; title: string; description: string; created_by: string }
type Subject = { id: string; course_id: string; title: string; slug: string; description: string; status: string; position: number }
type Topic = { id: string; subject_id: string; title: string; slug: string; description: string; status: string; position: number }
type Video = { id: string; title: string; youtube_id: string; status: string }
type LiveSession = { id: string; title: string; scheduled_at: string; youtube_id: string; meeting_url: string | null; recording_youtube_id: string | null; status: 'scheduled' | 'live' | 'ended' | 'cancelled' }
type Resource = { id: string; title: string; file_path: string; size_bytes: number }
type Announcement = { id: string; title: string; body: string; created_at: string }

type Props = { client: SupabaseClient; course: Course; role: Role; userId: string; onBack: () => void }

function slugify(value: string) {
  return value.toLowerCase().trim().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
}
function youtubeId(value: string) {
  const trimmed = value.trim()
  if (/^[A-Za-z0-9_-]{11}$/.test(trimmed)) return trimmed
  try {
    const url = new URL(trimmed)
    const id = url.hostname.includes('youtu.be') ? url.pathname.slice(1).split('/')[0]
      : url.searchParams.get('v') || url.pathname.split('/').filter(Boolean).pop() || ''
    return /^[A-Za-z0-9_-]{11}$/.test(id) ? id : ''
  } catch { return '' }
}

export default function CourseContentWorkspace({ client, course, role, userId, onBack }: Props) {
  // Course ownership grants editing rights to teachers only; students must never inherit staff UI.
  const canManage = canManageCourse(role, course.created_by, userId)
  const [subjects, setSubjects] = useState<Subject[]>([])
  const [topics, setTopics] = useState<Topic[]>([])
  const [activeTopicId, setActiveTopicId] = useState('')
  const [topicVideos, setTopicVideos] = useState<Video[]>([])
  const [sessions, setSessions] = useState<LiveSession[]>([])
  const [resources, setResources] = useState<Resource[]>([])
  const [announcements, setAnnouncements] = useState<Announcement[]>([])
  const [downloadUrls, setDownloadUrls] = useState<Record<string, string>>({})
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [subjectTitle, setSubjectTitle] = useState('')
  const [subjectDescription, setSubjectDescription] = useState('')
  const [topicSubjectId, setTopicSubjectId] = useState('')
  const [topicTitle, setTopicTitle] = useState('')
  const [topicDescription, setTopicDescription] = useState('')
  const [videoTitle, setVideoTitle] = useState('')
  const [videoUrl, setVideoUrl] = useState('')
  const [sessionTitle, setSessionTitle] = useState('')
  const [sessionUrl, setSessionUrl] = useState('')
  const [meetingUrl, setMeetingUrl] = useState('')
  const [recordingUrl, setRecordingUrl] = useState('')
  const [recordingSessionId, setRecordingSessionId] = useState('')
  const [sessionTime, setSessionTime] = useState('')
  const [pdfFile, setPdfFile] = useState<File | null>(null)
  const [announcementTitle, setAnnouncementTitle] = useState('')
  const [announcementBody, setAnnouncementBody] = useState('')

  const refreshStructure = useCallback(async () => {
    setLoading(true); setError('')
    const subjectQuery = client.from('subjects')
      .select('id,course_id,title,slug,description,status,position').eq('course_id', course.id)
    const { data: subjectRows, error: subjectError } = role === 'student'
      ? await subjectQuery.eq('status', 'published').order('position')
      : await subjectQuery.order('position')
    if (subjectError) setError(subjectError.message)
    const nextSubjects = (subjectRows ?? []) as Subject[]
    setSubjects(nextSubjects)
    if (nextSubjects.length) {
      setTopicSubjectId(current => nextSubjects.some(subject => subject.id === current) ? current : nextSubjects[0].id)
      const topicQuery = client.from('topics')
        .select('id,subject_id,title,slug,description,status,position')
        .in('subject_id', nextSubjects.map(subject => subject.id))
      const { data: topicRows, error: topicError } = role === 'student'
        ? await topicQuery.eq('status', 'published').order('position')
        : await topicQuery.order('position')
      if (topicError) setError(topicError.message)
      const nextTopics = (topicRows ?? []) as Topic[]
      setTopics(nextTopics)
      setActiveTopicId(current => current && nextTopics.some(topic => topic.id === current) ? current : nextTopics[0]?.id ?? '')
    } else {
      setTopics([]); setActiveTopicId(''); setTopicSubjectId('')
    }
    const { data: announcementRows, error: announcementError } = await client.from('announcements')
      .select('id,title,body,created_at').eq('course_id', course.id).order('created_at', { ascending: false })
    if (announcementError) setError(announcementError.message)
    else setAnnouncements((announcementRows ?? []) as Announcement[])
    setLoading(false)
  }, [client, course.id, role])

  const refreshTopicContent = useCallback(async () => {
    if (!activeTopicId) { setTopicVideos([]); setSessions([]); setResources([]); return }
    const [videoResult, sessionResult, resourceResult] = await Promise.all([
      (role === 'student'
        ? client.from('videos').select('id,title,youtube_id,status').eq('topic_id', activeTopicId).eq('status', 'published')
        : client.from('videos').select('id,title,youtube_id,status').eq('topic_id', activeTopicId)).order('created_at', { ascending: false }),
      client.from('live_sessions').select('id,title,scheduled_at,youtube_id,meeting_url,recording_youtube_id,status').eq('topic_id', activeTopicId).order('scheduled_at', { ascending: false }),
      (role === 'student'
        ? client.from('resources').select('id,title,file_path,size_bytes').eq('topic_id', activeTopicId).eq('status', 'published')
        : client.from('resources').select('id,title,file_path,size_bytes').eq('topic_id', activeTopicId)).order('created_at', { ascending: false }),
    ])
    if (videoResult.error) setError(videoResult.error.message); else setTopicVideos((videoResult.data ?? []) as Video[])
    if (sessionResult.error) setError(sessionResult.error.message); else setSessions((sessionResult.data ?? []) as LiveSession[])
    if (resourceResult.error) setError(resourceResult.error.message); else setResources((resourceResult.data ?? []) as Resource[])
  }, [client, activeTopicId, role])

  useEffect(() => {
    const timer = window.setTimeout(() => { void refreshStructure() }, 0)
    return () => window.clearTimeout(timer)
  }, [refreshStructure])
  useEffect(() => {
    const timer = window.setTimeout(() => { void refreshTopicContent() }, 0)
    return () => window.clearTimeout(timer)
  }, [refreshTopicContent])

  const activeTopic = useMemo(() => topics.find(topic => topic.id === activeTopicId) ?? null, [topics, activeTopicId])

  async function createSubject(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!canManage) return
    setBusy(true); setError(''); setNotice('')
    const { error: actionError } = await client.from('subjects').insert({
      course_id: course.id, title: subjectTitle.trim(), slug: slugify(subjectTitle),
      description: subjectDescription.trim(), position: subjects.length + 1, status: 'draft',
    })
    if (actionError) setError(actionError.message)
    else { setSubjectTitle(''); setSubjectDescription(''); setNotice('Subject created as a draft.'); await refreshStructure() }
    setBusy(false)
  }

  async function createTopic(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!canManage || !topicSubjectId) return
    setBusy(true); setError(''); setNotice('')
    const { data, error: actionError } = await client.from('topics').insert({
      subject_id: topicSubjectId, title: topicTitle.trim(), slug: slugify(topicTitle),
      description: topicDescription.trim(), position: topics.filter(topic => topic.subject_id === topicSubjectId).length + 1, status: 'draft',
    }).select('id').single()
    if (actionError) setError(actionError.message)
    else { setTopicTitle(''); setTopicDescription(''); setNotice('Topic created as a draft.'); await refreshStructure(); if (data?.id) setActiveTopicId(data.id) }
    setBusy(false)
  }

  async function changePublishStatus(table: 'subjects' | 'topics', item: Subject | Topic) {
    if (!canManage) return
    const next = item.status === 'published' ? 'draft' : 'published'
    setBusy(true); setError(''); setNotice('')
    const { error: actionError } = await client.from(table).update({ status: next }).eq('id', item.id)
    if (actionError) setError(actionError.message)
    else { setNotice(item.title + ' is now ' + next + '.'); await refreshStructure() }
    setBusy(false)
  }

  async function createVideo(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!canManage || !activeTopic) return
    const id = youtubeId(videoUrl)
    if (!id) { setError('Enter a valid YouTube video URL or 11-character video ID.'); return }
    setBusy(true); setError(''); setNotice('')
    const { error: actionError } = await client.from('videos').insert({ topic_id: activeTopic.id, title: videoTitle.trim(), youtube_id: id, status: 'published', created_by: userId })
    if (actionError) setError(actionError.message)
    else { setVideoTitle(''); setVideoUrl(''); setNotice('Video added to this topic.'); await refreshTopicContent() }
    setBusy(false)
  }

  async function createSession(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!canManage || !activeTopic) return
    const id = youtubeId(sessionUrl)
    if (!id) { setError('Enter a valid YouTube live-stream URL or video ID.'); return }
    if (meetingUrl.trim() && !/^https?:\/\//i.test(meetingUrl.trim())) { setError('Enter a valid Google Meet or other meeting URL beginning with https://'); return }
    const scheduledAt = new Date(sessionTime)
    if (!sessionTime || Number.isNaN(scheduledAt.getTime())) { setError('Choose a valid class date and time.'); return }
    setBusy(true); setError(''); setNotice('')
    const { error: actionError } = await client.from('live_sessions').insert({
      topic_id: activeTopic.id, title: sessionTitle.trim(), scheduled_at: scheduledAt.toISOString(),
      youtube_id: id, meeting_url: meetingUrl.trim() || null, status: 'scheduled', created_by: userId,
    })
    if (actionError) setError(actionError.message)
    else { setSessionTitle(''); setSessionUrl(''); setMeetingUrl(''); setSessionTime(''); setNotice('Live session scheduled.'); await refreshTopicContent() }
    setBusy(false)
  }

  async function changeSessionStatus(session: LiveSession, status: LiveSession['status']) {
    if (!canManage) return
    setBusy(true); setError(''); setNotice('')
    const { error: actionError } = await client.from('live_sessions').update({ status }).eq('id', session.id)
    if (actionError) setError(actionError.message)
    else { setNotice('Session status updated.'); await refreshTopicContent() }
    setBusy(false)
  }

  async function saveRecording(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!canManage || !recordingSessionId) return
    const id = youtubeId(recordingUrl)
    if (!id) { setError('Enter a valid YouTube recording URL or video ID.'); return }
    setBusy(true); setError(''); setNotice('')
    const { error: updateError } = await client.from('live_sessions')
      .update({ recording_youtube_id: id, status: 'ended' }).eq('id', recordingSessionId)
    if (updateError) setError(updateError.message)
    else { setRecordingUrl(''); setRecordingSessionId(''); setNotice('Recording attached and class marked as ended.'); await refreshTopicContent() }
    setBusy(false)
  }

  async function uploadPdf(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!canManage || !activeTopic || !pdfFile) return
    if (pdfFile.type !== 'application/pdf' || pdfFile.size < 5 || pdfFile.size > 10 * 1024 * 1024) {
      setError('Choose a PDF file smaller than 10 MB.'); return
    }
    const signature = await pdfFile.slice(0, 5).text()
    if (signature !== '%PDF-') { setError('The selected file does not have a valid PDF signature.'); return }
    setBusy(true); setError(''); setNotice('')
    const path = activeTopic.id + '/' + crypto.randomUUID() + '.pdf'
    const { error: uploadError } = await client.storage.from('course-resources').upload(path, pdfFile, { contentType: 'application/pdf', upsert: false })
    if (uploadError) { setError(uploadError.message); setBusy(false); return }
    const { error: rowError } = await client.from('resources').insert({
      topic_id: activeTopic.id, title: pdfFile.name.replace(/\.pdf$/i, ''), file_path: path,
      size_bytes: pdfFile.size, content_type: 'application/pdf', status: 'published', created_by: userId,
    })
    if (rowError) {
      await client.storage.from('course-resources').remove([path])
      setError(rowError.message)
    } else { setPdfFile(null); setNotice('PDF uploaded and published.'); await refreshTopicContent() }
    setBusy(false)
  }

  async function prepareDownload(resource: Resource) {
    setBusy(true); setError('')
    const { data, error: signedError } = await client.storage.from('course-resources').createSignedUrl(resource.file_path, 3600)
    if (signedError) setError(signedError.message)
    else if (data?.signedUrl) setDownloadUrls(current => ({ ...current, [resource.id]: data.signedUrl }))
    setBusy(false)
  }

  async function createAnnouncement(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!canManage) return
    setBusy(true); setError(''); setNotice('')
    const { error: actionError } = await client.from('announcements').insert({
      course_id: course.id, title: announcementTitle.trim(), body: announcementBody.trim(), created_by: userId,
    })
    if (actionError) setError(actionError.message)
    else { setAnnouncementTitle(''); setAnnouncementBody(''); setNotice('Announcement published.'); await refreshStructure() }
    setBusy(false)
  }

  return <section className="course-content-workspace">
    <div className="workspace-heading"><div><div className="eyebrow">{course.title}</div><h2>Course content</h2></div><button className="secondary-button" type="button" onClick={onBack}>Back to courses</button></div>
    {error && <p className="form-error" role="alert">{error}</p>}{notice && <p className="form-notice" role="status">{notice}</p>}

    {canManage && <div className="content-authoring-grid">
      <form className="course-create-form" onSubmit={createSubject}>
        <h3>Add subject</h3><label>Subject name<input value={subjectTitle} onChange={e=>setSubjectTitle(e.target.value)} required maxLength={120}/></label>
        <label>Description<textarea value={subjectDescription} onChange={e=>setSubjectDescription(e.target.value)} rows={2} maxLength={1000}/></label>
        <button className="primary-button compact-button" disabled={busy || !subjectTitle.trim()}>Create subject</button>
      </form>
      <form className="course-create-form" onSubmit={createTopic}>
        <h3>Add topic</h3><label>Subject<select value={topicSubjectId} onChange={e=>setTopicSubjectId(e.target.value)} required>{subjects.map(subject=><option key={subject.id} value={subject.id}>{subject.title}</option>)}</select></label>
        <label>Topic name<input value={topicTitle} onChange={e=>setTopicTitle(e.target.value)} required maxLength={120}/></label>
        <label>Description<textarea value={topicDescription} onChange={e=>setTopicDescription(e.target.value)} rows={2} maxLength={1000}/></label>
        <button className="primary-button compact-button" disabled={busy || !topicSubjectId || !topicTitle.trim()}>Create topic</button>
      </form>
    </div>}

    {loading ? <p className="muted-copy">Loading course structure…</p> : <div className="course-content-layout">
      <aside className="topic-sidebar">
        <strong>Subjects & topics</strong>
        {subjects.length === 0 && <p className="muted-copy">No subjects published yet.</p>}
        {subjects.map(subject=><div className="subject-group" key={subject.id}>
          <div className="subject-heading"><strong>{subject.title}</strong>{canManage && <button type="button" className="tiny-action" disabled={busy} onClick={()=>void changePublishStatus('subjects',subject)}>{subject.status==='published'?'Unpublish':'Publish'}</button>}</div>
          {topics.filter(topic=>topic.subject_id===subject.id).map(topic=><div className="topic-row" key={topic.id}><button type="button" className={activeTopicId===topic.id?'topic-select active':'topic-select'} onClick={()=>setActiveTopicId(topic.id)}>{topic.title}</button>{canManage && <button type="button" className="tiny-action" disabled={busy} onClick={()=>void changePublishStatus('topics',topic)}>{topic.status==='published'?'Unpublish':'Publish'}</button>}</div>)}
        </div>)}
      </aside>
      <main className="topic-content">
        {!activeTopic ? <div className="empty-state"><strong>Select a topic</strong><span>Choose a topic to view its lessons and resources.</span></div> : <>
          <div className="topic-content-heading"><div><div className="eyebrow">{activeTopic.status}</div><h3>{activeTopic.title}</h3><p>{activeTopic.description}</p></div></div>
          {canManage && <div className="content-authoring-grid">
            <form className="course-create-form" onSubmit={createVideo}>
              <h3>Add YouTube lesson</h3><label>Lesson title<input value={videoTitle} onChange={e=>setVideoTitle(e.target.value)} required maxLength={180}/></label>
              <label>YouTube URL or video ID<input value={videoUrl} onChange={e=>setVideoUrl(e.target.value)} required placeholder="https://youtu.be/…"/></label>
              <button className="primary-button compact-button" disabled={busy || !videoTitle.trim() || !videoUrl.trim()}>Add lesson</button>
            </form>
            <form className="course-create-form" onSubmit={createSession}>
              <h3>Schedule live class</h3><label>Class title<input value={sessionTitle} onChange={e=>setSessionTitle(e.target.value)} required maxLength={180}/></label>
              <label>YouTube live URL or video ID<input value={sessionUrl} onChange={e=>setSessionUrl(e.target.value)} required placeholder="YouTube stream URL"/></label>
              <label>Google Meet / meeting link (optional)<input type="url" value={meetingUrl} onChange={e=>setMeetingUrl(e.target.value)} placeholder="https://meet.google.com/…"/></label>
              <label>Date and time<input type="datetime-local" value={sessionTime} onChange={e=>setSessionTime(e.target.value)} required/></label>
              <button className="primary-button compact-button" disabled={busy || !sessionTitle.trim() || !sessionUrl.trim() || !sessionTime}>Schedule class</button>
            </form>
            <form className="course-create-form" onSubmit={uploadPdf}>
              <h3>Upload PDF notes</h3><label>PDF file<input type="file" accept="application/pdf,.pdf" onChange={e=>setPdfFile(e.target.files?.[0] ?? null)} required/></label>
              <span className="muted-copy">PDF only · maximum 10 MB · private storage</span>
              <button className="primary-button compact-button" disabled={busy || !pdfFile}>Upload notes</button>
            </form>
          </div>}

          <div className="content-list-section"><h3>Recorded lessons</h3>
            {topicVideos.length===0 ? <p className="muted-copy">No published lessons for this topic.</p> : <div className="lesson-grid">{topicVideos.map(video=><article className="lesson-card" key={video.id}><div className="video-frame"><iframe src={'https://www.youtube-nocookie.com/embed/'+video.youtube_id} title={video.title} loading="lazy" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" referrerPolicy="strict-origin-when-cross-origin" allowFullScreen/></div><h4>{video.title}</h4></article>)}</div>}
          </div>

          <div className="content-list-section"><h3>Live classes</h3>
            {sessions.length===0 ? <p className="muted-copy">No live classes scheduled.</p> : <div className="session-list">{sessions.map(session=><article className="session-card" key={session.id}><div><strong>{session.title}</strong><span>{new Date(session.scheduled_at).toLocaleString()} · {session.status}</span></div>
              {session.meeting_url && <p><a href={session.meeting_url} target="_blank" rel="noreferrer">Join online class</a></p>}
              {(session.status==='live'||session.status==='ended') && <div className="video-frame session-video"><iframe src={'https://www.youtube-nocookie.com/embed/'+(session.recording_youtube_id || session.youtube_id)} title={session.title} loading="lazy" allow="accelerometer; autoplay; encrypted-media; picture-in-picture" allowFullScreen/></div>}
              {canManage && <div className="session-actions">{session.status==='scheduled' && <button className="secondary-button" type="button" disabled={busy} onClick={()=>void changeSessionStatus(session,'live')}>Start class</button>}{session.status==='live' && <button className="secondary-button" type="button" disabled={busy} onClick={()=>void changeSessionStatus(session,'ended')}>End class</button>}{session.status==='cancelled' && <button className="secondary-button" type="button" disabled={busy} onClick={()=>void changeSessionStatus(session,'scheduled')}>Reopen</button>}{canManage && session.status!=='cancelled' && <button className="tiny-action" type="button" disabled={busy} onClick={()=>{setRecordingSessionId(session.id);setRecordingUrl(session.recording_youtube_id || '')}}>Attach recording</button>}</div>}
              {canManage && recordingSessionId===session.id && <form className="course-create-form" onSubmit={saveRecording}><label>YouTube recording URL or ID<input value={recordingUrl} onChange={event=>setRecordingUrl(event.target.value)} required/></label><button className="primary-button compact-button" type="submit" disabled={busy || !recordingUrl.trim()}>Save recording</button><button className="secondary-button" type="button" onClick={()=>{setRecordingSessionId('');setRecordingUrl('')}}>Cancel</button></form>}
            </article>)}</div>}
          </div>

          <div className="content-list-section"><h3>PDF notes</h3>
            {resources.length===0 ? <p className="muted-copy">No notes uploaded yet.</p> : <div className="resource-list">{resources.map(resource=><div className="resource-row" key={resource.id}><div><strong>{resource.title}</strong><span>{(resource.size_bytes/1024).toFixed(1)} KB · PDF</span></div>{downloadUrls[resource.id] ? <a className="secondary-button" href={downloadUrls[resource.id]} target="_blank" rel="noreferrer">Open PDF</a> : <button className="secondary-button" type="button" onClick={()=>void prepareDownload(resource)} disabled={busy}>Prepare download</button>}</div>)}</div>}
          </div>
        </>}
      </main>
    </div>}

    {canManage && <AssessmentManager client={client} courseId={course.id} topics={topics} userId={userId}/>}

    <div className="content-list-section announcement-section"><h3>Course announcements</h3>
      {canManage && <form className="course-create-form" onSubmit={createAnnouncement}><label>Title<input value={announcementTitle} onChange={e=>setAnnouncementTitle(e.target.value)} required maxLength={160}/></label><label>Message<textarea value={announcementBody} onChange={e=>setAnnouncementBody(e.target.value)} rows={3} required maxLength={5000}/></label><button className="primary-button compact-button" disabled={busy || !announcementTitle.trim() || !announcementBody.trim()}>Publish announcement</button></form>}
      {announcements.length===0 ? <p className="muted-copy">No announcements yet.</p> : <div className="announcement-list">{announcements.map(item=><article className="announcement-card" key={item.id}><strong>{item.title}</strong><span>{new Date(item.created_at).toLocaleString()}</span><p>{item.body}</p></article>)}</div>}
    </div>
  </section>
}
