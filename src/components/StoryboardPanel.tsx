import { Activity, AlertTriangle, Baby, CheckCircle2, Circle, Droplets, HeartPulse, ShieldAlert } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { procedureById, dentistById } from '../domain/catalog'
import { LANG_LABEL } from '../domain/i18n'
import { nowDT } from '../domain/reducer'
import { balanceFor, lastVisit, nextAppointment, openLinkFor, patientById } from '../domain/selectors'
import { addMonths, fmtDate, fmtTime, inr, relative } from '../domain/time'
import type { AlertKind } from '../domain/types'
import { useStore } from '../store'
import '../views/PatientRecord.css'
import { StatusPill } from './StatusPill'
import { WhyThisWorks } from './WhyThisWorks'

const ALERT_ICON: Record<AlertKind, ReactNode> = {
  allergy: <ShieldAlert size={15} aria-hidden="true" />,
  anticoagulant: <Droplets size={15} aria-hidden="true" />,
  diabetes: <Activity size={15} aria-hidden="true" />,
  pregnancy: <Baby size={15} aria-hidden="true" />,
  cardiac: <HeartPulse size={15} aria-hidden="true" />,
  other: <AlertTriangle size={15} aria-hidden="true" />,
}
const ALERT_WORD: Record<AlertKind, string> = {
  allergy: 'Allergy',
  anticoagulant: 'Blood thinner',
  diabetes: 'Diabetes',
  pregnancy: 'Pregnancy',
  cardiac: 'Cardiac',
  other: 'Alert',
}

export function StoryboardPanel({ patientId }: { patientId: string }) {
  const { state, dispatch } = useStore()
  const p = patientById(state, patientId)
  const [text, setText] = useState('')
  const [scope, setScope] = useState<'patient' | 'family'>('patient')
  const [expiresOn, setExpiresOn] = useState('')
  if (!p) return null

  const confirmedToday = p.historyConfirmedOn === state.today
  const plans = state.plans.filter(pl => pl.patientId === p.id && pl.status !== 'completed')
  const balance = balanceFor(state, p.id)
  const link = openLinkFor(state, p.id)
  const next = nextAppointment(state, p.id)
  const last = lastVisit(state, p.id)
  const sideNotes = state.sideNotes.filter(n => n.patientId === p.id && (!n.expiresOn || n.expiresOn >= state.today)).slice().reverse()
  const awaiting = p.status === 'prereg' || p.status === 'submitted'

  const addNote = () => {
    const t = text.trim()
    if (!t) return
    dispatch({ type: 'ADD_SIDE_NOTE', patientId: p.id, text: t, scope, expiresOn: expiresOn || undefined })
    setText('')
    setExpiresOn('')
    setScope('patient')
  }

  return (
    <aside className="card pr-story" aria-label="Patient storyboard">
      <div className="card-head">
        <h2>Storyboard</h2>
        <WhyThisWorks id="storyboard" />
      </div>
      <div className="pr-story-body">
        <section className="stack-sm" aria-label="Patient details">
          <div className="pr-story-name">{p.name}</div>
          <div className="small text-2">{p.age} years, {p.sex === 'F' ? 'Female' : 'Male'}</div>
          <dl className="pr-dl small">
            <dt>Phone</dt><dd>{p.phone}</dd>
            <dt>Language</dt><dd lang={p.lang}>{LANG_LABEL[p.lang]}</dd>
            {p.area && (<><dt>Area</dt><dd>{p.area}</dd></>)}
            {p.occupation && (<><dt>Occupation</dt><dd>{p.occupation}</dd></>)}
            {p.abha && (<><dt>ABHA</dt><dd>{p.abha}</dd></>)}
          </dl>
        </section>

        <section className="stack-sm" aria-label="Medical alerts">
          {p.alerts.length > 0 ? (
            <div className="callout callout-red pr-alerts" role="group" aria-label="Medical alerts">
              <ul>
                {p.alerts.map(a => (
                  <li key={a.kind + a.label}>
                    {ALERT_ICON[a.kind]}
                    <span><strong>{ALERT_WORD[a.kind]}.</strong> {a.label}</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : awaiting ? (
            <div className="callout callout-amber">
              <AlertTriangle size={15} aria-hidden="true" />
              <span>
                Medical history not received yet
                {p.status === 'submitted' && <span className="small"> (form received, not merged)</span>}
              </span>
            </div>
          ) : (
            <div className="callout callout-green">
              <CheckCircle2 size={15} aria-hidden="true" />
              <span>No medical alerts recorded</span>
            </div>
          )}
          {!awaiting && (
            <div className="row-between">
              {confirmedToday ? (
                <StatusPill tone="green">History confirmed today</StatusPill>
              ) : (
                <>
                  <StatusPill tone="amber">Last confirmed {p.historyConfirmedOn ? fmtDate(p.historyConfirmedOn) : 'never'}</StatusPill>
                  <button type="button" className="btn btn-sm" onClick={() => dispatch({ type: 'CONFIRM_HISTORY', patientId: p.id })}>
                    Confirm with patient
                  </button>
                </>
              )}
              <WhyThisWorks id="historyConfirmed" />
            </div>
          )}
        </section>

        <section className="stack-sm" aria-labelledby={`sb-plan-${p.id}`}>
          <h3 id={`sb-plan-${p.id}`} className="pr-h">Open treatment plan</h3>
          {plans.length === 0 ? (
            <p className="small muted">No open plan.</p>
          ) : (
            plans.map(pl => (
              <div key={pl.id} className="stack-sm">
                <ul className="pr-plan">
                  {pl.items.map((it, i) => (
                    <li key={i}>
                      {it.done ? <CheckCircle2 size={14} color="var(--green)" role="img" aria-label="Done" /> : <Circle size={14} color="var(--muted)" role="img" aria-label="Not done" />}
                      <span className="grow">{procedureById(it.procedureId).name}{it.tooth ? `, ${it.tooth}` : ''}</span>
                      <span className="mono">{inr(it.fee)}</span>
                    </li>
                  ))}
                </ul>
                <div className="small text-2">
                  {pl.status === 'accepted' ? `Accepted ${pl.acceptedOn ? fmtDate(pl.acceptedOn) : ''}` : 'Proposed, not accepted yet'}. Deposit {inr(pl.depositRequired)}.
                </div>
              </div>
            ))
          )}
        </section>

        <section className="stack-sm" aria-labelledby={`sb-bal-${p.id}`}>
          <h3 id={`sb-bal-${p.id}`} className="pr-h">Balance</h3>
          <div className="row-between">
            <strong className="mono">{inr(balance)}</strong>
            {balance === 0 && <StatusPill tone="green">Nothing due</StatusPill>}
          </div>
          {link ? (
            <div className="small text-2">
              Payment link {link.status === 'viewed' ? 'viewed' : 'sent'} for {inr(link.amount)}, {link.purpose}. Expires {relative(link.expiresAt, nowDT(state))}.
            </div>
          ) : (
            balance > 0 && <div className="small muted">No payment link open.</div>
          )}
        </section>

        <section className="stack-sm" aria-labelledby={`sb-next-${p.id}`}>
          <h3 id={`sb-next-${p.id}`} className="pr-h">Next appointment</h3>
          {next ? (
            <div className="small">
              <strong>{fmtDate(next.date)}, {fmtTime(next.start)}</strong>
              <div className="text-2">
                {procedureById(next.procedureId).name}{next.tooth ? `, ${next.tooth}` : ''} with {dentistById(next.dentistId).short}
              </div>
            </div>
          ) : (
            <p className="small muted">None booked.</p>
          )}
          <div className="row small">
            <StatusPill tone={p.riskTier === 'high' ? 'red' : p.riskTier === 'medium' ? 'amber' : 'green'}>Caries risk: {p.riskTier}</StatusPill>
            <span className="text-2">
              Recall every {p.recallMonths} months{last ? `, due ${fmtDate(addMonths(last.date, p.recallMonths), false)}` : ''}
            </span>
          </div>
        </section>

        <section className="stack-sm" aria-labelledby={`sb-side-${p.id}`}>
          <div className="row-between">
            <h3 id={`sb-side-${p.id}`} className="pr-h">Side notes</h3>
            <WhyThisWorks id="sideNotes" />
          </div>
          {sideNotes.length === 0 ? (
            <p className="small muted">No side notes.</p>
          ) : (
            <ul className="pr-side">
              {sideNotes.map(n => (
                <li key={n.id}>
                  <div>{n.text}</div>
                  <div className="small muted row">
                    <span>{n.author}, {fmtDate(n.createdOn, false)}</span>
                    {n.scope === 'family' && <StatusPill tone="blue">Family</StatusPill>}
                    {n.expiresOn && <span>Expires {fmtDate(n.expiresOn, false)}</span>}
                  </div>
                </li>
              ))}
            </ul>
          )}
          <form
            className="stack-sm pr-side-form"
            onSubmit={e => {
              e.preventDefault()
              addNote()
            }}
          >
            <div className="field">
              <label htmlFor={`sn-text-${p.id}`}>Add side note</label>
              <textarea id={`sn-text-${p.id}`} className="textarea" rows={2} value={text} onChange={e => setText(e.target.value)} placeholder="Prefers evening slots" />
            </div>
            <div className="pr-side-row">
              <div className="field">
                <label htmlFor={`sn-scope-${p.id}`}>Visible for</label>
                <select id={`sn-scope-${p.id}`} className="select" value={scope} onChange={e => setScope(e.target.value as 'patient' | 'family')}>
                  <option value="patient">This patient</option>
                  <option value="family">Family</option>
                </select>
              </div>
              <div className="field">
                <label htmlFor={`sn-exp-${p.id}`}>Expires (optional)</label>
                <input id={`sn-exp-${p.id}`} className="input" type="date" min={state.today} value={expiresOn} onChange={e => setExpiresOn(e.target.value)} />
              </div>
            </div>
            <button type="submit" className="btn btn-sm" disabled={!text.trim()}>Add note</button>
          </form>
        </section>
      </div>
    </aside>
  )
}
