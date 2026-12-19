import { useEffect, useState, type ReactNode } from 'react'
import {
  BarChart,
  Bell,
  BookOpen,
  Calendar,
  FileText,
  GraduationCap,
  LayoutDashboard,
  LogOut,
  Menu,
  User,
  Video,
  X,
  type LucideIcon,
} from 'lucide-react'

export type AppRole = 'student' | 'teacher' | 'admin'

export type AppShellProfile = {
  full_name: string
  role: AppRole
}

type NavItem = { label: string; href: string; icon: LucideIcon }
type NavGroup = { label: string; items: NavItem[] }

const navByRole: Record<AppRole, NavGroup[]> = {
  student: [
    {
      label: 'Learn',
      items: [
        { label: 'Dashboard', href: '#dashboard', icon: LayoutDashboard },
        { label: 'My Courses', href: '#courses', icon: BookOpen },
        { label: 'Explore Courses', href: '#courses', icon: GraduationCap },
        { label: 'Live Classes', href: '#live', icon: Calendar },
        { label: 'Recorded Lectures', href: '#recorded', icon: Video },
        { label: 'Learning Resources', href: '#resources', icon: FileText },
      ],
    },
    {
      label: 'Practice',
      items: [
        { label: 'Tests & Exams', href: '#tests', icon: FileText },
        { label: 'Results & Rankings', href: '#results', icon: BarChart },
      ],
    },
    {
      label: 'Account',
      items: [{ label: 'My Profile', href: '#profile', icon: User }],
    },
  ],
  teacher: [
    {
      label: 'Overview',
      items: [{ label: 'Dashboard', href: '#dashboard', icon: LayoutDashboard }],
    },
    {
      label: 'Content',
      items: [
        { label: 'My Courses', href: '#courses', icon: BookOpen },
        { label: 'Course & Lesson Management', href: '#course-content', icon: FileText },
        { label: 'Live Classes', href: '#live', icon: Calendar },
        { label: 'Question Bank', href: '#question-bank', icon: FileText },
      ],
    },
    {
      label: 'Assessment',
      items: [
        { label: 'Tests Management', href: '#tests', icon: FileText },
        { label: 'Results & Insights', href: '#results', icon: BarChart },
      ],
    },
    {
      label: 'Account',
      items: [{ label: 'Profile', href: '#profile', icon: User }],
    },
  ],
  admin: [
    {
      label: 'Overview',
      items: [
        { label: 'Dashboard & Analytics', href: '#dashboard', icon: LayoutDashboard },
      ],
    },
    {
      label: 'People',
      items: [
        { label: 'User Management', href: '#users', icon: User },
        { label: 'Teacher Management', href: '#users', icon: User },
        { label: 'Student Management', href: '#users', icon: User },
      ],
    },
    {
      label: 'Academics',
      items: [
        { label: 'Course Management', href: '#courses', icon: BookOpen },
        { label: 'Test Management', href: '#tests', icon: FileText },
      ],
    },
    {
      label: 'System',
      items: [
        { label: 'Platform Monitoring', href: '#dashboard', icon: BarChart },
        { label: 'Settings', href: '#settings', icon: User },
      ],
    },
  ],
}

const bottomNavItems: NavItem[] = [
  { label: 'Home', href: '#dashboard', icon: LayoutDashboard },
  { label: 'Courses', href: '#courses', icon: BookOpen },
  { label: 'Live', href: '#live', icon: Calendar },
  { label: 'Tests', href: '#tests', icon: FileText },
  { label: 'Profile', href: '#profile', icon: User },
]

const roleLabel: Record<AppRole, string> = {
  student: 'Student',
  teacher: 'Teacher',
  admin: 'Administrator',
}

function initials(name: string): string {
  const parts = name.trim().split(/\s+/)
  if (parts.length === 0) return '?'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
}

function useActiveHash(defaultHash: string): string {
  const [active, setActive] = useState<string>(
    () => (typeof window !== 'undefined' && window.location.hash) || defaultHash,
  )
  useEffect(() => {
    const onChange = () => {
      setActive(window.location.hash || defaultHash)
    }
    window.addEventListener('hashchange', onChange)
    return () => window.removeEventListener('hashchange', onChange)
  }, [defaultHash])
  return active
}

type AppShellProps = {
  profile: AppShellProfile
  pageTitle?: string
  onSignOut: () => void
  children: ReactNode
}

export function AppShell({
  profile,
  pageTitle,
  onSignOut,
  children,
}: AppShellProps) {
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const groups = navByRole[profile.role]
  const activeHash = useActiveHash('#dashboard')
  const showBottomNav = profile.role === 'student'

  // Close avatar dropdown on outside click
  useEffect(() => {
    if (!menuOpen) return
    const onDocClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null
      if (target && !target.closest('.app-shell__avatar-wrap')) {
        setMenuOpen(false)
      }
    }
    document.addEventListener('mousedown', onDocClick)
    return () => document.removeEventListener('mousedown', onDocClick)
  }, [menuOpen])

  return (
    <div className="app-shell">
      {/* ---------- Desktop sidebar ---------- */}
      <aside className="app-shell__sidebar">
        <a href="#dashboard" className="app-shell__logo">
          <span className="app-shell__logo-icon">
            <GraduationCap size={18} />
          </span>
          MathMantra
        </a>
        <nav className="app-shell__nav" aria-label="Primary">
          {groups.map((group) => (
            <div key={group.label} className="app-shell__group">
              <p className="app-shell__group-label">{group.label}</p>
              {group.items.map((item) => {
                const Icon = item.icon
                const active = activeHash === item.href
                return (
                  <a
                    key={item.label}
                    href={item.href}
                    className={`app-shell__nav-item${active ? ' is-active' : ''}`}
                    onClick={() => setMenuOpen(false)}
                  >
                    <Icon />
                    {item.label}
                  </a>
                )
              })}
            </div>
          ))}
        </nav>
        <div className="app-shell__sidebar-footer">
          <button
            onClick={onSignOut}
            className="app-shell__logout-btn"
          >
            <LogOut size={16} />
            Sign out
          </button>
        </div>
      </aside>

      {/* ---------- Main column ---------- */}
      <div className="app-shell__main">
        <header className="app-shell__topbar">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <button
              type="button"
              className="app-shell__menu-btn"
              aria-label="Open navigation"
              onClick={() => setDrawerOpen(true)}
            >
              <Menu size={20} />
            </button>
            {pageTitle && (
              <span className="app-shell__topbar-title">{pageTitle}</span>
            )}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            {/* Notification icon – brief: "if one exists".
                Currently rendered as a decorative no-op button; wire up
                once a notifications system exists. */}
            <button
              type="button"
              aria-label="Notifications"
              style={{
                display: 'grid',
                placeItems: 'center',
                width: 36,
                height: 36,
                border: 0,
                borderRadius: 8,
                background: 'transparent',
                color: 'var(--muted)',
                cursor: 'pointer',
              }}
              onClick={() => {
                /* placeholder – no notifications system yet */
              }}
            >
              <Bell size={18} />
            </button>

            <div className="app-shell__avatar-wrap">
              <button
                type="button"
                className="app-shell__avatar-btn"
                aria-label="Open account menu"
                onClick={() => setMenuOpen((v) => !v)}
              >
                {initials(profile.full_name)}
              </button>
              {menuOpen && (
                <div className="app-shell__avatar-dropdown">
                  <div className="app-shell__avatar-info">
                    <strong>{profile.full_name}</strong>
                    <span>{roleLabel[profile.role]}</span>
                  </div>
                  <button
                    type="button"
                    className="app-shell__logout-btn"
                    onClick={() => {
                      setMenuOpen(false)
                      onSignOut()
                    }}
                  >
                    <LogOut size={16} />
                    Sign out
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        <div
          className={`app-shell__content${showBottomNav ? ' has-bottom-nav' : ''}`}
        >
          {children}
        </div>
      </div>

      {/* ---------- Mobile drawer ---------- */}
      {drawerOpen && (
        <>
          <div
            className="app-shell__drawer-backdrop"
            onClick={() => setDrawerOpen(false)}
          />
          <aside className="app-shell__drawer" aria-label="Navigation">
            <div className="app-shell__drawer-header">
              <span>MathMantra</span>
              <button
                type="button"
                aria-label="Close navigation"
                onClick={() => setDrawerOpen(false)}
                style={{
                  display: 'grid',
                  placeItems: 'center',
                  width: 44,
                  height: 44,
                  border: 0,
                  borderRadius: 8,
                  background: 'transparent',
                  color: 'var(--muted)',
                  cursor: 'pointer',
                }}
              >
                <X size={20} />
              </button>
            </div>
            <nav className="app-shell__nav" aria-label="Primary mobile">
              {groups.map((group) => (
                <div key={group.label} className="app-shell__group">
                  <p className="app-shell__group-label">{group.label}</p>
                  {group.items.map((item) => {
                    const Icon = item.icon
                    return (
                      <a
                        key={item.label}
                        href={item.href}
                        className="app-shell__nav-item"
                        onClick={() => setDrawerOpen(false)}
                      >
                        <Icon />
                        {item.label}
                      </a>
                    )
                  })}
                </div>
              ))}
            </nav>
          </aside>
        </>
      )}

      {/* ---------- Mobile bottom tab bar (students only) ---------- */}
      {showBottomNav && (
        <nav className="app-shell__bottom-nav" aria-label="Quick navigation">
          {bottomNavItems.map((item) => {
            const Icon = item.icon
            const active = activeHash === item.href
            return (
              <a
                key={item.label}
                href={item.href}
                className={`app-shell__bottom-nav-item${active ? ' is-active' : ''}`}
              >
                <Icon />
                {item.label}
              </a>
            )
          })}
        </nav>
      )}
    </div>
  )
}