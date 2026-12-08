import { useCallback, useEffect, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'

type Activity = { id: number; actor_id: string | null; action: string; entity: string; entity_id: string | null; metadata: Record<string, unknown>; created_at: string }
type Props = { client: SupabaseClient }

export default function AdminDashboard({ client }: Props) {
  const [metrics, setMetrics] = useState({ students: 0, teachers: 0, admins: 0, courses: 0, enrollments: 0, questions: 0, tests: 0, attempts: 0 })
  const [activity, setActivity] = useState<Activity[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const refresh = useCallback(async () => {
    setLoading(true); setError('')
    const [profiles, courses, enrollments, questions, tests, attempts, log] = await Promise.all([
      client.from('profiles').select('role'),
      client.from('courses').select('id', { count: 'exact', head: true }),
      client.from('enrollments').select('id', { count: 'exact', head: true }),
      client.from('questions').select('id', { count: 'exact', head: true }),
      client.from('tests').select('id', { count: 'exact', head: true }),
      client.from('attempts').select('id', { count: 'exact', head: true }),
      client.from('activity_log').select('id,actor_id,action,entity,entity_id,metadata,created_at').order('created_at', { ascending: false }).limit(20),
    ])
    const errors = [profiles.error,courses.error,enrollments.error,questions.error,tests.error,attempts.error,log.error].filter(Boolean)
    if (errors.length) setError(errors.map(item=>item?.message).join(' · '))
    if (profiles.data) {
      const counts = profiles.data.reduce((acc,profile)=>{ acc[profile.role] = (acc[profile.role] ?? 0)+1; return acc },{} as Record<string,number>)
      setMetrics({
        students: counts.student ?? 0, teachers: counts.teacher ?? 0, admins: counts.admin ?? 0,
        courses: courses.count ?? 0, enrollments: enrollments.count ?? 0,
        questions: questions.count ?? 0, tests: tests.count ?? 0, attempts: attempts.count ?? 0,
      })
    }
    if (log.data) setActivity(log.data as Activity[])
    setLoading(false)
  }, [client])

  useEffect(() => {
    const timer = window.setTimeout(() => { void refresh() }, 0)
    return () => window.clearTimeout(timer)
  }, [refresh])

  const cards = [
    ['Students',metrics.students],['Teachers',metrics.teachers],['Admins',metrics.admins],
    ['Courses',metrics.courses],['Enrollments',metrics.enrollments],['Questions',metrics.questions],
    ['Published tests + drafts',metrics.tests],['Test attempts',metrics.attempts],
  ] as const

  return <section className="workspace-section admin-dashboard">
    <div className="workspace-heading"><div><div className="eyebrow">PLATFORM OVERVIEW</div><h2>Administration dashboard</h2></div><button className="secondary-button" type="button" onClick={()=>void refresh()} disabled={loading}>Refresh metrics</button></div>
    {error && <p className="form-error" role="alert">{error}</p>}
    <div className="admin-metric-grid">{cards.map(([label,value])=><article className="admin-metric-card" key={label}><span>{label}</span><strong>{loading?'—':value.toLocaleString()}</strong></article>)}</div>
    <div className="admin-activity-panel"><div className="workspace-heading"><div><div className="eyebrow">SECURITY & AUDIT</div><h2>Recent activity</h2></div></div>
      {loading ? <p className="muted-copy">Loading audit events…</p> : activity.length===0 ? <p className="muted-copy">No activity recorded yet.</p> : <div className="admin-activity-list">{activity.map(item=><article className="admin-activity-row" key={item.id}><div><strong>{item.action.replaceAll('_',' ')}</strong><span>{item.entity}{item.metadata.title ? ' · '+String(item.metadata.title) : item.entity_id ? ' · '+item.entity_id.slice(0,8) : ''}{item.actor_id ? ' · by '+item.actor_id.slice(0,8) : ' · system'}</span></div><time dateTime={item.created_at}>{new Date(item.created_at).toLocaleString()}</time></article>)}</div>}
    </div>
  </section>
}
