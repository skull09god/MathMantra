import { BookOpen, BrainCircuit, CalendarDays, ChartNoAxesCombined, GraduationCap, ShieldCheck } from 'lucide-react'
const modules = [
 { icon: BookOpen, title: 'Courses & lessons', detail: 'Exam families, subjects, topics, videos and notes.' },
 { icon: CalendarDays, title: 'Live classes', detail: 'Upcoming lectures, live streams and recordings.' },
 { icon: BrainCircuit, title: 'Question bank & tests', detail: 'Practice questions, mock tests and secure grading.' },
 { icon: ChartNoAxesCombined, title: 'Results & insights', detail: 'Attempt history, answer review and topic analysis.' },
 { icon: ShieldCheck, title: 'Role-based workspace', detail: 'Separate student, teacher and administrator permissions.' },
]
export default function App() { return <main className="page-shell">
 <header className="topbar"><a className="brand" href="/" aria-label="MathMantra home"><span className="brand-mark"><GraduationCap size={21}/></span>MathMantra</a><span className="environment-label">Development foundation</span></header>
 <section className="hero"><div className="eyebrow">GOVERNMENT EXAM PREPARATION</div><h1>Learn with direction.<br/><span>Prepare with confidence.</span></h1><p className="hero-copy">A focused learning space for quantitative aptitude, reasoning, English and communication — designed for students on everyday mobile devices.</p><div className="status-line"><span className="status-dot"/>Phase 0 foundation · Application modules are being implemented in stages</div></section>
 <section className="module-section" aria-labelledby="modules-heading"><div className="section-heading"><div><div className="eyebrow">PLATFORM BLUEPRINT</div><h2 id="modules-heading">One place for the whole preparation journey</h2></div><p>Functional modules will be released only after their backend rules and tests are in place.</p></div><div className="module-grid">{modules.map(({icon: Icon,title,detail})=><article className="module-card" key={title}><span className="module-icon"><Icon size={21}/></span><h3>{title}</h3><p>{detail}</p><span className="module-state">Planned · not yet enabled</span></article>)}</div></section>
 <footer className="footer"><span>MathMantra</span><span>Built incrementally · Security and correctness first</span></footer>
 </main> }