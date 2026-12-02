import { AlertTriangle, ClipboardCheck, PhoneCall } from 'lucide-react'
import { useState } from 'react'
import { PageHeader } from '../components/PageHeader'
import { PatientLink } from '../components/PatientLink'
import { AiTag, StatusPill, type Tone } from '../components/StatusPill'
import { WhyThisWorks } from '../components/WhyThisWorks'
import { CHECKLISTS, DENTISTS, STAFF, TRAINING_MODULES, procedureById } from '../domain/catalog'
import {
  awaitingForm,
  awaitingReview,
  balanceFor,
  collectedToday,
  draftNotes,
  dueFollowUps,
  escalations,
  historyStale,
  openLinkFor,
  outstanding,
  patientById,
  slaMinutesLeft,
  todaysAppointments,
  trainingFor,
  unsignedVisitsToday,
} from '../domain/selectors'
import { fmtDate, fmtDateTime, fmtTime, inr, splitDateTime } from '../domain/time'
import type { Appointment, ApptStatus, State } from '../domain/types'
import { useStore } from '../store'
import './Today.css'

const STATUS_LABEL: Record<ApptStatus, string> = {
  booked: 'Booked',
  confirmed: 'Confirmed',
  arrived: 'Arrived',
  'in-chair': 'In chair',
  done: 'Done',
  'no-show': 'No-show',
  cancelled: 'Cancelled',
}
const STATUS_TONE: Record<ApptStatus, Tone> = {
  booked: 'neutral',
  confirmed: 'blue',
  arrived: 'amber',
  'in-chair': 'violet',
  done: 'green',
  'no-show': 'red',
  cancelled: 'neutral',
}
const NEXT_STEP: Partial<Record<ApptStatus, { to: ApptStatus; label: string }>> = {
  booked: { to: 'arrived', label: 'Mark arrived' },
  confirmed: { to: 'arrived', label: 'Mark arrived' },
  arrived: { to: 'in-chair', label: 'Seat in chair' },
  'in-chair': { to: 'done', label: 'Mark done' },
}

const dentistShort = (id: string) => DENTISTS.find(d => d.id === id)?.short ?? id

const minutesText = (m: number) => {
  const a = Math.abs(m)
  return a >= 60 ? `${Math.floor(a / 60)} h ${a % 60} min` : `${a} min`
}

export default function Today() {
  const { state, dispatch, toast, openPatient } = useStore()
  const [tab, setTab] = useState<'open' | 'close'>('open')
  const role = state.role

  const appts = todaysAppointments(state)
  const firstVisits = appts.filter(a => a.isNewPatient).length
  const escs = escalations(state)
  const drafts = draftNotes(state)
  const todayPatientIds = [...new Set(appts.map(a => a.patientId))]
  const withBalance = todayPatientIds.map(id => ({ id, balance: balanceFor(state, id) })).filter(x => x.balance > 0)
  const alertPatients = todayPatientIds.map(id => patientById(state, id)).filter(p => p && p.alerts.length > 0)
  const nowIdx = appts.findIndex(a => a.start >= state.now)

  const advance = (a: Appointment) => {
    const step = NEXT_STEP[a.status]
    if (!step) return
    dispatch({ type: 'SET_APPT_STATUS', id: a.id, status: step.to })
    if (step.to === 'done' && procedureById(a.procedureId).protocolId) toast('Follow-ups scheduled from protocol')
  }

  const stats = (
    <div className="grid-4">
      <div className="card stat">
        <div className="label">Patients today</div>
        <div className="value">{todayPatientIds.length}</div>
        <div className="sub">{firstVisits} first {firstVisits === 1 ? 'visit' : 'visits'}</div>
      </div>
      <div className="card stat">
        <div className="label">Collected today</div>
        <div className="value">{inr(collectedToday(state))}</div>
        <div className="sub">Paid payment links</div>
      </div>
      <div className={`card stat${escs.length > 0 ? ' today-stat-red' : ''}`}>
        <div className="label">Open escalations</div>
        <div className="value">{escs.length}</div>
        <div className="sub">{escs.length > 0 ? 'Needs a call back' : 'None open'}</div>
      </div>
      <div className="card stat">
        <div className="label">Notes waiting for signature</div>
        <div className="value">{drafts.length}</div>
        <div className="sub">Draft case notes</div>
      </div>
    </div>
  )

  const escalationCard = escs.length > 0 && (
    <section className="card" aria-labelledby="t-esc">
      <div className="card-head">
        <span className="today-h">
          <PhoneCall size={16} aria-hidden="true" />
          <h2 id="t-esc">Escalations from AI calls</h2>
        </span>
        <StatusPill tone="red">{escs.length} open</StatusPill>
      </div>
      <ul className="list">
        {escs.map(c => {
          const left = slaMinutesLeft(state, c)
          const flagTone: Tone = c.flag === 'next-day' ? 'amber' : 'red'
          return (
            <li key={c.id}>
              <div className="row-between">
                <div className="grow stack-sm">
                  <div className="row">
                    <PatientLink id={c.patientId} />
                    <StatusPill tone={flagTone}>{c.flag === 'same-day' ? 'Same-day' : c.flag === 'next-day' ? 'Next-day' : 'Emergency'}</StatusPill>
                    <span className={`small ${left < 0 ? '' : 'muted'}`} style={left < 0 ? { color: 'var(--red)', fontWeight: 600 } : undefined}>
                      {left < 0 ? `Overdue by ${minutesText(left)}` : `${minutesText(left)} left`}
                    </span>
                  </div>
                  <p className="text-2">{c.summary ?? 'No summary recorded.'}</p>
                  <span className="small muted">Call {fmtDateTime(c.scheduledAt)}</span>
                </div>
                <button type="button" className="btn btn-sm" onClick={() => dispatch({ type: 'NAVIGATE', view: 'calls' })}>
                  Open in AI calls
                </button>
              </div>
            </li>
          )
        })}
      </ul>
    </section>
  )

  const apptCard = (
    <section className="card" aria-labelledby="t-appts">
      <div className="card-head">
        <span className="today-h">
          <h2 id="t-appts">Today&apos;s appointments</h2>
          <WhyThisWorks id="huddle" />
        </span>
        <span className="small muted">{appts.length} booked</span>
      </div>
      {appts.length === 0 ? (
        <p className="empty">No appointments today.</p>
      ) : (
        <ul className="list">
          {appts.map((a, i) => {
            const proc = procedureById(a.procedureId)
            const p = patientById(state, a.patientId)
            const step = NEXT_STEP[a.status]
            const notSeen = ['booked', 'confirmed', 'arrived'].includes(a.status)
            return (
              <li key={a.id} style={{ padding: 0 }}>
                {i === nowIdx && (
                  <div className="now-divider" role="separator" aria-label={`Now, ${fmtTime(state.now)}`}>
                    Now {fmtTime(state.now)}
                  </div>
                )}
                <div className={`appt${a.status === 'done' ? ' is-done' : ''}`} style={{ padding: '10px 16px' }}>
                  <div className="appt-time">
                    {fmtTime(a.start)}
                    <span className="small">Chair {a.chair} · {dentistShort(a.dentistId)}</span>
                  </div>
                  <div className="appt-body">
                    <div className="appt-top">
                      <PatientLink id={a.patientId} />
                      <StatusPill tone={STATUS_TONE[a.status]}>{STATUS_LABEL[a.status]}</StatusPill>
                      {a.isNewPatient && <StatusPill tone="brand">First visit</StatusPill>}
                    </div>
                    <div className="text-2">
                      {proc.name}
                      {a.tooth ? `, tooth ${a.tooth}` : ''} · {a.minutes} min
                    </div>
                    {a.note && <div className="small muted">{a.note}</div>}
                    {p && (p.alerts.length > 0 || (notSeen && historyStale(state, p))) && (
                      <div className="appt-badges">
                        {p.alerts.map(al => (
                          <StatusPill key={al.label} tone="red">
                            <AlertTriangle size={12} aria-hidden="true" />
                            {al.label}
                          </StatusPill>
                        ))}
                        {notSeen && historyStale(state, p) && <StatusPill tone="amber">History not confirmed today</StatusPill>}
                      </div>
                    )}
                    {step && (
                      <div className="appt-actions">
                        <button type="button" className="btn btn-sm btn-primary" onClick={() => advance(a)}>
                          {step.label}
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </li>
            )
          })}
          {nowIdx === -1 && (
            <li style={{ padding: 0 }}>
              <div className="now-divider" role="separator" aria-label={`Now, ${fmtTime(state.now)}`}>
                Now {fmtTime(state.now)}
              </div>
            </li>
          )}
        </ul>
      )}
    </section>
  )

  const review = awaitingReview(state)
  const forms = awaitingForm(state)
  const due = dueFollowUps(state)
  const attention = (
    <section className="card" aria-labelledby="t-attn">
      <div className="card-head">
        <h2 id="t-attn">Needs attention</h2>
      </div>
      <div className="attn-group">
        <h3>Forms to review</h3>
        {review.length === 0 ? (
          <p className="small muted">No forms waiting.</p>
        ) : (
          review.map(p => (
            <div key={p.id} className="attn-item">
              <span>
                <PatientLink id={p.id} />
                {p.pendingSubmission && <span className="small muted"> · sent {fmtDateTime(p.pendingSubmission.submittedAt)}</span>}
              </span>
              <button type="button" className="btn btn-sm" onClick={() => openPatient(p.id)}>
                Review
              </button>
            </div>
          ))
        )}
      </div>
      <div className="attn-group">
        <h3>Still to fill the form</h3>
        {forms.length === 0 ? (
          <p className="small muted">Everyone has filled the form.</p>
        ) : (
          forms.map(p => (
            <div key={p.id} className="attn-item">
              <PatientLink id={p.id} />
              <StatusPill tone="amber">Waiting for patient</StatusPill>
            </div>
          ))
        )}
      </div>
      <div className="attn-group">
        <h3>Follow-ups due today</h3>
        {due.length === 0 ? (
          <p className="small muted">No follow-ups due.</p>
        ) : (
          due.map(f => {
            const step = state.protocols.find(pr => pr.id === f.protocolId)?.steps.find(st => st.id === f.stepId)
            return (
              <div key={f.id} className="attn-item">
                <span>
                  <PatientLink id={f.patientId} />
                  <span className="small text-2"> · {step?.purpose ?? 'Follow-up'}</span>
                </span>
                {f.status === 'flagged' && <StatusPill tone="red">Flagged</StatusPill>}
              </div>
            )
          })
        )}
      </div>
      <div className="attn-group">
        <h3>Balances for patients coming today</h3>
        {withBalance.length === 0 ? (
          <p className="small muted">No balances due.</p>
        ) : (
          withBalance.map(x => {
            const link = openLinkFor(state, x.id)
            return (
              <div key={x.id} className="attn-item">
                <span>
                  <PatientLink id={x.id} /> <strong className="mono">{inr(x.balance)}</strong>
                </span>
                {link ? (
                  <StatusPill tone="blue">Link {link.status}</StatusPill>
                ) : (
                  <button type="button" className="btn btn-sm" onClick={() => dispatch({ type: 'NAVIGATE', view: 'payments' })}>
                    No link, open Payments
                  </button>
                )}
              </div>
            )
          })
        )}
      </div>
    </section>
  )

  const unsigned = unsignedVisitsToday(state)
  const items = CHECKLISTS.filter(c => c.list === tab)
  const checklist = (
    <section className="card" aria-labelledby="t-check">
      <div className="card-head">
        <span className="today-h">
          <ClipboardCheck size={16} aria-hidden="true" />
          <h2 id="t-check">Open and close checklist</h2>
        </span>
        <span className="small muted">
          {items.filter(c => state.checklistDone.includes(c.id)).length} of {items.length} done
        </span>
      </div>
      <div className="tabs" role="tablist" aria-label="Checklist">
        {(['open', 'close'] as const).map(t => (
          <button key={t} type="button" role="tab" aria-selected={tab === t} onClick={() => setTab(t)}>
            {t === 'open' ? 'Opening' : 'Closing'}
          </button>
        ))}
      </div>
      <div className="card-body" role="tabpanel">
        {tab === 'close' && unsigned.length > 0 && (
          <div className="callout callout-amber" style={{ marginBottom: 10 }}>
            <AlertTriangle size={16} aria-hidden="true" style={{ flexShrink: 0, marginTop: 2 }} />
            <div>
              <strong>Notes not signed yet</strong>
              <div>{unsigned.map(a => patientById(state, a.patientId)?.name ?? a.patientId).join(', ')}</div>
            </div>
          </div>
        )}
        {items.length === 0 ? (
          <p className="empty">No items.</p>
        ) : (
          items.map(c => (
            <div key={c.id} className="check-item">
              <label className="check">
                <input type="checkbox" checked={state.checklistDone.includes(c.id)} onChange={() => dispatch({ type: 'TOGGLE_CHECKLIST', itemId: c.id })} />
                <span>{c.text}</span>
              </label>
              {c.why && <p className="small muted check-why">{c.why}</p>}
            </div>
          ))
        )}
      </div>
    </section>
  )

  const activityCard = (
    <section className="card" aria-labelledby="t-act">
      <div className="card-head">
        <h2 id="t-act">Recent activity</h2>
      </div>
      {state.activity.length === 0 ? (
        <p className="empty">Nothing recorded yet today.</p>
      ) : (
        <ul className="list activity">
          {state.activity.slice(0, 8).map((e, i) => (
            <li key={`${e.at}-${i}`}>
              <span className="small muted mono">{fmtTime(splitDateTime(e.at).minutes)}</span>
              <span>
                <strong>{e.actor}</strong> <span className="text-2">{e.text}</span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  )

  const notesToSign = (
    <section className="card" aria-labelledby="t-sign">
      <div className="card-head">
        <h2 id="t-sign">Notes to sign</h2>
        <span className="small muted">{drafts.length} waiting</span>
      </div>
      {drafts.length === 0 ? (
        <p className="empty">No draft notes.</p>
      ) : (
        <ul className="list">
          {drafts.map(n => (
            <li key={n.id}>
              <div className="row-between">
                <span>
                  <PatientLink id={n.patientId} /> <AiTag />
                  <span className="small muted"> · {fmtDateTime(n.createdAt)}</span>
                </span>
                <button type="button" className="btn btn-sm" onClick={() => dispatch({ type: 'NAVIGATE', view: 'casefiles', patientId: n.patientId })}>
                  Review
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  )

  const alertsCard = (
    <section className="card" aria-labelledby="t-alerts">
      <div className="card-head">
        <h2 id="t-alerts">Patients with alerts today</h2>
      </div>
      {alertPatients.length === 0 ? (
        <p className="empty">No alerts among today&apos;s patients.</p>
      ) : (
        <ul className="list">
          {alertPatients.map(p =>
            p ? (
              <li key={p.id}>
                <div className="stack-sm">
                  <PatientLink id={p.id} showAlert={false} />
                  <div className="appt-badges">
                    {p.alerts.map(al => (
                      <StatusPill key={al.label} tone="red">
                        <AlertTriangle size={12} aria-hidden="true" />
                        {al.label}
                      </StatusPill>
                    ))}
                  </div>
                </div>
              </li>
            ) : null,
          )}
        </ul>
      )}
    </section>
  )

  const moneyStrip = <MoneyStrip state={state} />
  const training = <TrainingCard state={state} />

  const main = (
    <div className="today-main">
      {apptCard}
      {attention}
    </div>
  )
  const bottom = (
    <div className="today-bottom">
      {checklist}
      {activityCard}
    </div>
  )

  return (
    <div className="stack-lg">
      <PageHeader title="Today" intro={`${fmtDate(state.today)}. Check who is coming, who has alerts and what is still open before the first patient.`} />
      {stats}
      {role === 'owner' && (
        <div className="today-bottom">
          {moneyStrip}
          {training}
        </div>
      )}
      {escalationCard}
      {role === 'doctor' && (
        <div className="today-bottom">
          {notesToSign}
          {alertsCard}
        </div>
      )}
      {main}
      {bottom}
    </div>
  )
}

function MoneyStrip({ state }: { state: State }) {
  const { dispatch } = useStore()
  const owed = outstanding(state)
  const total = owed.reduce((s, x) => s + x.balance, 0)
  const awaiting = state.payments.filter(l => l.status === 'sent' || l.status === 'viewed').length
  return (
    <section className="card" aria-labelledby="t-money">
      <div className="card-head">
        <h2 id="t-money">Money</h2>
        <button type="button" className="btn btn-sm" onClick={() => dispatch({ type: 'NAVIGATE', view: 'payments' })}>
          Open Payments
        </button>
      </div>
      <div className="card-body today-money">
        <div>
          <div className="small muted">Collected today</div>
          <div className="big mono">{inr(collectedToday(state))}</div>
        </div>
        <div>
          <div className="small muted">Outstanding</div>
          <div className="big mono">{inr(total)}</div>
          <div className="small muted">{owed.length} {owed.length === 1 ? 'patient' : 'patients'}</div>
        </div>
        <div>
          <div className="small muted">Links awaiting payment</div>
          <div className="big mono">{awaiting}</div>
        </div>
      </div>
    </section>
  )
}

function TrainingCard({ state }: { state: State }) {
  const { dispatch } = useStore()
  return (
    <section className="card" aria-labelledby="t-train">
      <div className="card-head">
        <h2 id="t-train">Team training</h2>
        <button type="button" className="btn btn-sm" onClick={() => dispatch({ type: 'NAVIGATE', view: 'training' })}>
          Open Training
        </button>
      </div>
      {STAFF.length === 0 ? (
        <p className="empty">No staff listed.</p>
      ) : (
        <ul className="list">
          {STAFF.map(m => {
            const mine = trainingFor(state, m.id)
            const validated = mine.filter(t => t.status === 'validated').length
            const total = mine.length || TRAINING_MODULES.filter(t => t.forRole === 'All' || t.forRole === m.role).length
            return (
              <li key={m.id}>
                <div className="row-between">
                  <span>
                    {m.name} <span className="small muted">· {m.role}</span>
                  </span>
                  <StatusPill tone={total > 0 && validated === total ? 'green' : 'neutral'}>
                    {validated} of {total} validated
                  </StatusPill>
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
