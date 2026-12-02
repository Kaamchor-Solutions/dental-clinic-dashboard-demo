import {
  CalendarDays,
  ClipboardList,
  CreditCard,
  FileText,
  GraduationCap,
  HeartPulse,
  LayoutDashboard,
  Menu,
  PhoneCall,
  PlayCircle,
  RotateCcw,
  Stethoscope,
  Users,
  X,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useReducer, useRef, useState, type ReactNode } from 'react'
import { CLINIC } from './domain/catalog'
import { initialState } from './domain/fixtures'
import { GUIDE, reducer } from './domain/reducer'
import { awaitingReview, draftNotes, dueFollowUps, escalations } from './domain/selectors'
import { fmtDate, fmtTime } from './domain/time'
import type { Role, View } from './domain/types'
import { StoreContext, type Store } from './store'
import Calls from './views/Calls'
import CaseFiles from './views/CaseFiles'
import Diary from './views/Diary'
import FollowUps from './views/FollowUps'
import PatientRecord from './views/PatientRecord'
import Patients from './views/Patients'
import Payments from './views/Payments'
import Today from './views/Today'
import Training from './views/Training'

interface NavItem {
  view: View
  label: string
  icon: ReactNode
  count?: number
  urgent?: boolean
}

const ROLE_LABEL: Record<Role, string> = { frontdesk: 'Front desk', doctor: 'Doctor', owner: 'Owner' }

export default function App() {
  const [state, dispatch] = useReducer(reducer, undefined, initialState)
  const [menuOpen, setMenuOpen] = useState(false)
  const [toastText, setToastText] = useState<string | null>(null)
  const toastTimer = useRef<number | undefined>(undefined)
  const mainRef = useRef<HTMLElement>(null)

  const toast = useCallback((text: string) => {
    setToastText(text)
    window.clearTimeout(toastTimer.current)
    toastTimer.current = window.setTimeout(() => setToastText(null), 2600)
  }, [])
  const openPatient = useCallback((patientId: string) => dispatch({ type: 'NAVIGATE', view: 'patient', patientId }), [])
  const store: Store = useMemo(() => ({ state, dispatch, toast, openPatient }), [state, toast, openPatient])

  useEffect(() => {
    window.scrollTo({ top: 0 })
  }, [state.view, state.selectedPatientId])

  const esc = escalations(state).length
  const drafts = draftNotes(state).length
  const review = awaitingReview(state).length
  const due = dueFollowUps(state).filter(f => f.status !== 'flagged').length

  const all: Record<string, NavItem> = {
    today: { view: 'today', label: 'Today', icon: <LayoutDashboard size={18} /> },
    patients: { view: 'patients', label: 'Patients', icon: <Users size={18} />, count: review },
    diary: { view: 'diary', label: 'Diary', icon: <CalendarDays size={18} /> },
    casefiles: { view: 'casefiles', label: 'Case files', icon: <FileText size={18} />, count: drafts },
    followups: { view: 'followups', label: 'Follow-ups', icon: <HeartPulse size={18} />, count: due },
    calls: { view: 'calls', label: 'AI calls', icon: <PhoneCall size={18} />, count: esc, urgent: esc > 0 },
    payments: { view: 'payments', label: 'Payments', icon: <CreditCard size={18} /> },
    training: { view: 'training', label: 'Training', icon: <GraduationCap size={18} /> },
  }
  const order: Record<Role, { section: string; items: string[] }[]> = {
    frontdesk: [
      { section: 'Desk', items: ['today', 'patients', 'diary', 'payments'] },
      { section: 'Care', items: ['followups', 'calls', 'casefiles'] },
      { section: 'Team', items: ['training'] },
    ],
    doctor: [
      { section: 'Clinical', items: ['today', 'casefiles', 'patients', 'calls', 'followups'] },
      { section: 'Clinic', items: ['diary', 'payments', 'training'] },
    ],
    owner: [
      { section: 'Overview', items: ['today', 'payments', 'calls'] },
      { section: 'Clinic', items: ['patients', 'diary', 'casefiles', 'followups'] },
      { section: 'Team', items: ['training'] },
    ],
  }

  const view = (() => {
    switch (state.view) {
      case 'today': return <Today />
      case 'patients': return <Patients />
      case 'patient': return <PatientRecord />
      case 'diary': return <Diary />
      case 'casefiles': return <CaseFiles />
      case 'followups': return <FollowUps />
      case 'calls': return <Calls />
      case 'payments': return <Payments />
      case 'training': return <Training />
    }
  })()

  const g = state.guideStep !== null ? GUIDE[state.guideStep] : null
  const activeNav = state.view === 'patient' ? 'patients' : state.view

  return (
    <StoreContext.Provider value={store}>
      <div className="shell">
        <nav className={`sidebar${menuOpen ? ' open' : ''}`} aria-label="Main">
          <div className="brand">
            <span className="brand-mark" aria-hidden="true"><Stethoscope size={18} /></span>
            <div>
              <div className="brand-name">Clinic Desk</div>
              <div className="brand-sub">{CLINIC.name}</div>
            </div>
            <button type="button" className="icon-btn menu-btn" style={{ marginLeft: 'auto', color: '#fff' }} aria-label="Close menu" onClick={() => setMenuOpen(false)}>
              <X size={18} />
            </button>
          </div>
          {order[state.role].map(sec => (
            <div key={sec.section}>
              <div className="nav-section">{sec.section}</div>
              {sec.items.map(k => {
                const it = all[k]
                return (
                  <button key={k} type="button" className="nav-btn" aria-current={activeNav === it.view ? 'page' : undefined} onClick={() => { setMenuOpen(false); dispatch({ type: 'NAVIGATE', view: it.view }) }}>
                    {it.icon}
                    {it.label}
                    {!!it.count && <span className={`count${it.urgent ? ' red' : ''}`} aria-label={`${it.count} pending`}>{it.count}</span>}
                  </button>
                )
              })}
            </div>
          ))}
          <div className="sidebar-foot">
            <ClipboardList size={14} style={{ verticalAlign: -2 }} /> Prototype for discussion. All patients and data are invented. No messages, calls or payments are sent.
          </div>
        </nav>

        <main className="main" ref={mainRef}>
          <div className="topbar">
            <button type="button" className="icon-btn menu-btn" aria-label="Open menu" onClick={() => setMenuOpen(true)}>
              <Menu size={20} />
            </button>
            <span className="clock">
              {fmtDate(state.today)} · {fmtTime(state.now)} · {CLINIC.area}
            </span>
            <span className="spacer" />
            <div className="segmented" role="group" aria-label="View as">
              {(Object.keys(ROLE_LABEL) as Role[]).map(r => (
                <button key={r} type="button" aria-pressed={state.role === r} onClick={() => dispatch({ type: 'SET_ROLE', role: r })}>
                  {ROLE_LABEL[r]}
                </button>
              ))}
            </div>
            <button type="button" className="btn btn-primary" onClick={() => dispatch({ type: 'GUIDE_START' })}>
              <PlayCircle size={16} /> Walk me through
            </button>
            <button type="button" className="icon-btn" title="Reset demo data" aria-label="Reset demo data" onClick={() => { dispatch({ type: 'RESET' }); toast('Demo data reset') }}>
              <RotateCcw size={16} />
            </button>
          </div>
          <div className="content">{view}</div>
          <footer className="demo-footer" aria-label="About this demo">
            Demo with invented data. Built by <a href="https://bekaamchor.com/?utm_source=demo&amp;utm_medium=app&amp;utm_campaign=dental-clinic-dashboard-demo" target="_blank" rel="noopener noreferrer">Kaamchor</a>.{' '}
            <a href="https://github.com/Kaamchor-Solutions/demos" target="_blank" rel="noopener noreferrer">More demos</a>
          </footer>
        </main>
      </div>

      {g && state.guideStep !== null && (
        <section className="guide" aria-label="Guided walkthrough" aria-live="polite">
          <div className="grow">
            <div className="step-n">Step {state.guideStep + 1} of {GUIDE.length}</div>
            <h2>{g.title}</h2>
            <p>{g.caption}</p>
            <div className="dots">
              {GUIDE.map((s, i) => (
                <button key={i} type="button" aria-label={`Go to step ${i + 1}: ${s.title}`} aria-current={i === state.guideStep ? 'step' : undefined} onClick={() => dispatch({ type: 'GUIDE_GOTO', step: i })} />
              ))}
            </div>
          </div>
          <div className="row" style={{ flexWrap: 'nowrap' }}>
            <button type="button" className="btn" disabled={state.guideStep === 0} onClick={() => dispatch({ type: 'GUIDE_PREV' })}>Back</button>
            {state.guideStep < GUIDE.length - 1 ? (
              <button type="button" className="btn btn-primary" onClick={() => dispatch({ type: 'GUIDE_NEXT' })}>Next</button>
            ) : (
              <button type="button" className="btn btn-primary" onClick={() => dispatch({ type: 'GUIDE_EXIT' })}>Finish</button>
            )}
            <button type="button" className="btn" onClick={() => dispatch({ type: 'GUIDE_EXIT' })} aria-label="Exit walkthrough">Exit</button>
          </div>
        </section>
      )}
      {toastText && <div className="toast" role="status">{toastText}</div>}
    </StoreContext.Provider>
  )
}
