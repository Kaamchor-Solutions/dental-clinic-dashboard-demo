import { Check, ChevronDown, ChevronRight, Circle, Clock, PlayCircle } from 'lucide-react'
import { useState } from 'react'
import { PageHeader } from '../components/PageHeader'
import { StatusPill } from '../components/StatusPill'
import { WhyThisWorks } from '../components/WhyThisWorks'
import { CHECKLISTS, PHONE_SCRIPTS, TRAINING_MODULES } from '../domain/catalog'
import { addDays, daysBetween, fmtDate } from '../domain/time'
import type { PhoneScript, Staff, TrainingModule, TrainingProgress } from '../domain/types'
import { useStore } from '../store'
import './Training.css'

type Tab = 'plan' | 'scripts' | 'routines' | 'quiz'
const TABS: { id: Tab; label: string }[] = [
  { id: 'plan', label: 'Plan' },
  { id: 'scripts', label: 'Phone scripts' },
  { id: 'routines', label: 'Daily routines' },
  { id: 'quiz', label: 'Check yourself' },
]
const WINDOWS: { id: TrainingModule['window']; days: number }[] = [
  { id: 'Day 1', days: 1 },
  { id: 'Week 1', days: 7 },
  { id: 'Day 30', days: 30 },
  { id: 'Day 60', days: 60 },
  { id: 'Day 90', days: 90 },
]

const modulesFor = (s: Staff) => TRAINING_MODULES.filter(m => m.forRole === 'All' || m.forRole === s.role)

const QUIZ: { q: string; options: string[]; answer: number; explain: string }[] = [
  {
    q: 'A patient on warfarin calls to book an extraction for tomorrow. What do you do?',
    options: ['Refuse the booking until she brings an INR report', 'Book it, and flag it to the doctor to check INR first', 'Book it and say nothing, the doctor will see the history in the chair'],
    answer: 1,
    explain: 'Do not turn the patient away. Book the slot and flag it so the doctor can ask for a recent INR before tomorrow, not in the chair.',
  },
  {
    q: 'The AI call list flags "same-day" for a patient with pain getting worse on day 3 after wisdom tooth removal (48). What do you do?',
    options: ['Add it to the follow-up list for tomorrow morning', 'Tell the doctor now and do not wait', 'Send the standard post-op WhatsApp advice'],
    answer: 1,
    explain: 'Pain that worsens on day 3 can be dry socket or infection. The doctor decides, and the patient should hear back today.',
  },
  {
    q: 'A patient asks you to WhatsApp her X-ray report to her husband. What do you do?',
    options: ['Send it, they are family', 'Refuse, reports are never shared', 'Send it only with her consent, and record that she agreed'],
    answer: 2,
    explain: 'The report is her health record. Sharing is fine when she asks for it, and a note of her consent protects her and the clinic.',
  },
  {
    q: 'A patient wants to pay part of the RCT fee with a UPI link. What do you do?',
    options: ['Send a UPI link for the part amount', 'Send a card or netbanking link for the part amount, or record cash', 'Ask her to pay the full fee now'],
    answer: 1,
    explain: 'UPI links in this setup take full payment only. For a part payment, use a card or netbanking link, or record the cash received.',
  },
  {
    q: 'A new caller says she has pain and swelling. What do you do?',
    options: ['Offer today\'s emergency slot, and ask about spreading swelling, fever and difficulty swallowing', 'Offer the next new-patient slot in three days', 'Tell her to take a painkiller and call back if it continues'],
    answer: 0,
    explain: 'Pain with swelling is urgent. Spreading swelling, fever or trouble swallowing mean the doctor must know immediately.',
  },
  {
    q: 'It is time for a recall call to a patient who never opted in to reminders. What do you do?',
    options: ['Call her, a recall is a service', 'Send a WhatsApp anyway', 'Do not call. Send WhatsApp only if she opted in, or ask at her next visit'],
    answer: 2,
    explain: 'No consent means no outreach. Ask for permission at the next visit and record it.',
  },
]

export default function Training() {
  const { state, dispatch, toast } = useStore()
  const people = state.staff.filter(s => s.role === 'Front desk' || s.role === 'Assistant')
  const newest = [...people].sort((a, b) => b.joinedOn.localeCompare(a.joinedOn))[0]
  const [staffId, setStaffId] = useState<string | undefined>(newest?.id)
  const [tab, setTab] = useState<Tab>('plan')
  const person = people.find(p => p.id === staffId) ?? newest

  const progressOf = (staffId: string, moduleId: string): TrainingProgress | undefined =>
    state.training.find(t => t.staffId === staffId && t.moduleId === moduleId)
  const statusOf = (staffId: string, moduleId: string) => progressOf(staffId, moduleId)?.status ?? 'assigned'

  return (
    <div className="stack-lg">
      <PageHeader
        title="Training"
        intro="Short tasks on the real screens, signed off by a doctor at 30, 60 and 90 days."
        actions={<WhyThisWorks id="training" />}
      />

      <section aria-labelledby="tr-staff-h" className="stack">
        <h2 id="tr-staff-h">Staff</h2>
        {people.length === 0 ? (
          <div className="empty card">No front desk or assistant staff on the list.</div>
        ) : (
          <div className="tr-staff">
            {people.map(p => {
              const mods = modulesFor(p)
              const done = mods.filter(m => statusOf(p.id, m.id) === 'validated').length
              const pct = mods.length ? Math.round((done / mods.length) * 100) : 0
              return (
                <button key={p.id} type="button" className="tr-staff-card" aria-pressed={person?.id === p.id} onClick={() => setStaffId(p.id)}>
                  <span style={{ fontWeight: 600 }}>{p.name}</span>
                  <span className="small text-2">
                    {p.role}. Joined {daysBetween(p.joinedOn, state.today)} days ago
                  </span>
                  <span className="tr-bar" role="progressbar" aria-valuemin={0} aria-valuemax={mods.length} aria-valuenow={done} aria-label={`${p.name}: ${done} of ${mods.length} signed off`}>
                    <i style={{ width: `${pct}%` }} />
                  </span>
                  <span className="small">
                    {done} of {mods.length} signed off
                  </span>
                </button>
              )
            })}
          </div>
        )}
      </section>

      {person && (
        <>
          <div className="tabs" role="tablist" aria-label="Training sections">
            {TABS.map(t => (
              <button key={t.id} type="button" role="tab" id={`tr-tab-${t.id}`} aria-selected={tab === t.id} aria-controls="tr-panel" onClick={() => setTab(t.id)}>
                {t.label}
              </button>
            ))}
          </div>
          <div id="tr-panel" role="tabpanel" aria-labelledby={`tr-tab-${tab}`} className="stack-lg">
            {tab === 'plan' && (
              <Plan
                person={person}
                today={state.today}
                canSign={state.role === 'doctor' || state.role === 'owner'}
                progressOf={progressOf}
                setStatus={(moduleId, status) => dispatch({ type: 'SET_TRAINING_STATUS', staffId: person.id, moduleId, status })}
                practise={m => {
                  if (!m.practiceView) return
                  toast(`Practice: ${m.title}. Use the sample patients, nothing is sent.`)
                  dispatch({ type: 'NAVIGATE', view: m.practiceView })
                }}
              />
            )}
            {tab === 'scripts' && <Scripts />}
            {tab === 'routines' && <Routines go={() => dispatch({ type: 'NAVIGATE', view: 'today' })} />}
            {tab === 'quiz' && <Quiz />}
          </div>
        </>
      )}
    </div>
  )
}

function Plan({
  person,
  today,
  canSign,
  progressOf,
  setStatus,
  practise,
}: {
  person: Staff
  today: string
  canSign: boolean
  progressOf: (staffId: string, moduleId: string) => TrainingProgress | undefined
  setStatus: (moduleId: string, status: 'in-progress' | 'validated') => void
  practise: (m: TrainingModule) => void
}) {
  const [open, setOpen] = useState<string | null>(null)
  const mods = modulesFor(person)
  const st = (id: string) => progressOf(person.id, id)?.status ?? 'assigned'
  const next = mods.filter(m => st(m.id) !== 'validated').slice(0, 3)

  return (
    <>
      <section className="card" aria-labelledby="tr-next-h">
        <div className="card-head">
          <h2 id="tr-next-h">Next for {person.name}</h2>
        </div>
        {next.length === 0 ? (
          <div className="empty">Every module is signed off.</div>
        ) : (
          <ul className="list">
            {next.map(m => (
              <li key={m.id} className="row-between">
                <span>
                  <strong>{m.title}</strong> <span className="small muted">{m.window}, {m.minutes} min</span>
                </span>
                <button type="button" className="btn btn-sm" onClick={() => { setOpen(m.id); document.getElementById(`tr-mod-${m.id}`)?.scrollIntoView({ block: 'center' }) }}>
                  Open
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="tr-plan-h" className="stack">
        <h2 id="tr-plan-h">Competency plan</h2>
        {mods.length === 0 ? (
          <div className="empty card">No modules for this role.</div>
        ) : (
          <ol className="tr-timeline">
            {WINDOWS.map(w => {
              const inWin = mods.filter(m => m.window === w.id)
              if (inWin.length === 0) return null
              return (
                <li key={w.id} className="tr-window">
                  <div className="tr-window-head">
                    <h3>{w.id}</h3>
                    <span className="small muted">by {fmtDate(addDays(person.joinedOn, w.days))}</span>
                  </div>
                  {inWin.map(m => {
                    const status = st(m.id)
                    const p = progressOf(person.id, m.id)
                    const isOpen = open === m.id
                    return (
                      <div key={m.id} id={`tr-mod-${m.id}`} className="tr-mod">
                        <button type="button" className="tr-mod-btn" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : m.id)}>
                          {isOpen ? <ChevronDown size={16} aria-hidden="true" /> : <ChevronRight size={16} aria-hidden="true" />}
                          <span className="grow" style={{ fontWeight: 600 }}>{m.title}</span>
                          <span className="small muted row" style={{ gap: 4 }}>
                            <Clock size={13} aria-hidden="true" />
                            {m.minutes} min
                          </span>
                          {status === 'validated' ? (
                            <StatusPill tone="green">
                              <Check size={12} aria-hidden="true" />
                              Signed off{p?.validatedBy ? ` by ${p.validatedBy}` : ''}{p?.validatedOn ? ` on ${fmtDate(p.validatedOn)}` : ''}
                            </StatusPill>
                          ) : status === 'in-progress' ? (
                            <StatusPill tone="amber">
                              <PlayCircle size={12} aria-hidden="true" />
                              In progress
                            </StatusPill>
                          ) : (
                            <StatusPill>
                              <Circle size={12} aria-hidden="true" />
                              To do
                            </StatusPill>
                          )}
                        </button>
                        {isOpen && (
                          <div className="tr-mod-body">
                            <div>
                              <h4>Steps</h4>
                              <ol className="tr-steps">
                                {m.steps.map((s, i) => (
                                  <li key={i}>{s}</li>
                                ))}
                              </ol>
                            </div>
                            <div>
                              <h4>Why this matters</h4>
                              <p className="text-2" style={{ marginTop: 4 }}>{m.why}</p>
                              <p className="small muted">Source: {m.source}</p>
                            </div>
                            <div className="row">
                              {m.practiceView && (
                                <button type="button" className="btn btn-primary btn-sm" onClick={() => practise(m)}>
                                  Practise on the real screen
                                </button>
                              )}
                              {status === 'assigned' && (
                                <button type="button" className="btn btn-sm" onClick={() => setStatus(m.id, 'in-progress')}>
                                  Start
                                </button>
                              )}
                              {status !== 'validated' &&
                                (canSign ? (
                                  <button type="button" className="btn btn-sm" onClick={() => setStatus(m.id, 'validated')}>
                                    Sign off
                                  </button>
                                ) : (
                                  <span className="small muted">A doctor signs this off.</span>
                                ))}
                            </div>
                          </div>
                        )}
                      </div>
                    )
                  })}
                </li>
              )
            })}
          </ol>
        )}
        <p className="small muted">Today is {fmtDate(today)}. Due dates count from the joining date.</p>
      </section>
    </>
  )
}

function Scripts() {
  return (
    <section aria-labelledby="tr-scripts-h" className="stack">
      <h2 id="tr-scripts-h">Phone scripts</h2>
      <p className="text-2">Use these as a guide, not word for word.</p>
      {PHONE_SCRIPTS.length === 0 ? (
        <div className="empty card">No scripts yet.</div>
      ) : (
        <div className="grid-2">
          {PHONE_SCRIPTS.map(s => (
            <ScriptCard key={s.id} script={s} />
          ))}
        </div>
      )}
    </section>
  )
}

function ScriptCard({ script }: { script: PhoneScript }) {
  const [practice, setPractice] = useState(false)
  const [idx, setIdx] = useState(0)
  const [shown, setShown] = useState(false)
  const total = script.lines.length
  const finished = idx >= total
  const start = () => { setPractice(true); setIdx(0); setShown(false) }
  return (
    <article className="card" aria-labelledby={`sc-${script.id}`}>
      <div className="card-head">
        <h3 id={`sc-${script.id}`}>{script.title}</h3>
        {practice ? (
          <button type="button" className="btn btn-sm" onClick={() => setPractice(false)}>Back to full script</button>
        ) : (
          <button type="button" className="btn btn-sm" onClick={start}>Practise</button>
        )}
      </div>
      <div className="card-body stack">
        <p className="text-2">{script.situation}</p>
        {!practice ? (
          <dl className="tr-script">
            {script.lines.map((l, i) => (
              <div key={i} style={{ display: 'contents' }}>
                <dt>{l.cue}</dt>
                <dd>{l.say}</dd>
              </div>
            ))}
          </dl>
        ) : finished ? (
          <div className="tr-practice">
            <div className="callout callout-green">Role-play finished. You went through all {total} lines.</div>
            <div><button type="button" className="btn btn-sm" onClick={start}>Start again</button></div>
          </div>
        ) : (
          <div className="tr-practice">
            <span className="small muted">Line {idx + 1} of {total}</span>
            <div className="tr-practice-line">
              <h4>Cue</h4>
              <p style={{ fontWeight: 600 }}>{script.lines[idx].cue}</p>
              <h4 style={{ marginTop: 8 }}>You say</h4>
              <p className={shown ? '' : 'tr-hidden'} aria-live="polite">{shown ? script.lines[idx].say : 'Hidden. Say it aloud, then show the line.'}</p>
            </div>
            <div className="row">
              {!shown && <button type="button" className="btn btn-primary btn-sm" onClick={() => setShown(true)}>Show line</button>}
              <button type="button" className="btn btn-sm" disabled={!shown} onClick={() => { setIdx(idx + 1); setShown(false) }}>
                {idx + 1 === total ? 'Finish' : 'Next line'}
              </button>
            </div>
          </div>
        )}
      </div>
    </article>
  )
}

function Routines({ go }: { go: () => void }) {
  const groups = [
    { id: 'open' as const, title: 'Opening SOP' },
    { id: 'close' as const, title: 'Closing SOP' },
  ]
  return (
    <section aria-labelledby="tr-routines-h" className="stack">
      <div className="row-between">
        <h2 id="tr-routines-h">Daily routines</h2>
        <button type="button" className="btn btn-sm" onClick={go}>Go to Today</button>
      </div>
      <div className="callout callout-blue">The live checklist, with ticks for today, is on the Today screen. This page is for reading only.</div>
      <div className="grid-2">
        {groups.map(g => {
          const items = CHECKLISTS.filter(c => c.list === g.id)
          return (
            <div key={g.id} className="card">
              <div className="card-head"><h3>{g.title}</h3></div>
              {items.length === 0 ? (
                <div className="empty">No items.</div>
              ) : (
                <ol className="list">
                  {items.map(c => (
                    <li key={c.id} style={{ marginLeft: 20, paddingLeft: 0 }}>
                      <div>{c.text}</div>
                      {c.why && <div className="small muted">Why: {c.why}</div>}
                    </li>
                  ))}
                </ol>
              )}
            </div>
          )
        })}
      </div>
    </section>
  )
}

function Quiz() {
  const [answers, setAnswers] = useState<Record<number, number>>({})
  const answered = Object.keys(answers).length
  const score = QUIZ.filter((q, i) => answers[i] === q.answer).length
  return (
    <section aria-labelledby="tr-quiz-h" className="stack">
      <div className="row-between">
        <h2 id="tr-quiz-h">Check yourself</h2>
        <span className="row">
          <StatusPill tone="brand">Score {score} of {QUIZ.length}</StatusPill>
          {answered > 0 && <button type="button" className="btn btn-sm" onClick={() => setAnswers({})}>Reset</button>}
        </span>
      </div>
      <p className="text-2">Six situations from the desk. Pick one answer for each. Nothing is saved.</p>
      {QUIZ.map((q, i) => {
        const picked = answers[i]
        const done = picked !== undefined
        return (
          <fieldset key={i} className="card card-pad tr-q">
            <legend style={{ display: 'contents' }}><span style={{ fontWeight: 600 }}>{i + 1}. {q.q}</span></legend>
            <div className="stack-sm" style={{ marginTop: 10 }}>
              {q.options.map((o, oi) => {
                const right = done && oi === q.answer
                const wrong = done && oi === picked && oi !== q.answer
                return (
                  <button key={oi} type="button" disabled={done} className={`tr-opt${right ? ' is-right' : ''}${wrong ? ' is-wrong' : ''}`} onClick={() => setAnswers(a => ({ ...a, [i]: oi }))}>
                    {o}
                    {right && <strong> (correct)</strong>}
                    {wrong && <strong> (not this one)</strong>}
                  </button>
                )
              })}
            </div>
            {done && (
              <div className={`callout ${picked === q.answer ? 'callout-green' : 'callout-amber'}`} style={{ marginTop: 10 }} role="status">
                {picked === q.answer ? 'Correct. ' : 'Not quite. '}
                {q.explain}
              </div>
            )}
          </fieldset>
        )
      })}
    </section>
  )
}
