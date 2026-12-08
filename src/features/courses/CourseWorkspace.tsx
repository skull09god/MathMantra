import { useCallback, useEffect, useState, type FormEvent } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import CourseContentWorkspace from './CourseContentWorkspace'

type Role = 'student' | 'teacher' | 'admin'
type Course = { id: string; title: string; slug: string; exam_family: string; description: string; status: 'draft' | 'published' | 'archived'; created_by: string; created_at: string }
type Enrollment = { course_id: string; status: string }
type UserProfile = { id: string; full_name: string; role: Role; is_active: boolean; created_at: string }

type Props = { client: SupabaseClient; userId: string; role: Role; onEnrollmentChanged: () => void }

function slugify(value: string) {
  return value.toLowerCase().trim().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
}

export default function CourseWorkspace({ client, userId, role, onEnrollmentChanged }: Props) {
  const [courses, setCourses] = useState<Course[]>([])
  const [enrollments, setEnrollments] = useState<Enrollment[]>([])
  const [users, setUsers] = useState<UserProfile[]>([])
  const [selectedCourse, setSelectedCourse] = useState<Course | null>(null)
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [title, setTitle] = useState('')
  const [examFamily, setExamFamily] = useState('SSC')
  const [description, setDescription] = useState('')

  const refresh = useCallback(async () => {
    setLoading(true)
    setError('')
    const courseQuery = client.from('courses')
      .select('id,title,slug,exam_family,description,status,created_by,created_at')
      .order('created_at', { ascending: false })
    const { data: courseData, error: courseError } = role === 'student'
      ? await courseQuery.eq('status', 'published')
      : await courseQuery
    if (courseError) setError(courseError.message)
    else setCourses((courseData ?? []) as Course[])

    if (role === 'student') {
      const { data, error: enrollmentError } = await client.from('enrollments')
        .select('course_id,status').eq('user_id', userId)
      if (enrollmentError) setError(enrollmentError.message)
      else setEnrollments((data ?? []) as Enrollment[])
    }

    if (role === 'admin') {
      const { data, error: usersError } = await client.from('profiles')
        .select('id,full_name,role,is_active,created_at').order('created_at', { ascending: false })
      if (usersError) setError(usersError.message)
      else setUsers((data ?? []) as UserProfile[])
    }
    setLoading(false)
  }, [client, role, userId])

  useEffect(() => { const timer = window.setTimeout(() => { void refresh() }, 0); return () => window.clearTimeout(timer) }, [refresh])

  async function enroll(course: Course) {
    setBusyId(course.id); setError(''); setNotice('')
    const { error: actionError } = await client.rpc('enroll_in_course', { target_course: course.id })
    if (actionError) setError(actionError.message)
    else { setNotice('You are enrolled in ' + course.title + '.'); await refresh(); onEnrollmentChanged() }
    setBusyId('')
  }

  async function createCourse(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusyId('create'); setError(''); setNotice('')
    const { error: actionError } = await client.from('courses').insert({
      title: title.trim(),
      slug: slugify(title),
      exam_family: examFamily,
      description: description.trim(),
      status: 'draft',
      created_by: userId,
    })
    if (actionError) setError(actionError.message)
    else {
      setNotice('Course created as a draft. Review its content before publishing.')
      setTitle(''); setDescription('')
      await refresh()
    }
    setBusyId('')
  }

  async function changeCourseStatus(course: Course) {
    const nextStatus = course.status === 'published' ? 'draft' : 'published'
    setBusyId(course.id); setError(''); setNotice('')
    const { error: actionError } = await client.from('courses').update({ status: nextStatus }).eq('id', course.id)
    if (actionError) setError(actionError.message)
    else { setNotice(course.title + ' is now ' + nextStatus + '.'); await refresh() }
    setBusyId('')
  }

  async function changeRole(profile: UserProfile, nextRole: Role) {
    if (profile.id === userId || profile.role === nextRole) return
    setBusyId(profile.id); setError(''); setNotice('')
    const { error: actionError } = await client.rpc('set_user_role', { target_user: profile.id, new_role: nextRole })
    if (actionError) setError(actionError.message)
    else { setNotice(profile.full_name + ' is now ' + nextRole + '.'); await refresh() }
    setBusyId('')
  }

  const enrolledIds = new Set(enrollments.filter(item => item.status === 'active').map(item => item.course_id))

  if (selectedCourse) return <CourseContentWorkspace client={client} course={selectedCourse} role={role} userId={userId} onBack={() => setSelectedCourse(null)}/>

  return <section className="workspace-section" aria-labelledby="courses-heading">
    <div className="workspace-heading">
      <div><div className="eyebrow">{role === 'student' ? 'COURSE CATALOG' : role === 'teacher' ? 'TEACHER TOOLS' : 'ADMINISTRATION'}</div><h2 id="courses-heading">{role === 'student' ? 'Explore your courses' : 'Course management'}</h2></div>
      <button className="secondary-button" type="button" onClick={() => void refresh()} disabled={loading || Boolean(busyId)}>Refresh</button>
    </div>

    {error && <p className="form-error" role="alert">{error}</p>}
    {notice && <p className="form-notice" role="status">{notice}</p>}

    {role !== 'student' && <form className="course-create-form" onSubmit={createCourse}>
      <h3>Create a course</h3>
      <div className="course-form-grid">
        <label>Course title<input value={title} onChange={e=>setTitle(e.target.value)} minLength={2} maxLength={160} placeholder="SSC CGL Complete Preparation" required/></label>
        <label>Exam family<select value={examFamily} onChange={e=>setExamFamily(e.target.value)}><option>SSC</option><option>Banking</option><option>Railways</option><option>State Exams</option><option>Other</option></select></label>
      </div>
      <label>Description<textarea value={description} onChange={e=>setDescription(e.target.value)} maxLength={2000} rows={3} placeholder="What students will learn in this course"/></label>
      <button className="primary-button compact-button" type="submit" disabled={busyId === 'create' || !title.trim()}>{busyId === 'create' ? 'Creating…' : 'Create draft course'}</button>
    </form>}

    {loading ? <p className="muted-copy">Loading courses…</p> : courses.length === 0 ? <div className="empty-state"><strong>No courses yet</strong><span>{role === 'student' ? 'Published courses will appear here when they are available.' : 'Create your first course using the form above.'}</span></div> : <div className="course-grid">
      {courses.map(course => <article className="course-card" key={course.id}>
        <div className="course-card-top"><span className="course-family">{course.exam_family}</span><span className={'course-status status-' + course.status}>{course.status}</span></div>
        <h3>{course.title}</h3><p>{course.description || 'Course details will be added by the teaching team.'}</p>
        <div className="course-card-bottom">
          {role === 'student'
            ? enrolledIds.has(course.id)
              ? <button className="primary-button compact-button" type="button" onClick={()=>setSelectedCourse(course)}>Open course</button>
              : <button className="primary-button compact-button" type="button" onClick={()=>void enroll(course)} disabled={busyId === course.id}>{busyId === course.id ? 'Enrolling…' : 'Enroll now'}</button>
            : (role === 'admin' || course.created_by === userId)
              ? <div className="course-staff-actions"><button className="primary-button compact-button" type="button" onClick={()=>setSelectedCourse(course)}>Manage content</button><button className="secondary-button" type="button" onClick={()=>void changeCourseStatus(course)} disabled={busyId === course.id}>{busyId === course.id ? 'Saving…' : course.status === 'published' ? 'Unpublish' : 'Publish'}</button></div>
              : <span className="read-only-label">Managed by another teacher</span>}
        </div>
      </article>)}
    </div>}

    {role === 'admin' && <div className="user-admin-section">
      <div className="workspace-heading"><div><div className="eyebrow">ACCESS CONTROL</div><h2>Manage user roles</h2></div></div>
      {users.map(profile => <div className="user-row" key={profile.id}><div><strong>{profile.full_name || 'Unnamed user'}</strong><span>{profile.is_active ? 'Active account' : 'Inactive account'}</span></div><select aria-label={'Role for ' + (profile.full_name || profile.id)} value={profile.role} disabled={profile.id === userId || busyId === profile.id || !profile.is_active} onChange={e=>void changeRole(profile,e.target.value as Role)}><option value="student">Student</option><option value="teacher">Teacher</option><option value="admin">Admin</option></select></div>)}
    </div>}
  </section>
}
