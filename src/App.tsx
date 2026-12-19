import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import type { Session } from '@supabase/supabase-js'
import { BookOpen, BrainCircuit, CalendarDays, ChartNoAxesCombined, GraduationCap, ShieldCheck } from 'lucide-react'
import { supabase } from './lib/supabase'
import { AppShell } from './component/layout'
import CourseWorkspace from './features/courses/CourseWorkspace'
import TestWorkspace from './features/tests/TestWorkspace'
import AdminDashboard from './features/admin/AdminDashboard'

type Profile = { id: string; full_name: string; role: 'student' | 'teacher' | 'admin'; is_active: boolean }
type AuthMode = 'login' | 'signup' | 'reset' | 'new-password'

const modules = [
  { icon: BookOpen, title: 'Courses & lessons', detail: 'Published courses, subjects, topics, videos and notes.', state: 'Available', anchor: '#courses' },
  { icon: CalendarDays, title: 'Live classes', detail: 'Scheduled classes, streams and recordings.', state: 'Available', anchor: '#live' },
  { icon: BrainCircuit, title: 'Question bank & tests', detail: 'Question authoring, mock tests and grading.', state: 'Available', anchor: '#tests' },
  { icon: ChartNoAxesCombined, title: 'Results & insights', detail: 'Scores, answer review, ranking and insights.', state: 'Available', anchor: '#results' },
  { icon: ShieldCheck, title: 'Role-based workspace', detail: 'Separate student, teacher and admin permissions.', state: 'Available', anchor: '#profile' },
]

function greeting(): string {
  const h = new Date().getHours()
  if (h < 12) return 'Good morning'
  if (h < 17) return 'Good afternoon'
  return 'Good evening'
}

export default function App() {
  const [session, setSession] = useState<Session | null>(null)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [authMode, setAuthMode] = useState<AuthMode>('login')
  const [authReady, setAuthReady] = useState(() => !supabase)
  const [profileLoading, setProfileLoading] = useState(false)
  const [busy, setBusy] = useState(false)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [fullName, setFullName] = useState('')
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [workspaceRefreshKey, setWorkspaceRefreshKey] = useState(0)

  useEffect(() => {
    if (!supabase) return
    const client = supabase
    let active = true
    let profileRequest = 0
    const loadProfile = async (userId: string) => {
      const requestId = ++profileRequest
      setProfileLoading(true)
      const { data, error: profileError } = await client.from('profiles')
        .select('id,full_name,role,is_active').eq('id', userId).maybeSingle()
      if (!active || requestId !== profileRequest) return
      setProfile(data as Profile | null)
      setError(profileError?.message ?? '')
      setProfileLoading(false)
    }
    client.auth.getSession().then(({ data, error: sessionError }) => {
      if (!active) return
      setSession(data.session)
      if (sessionError) setError(sessionError.message)
      if (data.session) void loadProfile(data.session.user.id)
      setAuthReady(true)
    })
    const { data: { subscription } } = client.auth.onAuthStateChange((event, nextSession) => {
      if (!active) return
      setSession(nextSession)
      if (event === 'PASSWORD_RECOVERY') setAuthMode('new-password')
      if (nextSession) {
        setProfile(current => current?.id === nextSession.user.id ? current : null)
        setProfileLoading(true)
        window.setTimeout(() => { if (active) void loadProfile(nextSession.user.id) }, 0)
      } else {
        profileRequest += 1
        setProfile(null)
        setProfileLoading(false)
      }
    })
    return () => { active = false; subscription.unsubscribe() }
  }, [])

  async function submitAuth(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!supabase) return
    setBusy(true); setError(''); setNotice('')
    try {
      if (authMode === 'login') {
        const { error: resultError } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
        if (resultError) throw resultError
      } else if (authMode === 'signup') {
        const { data, error: resultError } = await supabase.auth.signUp({ email: email.trim(), password, options: { data: { full_name: fullName.trim() } } })
        if (resultError) throw resultError
        setNotice(data.session ? 'Account created successfully.' : 'Account created. Check your email to verify your address, then sign in.')
      } else if (authMode === 'reset') {
        const { error: resultError } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: window.location.origin })
        if (resultError) throw resultError
        setNotice('If an account exists for this email, a password-reset link has been sent.')
      } else {
        const { error: resultError } = await supabase.auth.updateUser({ password })
        if (resultError) throw resultError
        setNotice('Password updated successfully.')
        setAuthMode('login'); setPassword('')
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Something went wrong. Please try again.')
    } finally { setBusy(false) }
  }

  async function signOut() {
    if (!supabase) return
    setBusy(true); setError('')
    const { error: resultError } = await supabase.auth.signOut()
    if (resultError) setError(resultError.message)
    setBusy(false)
  }

  if (!authReady || profileLoading) return <main className="auth-shell"><div className="auth-card"><span className="brand-mark"><GraduationCap size={22}/></span><p>Loading your MathMantra workspace…</p></div></main>

  if (session && profile?.id === session.user.id && profile.is_active && supabase) {
    const displayName = profile.full_name || session.user.email || 'learner'
    const pageTitle = profile.role === 'admin'
      ? 'Admin dashboard'
      : profile.role === 'teacher'
        ? 'Teacher workspace'
        : 'Student workspace'
    return (
      <AppShell
        profile={{ full_name: displayName, role: profile.role }}
        pageTitle={pageTitle}
        onSignOut={() => { void signOut() }}
      >
        <div id="dashboard" />
        <section className="dashboard-header" aria-label="Welcome">
          <div>
            <div className="dashboard-header__eyebrow">
              <span>{profile.role} workspace</span>
            </div>
            <h1 className="dashboard-header__title">
              {greeting()}, {displayName} 👋
            </h1>
            <p className="dashboard-header__subtitle">
              {profile.role === 'student'
                ? 'Continue your preparation, check upcoming tests and track your progress.'
                : profile.role === 'teacher'
                  ? 'Manage courses, live classes, question bank and assessments.'
                  : 'Monitor platform activity, users, academics and settings.'}
            </p>
          </div>
          <div className="dashboard-header__meta">
            <span className="ui-badge ui-badge--primary">{profile.role}</span>
            <span>Signed in as {session.user.email}</span>
          </div>
        </section>

        {error && <p className="form-error" role="alert">{error}</p>}

        <section className="dashboard-modules" aria-label="Quick links">
          {modules.map(({ icon: Icon, title, detail, state, anchor }) => (
            <a className="dashboard-module-card" href={anchor} key={title}>
              <span className="dashboard-module-card__icon"><Icon size={17} /></span>
              <span className="dashboard-module-card__body">
                <span className="dashboard-module-card__title">{title}</span>
                <span className="dashboard-module-card__detail">{detail} · {state}</span>
              </span>
            </a>
          ))}
        </section>

        <div id="courses">
          <CourseWorkspace
            key={session.user.id + ':' + profile.role}
            client={supabase}
            userId={session.user.id}
            role={profile.role}
            onEnrollmentChanged={() => setWorkspaceRefreshKey(value => value + 1)}
          />
        </div>

        {profile.role === 'student' && (
          <div id="tests">
            <div id="results" />
            <TestWorkspace client={supabase} refreshKey={workspaceRefreshKey} />
          </div>
        )}

        {profile.role === 'admin' && (
          <div id="users">
            <AdminDashboard client={supabase} />
            <div id="settings" />
          </div>
        )}
      </AppShell>
    )
  }

  if (session && !profile?.is_active) return <main className="auth-shell"><section className="auth-card"><span className="brand-mark"><ShieldCheck size={22}/></span><h1>Account unavailable</h1><p className="auth-description">Your profile is missing or inactive. Contact the platform administrator.</p>{error && <p className="form-error" role="alert">{error}</p>}<button className="primary-button" onClick={signOut} disabled={busy}>Sign out</button></section></main>

  return <main className="auth-shell"><section className="auth-card">
    <a className="brand auth-brand" href="/"><span className="brand-mark"><GraduationCap size={21}/></span>MathMantra</a>
    <div className="eyebrow">GOVERNMENT EXAM PREPARATION</div>
    <h1>{authMode === 'signup' ? 'Create your account' : authMode === 'reset' ? 'Reset your password' : authMode === 'new-password' ? 'Choose a new password' : 'Welcome back'}</h1>
    <p className="auth-description">{authMode === 'signup' ? 'Start building a consistent preparation routine.' : authMode === 'reset' ? 'We’ll send a secure password-reset link to your email.' : authMode === 'new-password' ? 'Use a strong password you have not used before.' : 'Sign in to continue your preparation.'}</p>
    {!supabase && <div className="setup-notice" role="status"><strong>Backend not connected yet.</strong><span>Configure VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in .env.local after setting up the Supabase project. Authentication is intentionally unavailable until then.</span></div>}
    <form onSubmit={submitAuth}>
      {authMode === 'signup' && <label>Full name<input autoComplete="name" value={fullName} onChange={e=>setFullName(e.target.value)} minLength={2} maxLength={120} required disabled={!supabase}/></label>}
      {authMode !== 'new-password' && <label>Email address<input type="email" autoComplete="email" value={email} onChange={e=>setEmail(e.target.value)} required disabled={!supabase}/></label>}
      {(authMode === 'login' || authMode === 'signup' || authMode === 'new-password') && <label>{authMode === 'new-password' ? 'New password' : 'Password'}<input type="password" autoComplete={authMode === 'login' ? 'current-password' : 'new-password'} value={password} onChange={e=>setPassword(e.target.value)} minLength={10} required disabled={!supabase}/></label>}
      {error && <p className="form-error" role="alert">{error}</p>}{notice && <p className="form-notice" role="status">{notice}</p>}
      <button className="primary-button" type="submit" disabled={!supabase || busy}>{busy ? 'Please wait…' : authMode === 'signup' ? 'Create account' : authMode === 'reset' ? 'Send reset link' : authMode === 'new-password' ? 'Update password' : 'Sign in'}</button>
    </form>
    {supabase && <div className="auth-links">
      {authMode === 'login' && <><button onClick={()=>{setAuthMode('signup');setError('');setNotice('')}}>Create an account</button><button onClick={()=>{setAuthMode('reset');setError('');setNotice('')}}>Forgot password?</button></>}
      {authMode !== 'login' && authMode !== 'new-password' && <button onClick={()=>{setAuthMode('login');setError('');setNotice('')}}>Back to sign in</button>}
    </div>}
  </section><p className="auth-footnote">Your progress matters. Learn steadily, improve daily.</p></main>
}
