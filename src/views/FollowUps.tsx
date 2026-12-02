import { CalendarPlus, ChevronDown, ChevronUp, MessageCircle, Phone, Send, X, type LucideIcon } from 'lucide-react'
import { useMemo, useState, type ReactNode } from 'react'
import { PageHeader } from '../components/PageHeader'
import { PatientLink } from '../components/PatientLink'
import { ProtocolEditor } from '../components/ProtocolEditor'
import { AiTag, StatusPill, type Tone } from '../components/StatusPill'
import { WhatsAppPreview } from '../components/WhatsAppPreview'
import { WhyThisWorks } from '../components/WhyThisWorks'
import { procedureById } from '../domain/catalog'
import { nowDT } from '../domain/reducer'
import { patientById, recallDue } from '../domain/selectors'
import { addDays, fmtDate, fmtDateTime, relative } from '../domain/time'
import type { FollowUp, FollowUpStatus, Patient, StepChannel } from '../domain/types'
import { useStore } from '../store'
import './FollowUps.css'

type Tab = 'queue' | 'protocols' | 'recall'
const TABS: { id: Tab; label: string }[] = [
  { id: 'queue', label: 'Queue' },
  { id: 'protocols', label: 'Protocols' },
  { id: 'recall', label: 'Recall' },
]

const CHANNEL: Record<StepChannel, { label: string; Icon: LucideIcon }> = {
  'ai-call': { label: 'AI call', Icon: Phone },
  whatsapp: { label: 'WhatsApp', Icon: MessageCircle },
  visit: { label: 'Clinic visit', Icon: CalendarPlus },
}

const STATUS: Record<FollowUpStatus, { label: string; tone: Tone }> = {
  scheduled: { label: 'Scheduled', tone: 'neutral' },
  due: { label: 'Due', tone: 'amber' },
  sent: { label: 'Sent, awaiting reply', tone: 'blue' },
  answered: { label: 'Answered', tone: 'green' },
  flagged: { label: 'Flagged', tone: 'red' },
  closed: { label: 'Closed', tone: 'neutral' },
}

export default function FollowUps() {
  const { state } = useStore()
  const [tab, setTab] = useState<Tab>('queue')
  const flagged = state.followUps.filter(f => f.status === 'flagged').length

  return (
    <>
      <PageHeader title="Follow-ups" intro="Check-ins after treatment, the doctor's protocol for each procedure, and recall for routine check-ups." />
      <div className="tabs" role="tablist" aria-label="Follow-up sections">
        {TABS.map(t => (
          <button key={t.id} type="button" role="tab" id={`fu-tab-${t.id}`} aria-selected={tab === t.id} aria-controls="fu-panel" onClick={() => setTab(t.id)}>
            {t.label}
            {t.id === 'queue' && flagged > 0 && <span className="pill pill-red fu-tabcount">{flagged} flagged</span>}
          </button>
        ))}
      </div>
      <div id="fu-panel" role="tabpanel" aria-labelledby={`fu-tab-${tab}`} style={{ marginTop: 16 }}>
        {tab === 'queue' && <Queue />}
        {tab === 'protocols' && <Protocols />}
        {tab === 'recall' && <Recall />}
      </div>
    </>
  )
}

/* ---------------------------------------------------------------- Queue */

function Queue() {
  const { state } = useStore()
  const groups = useMemo(() => {
    const weekEnd = addDays(state.today, 7)
    const day = (f: FollowUp) => f.dueAt.slice(0, 10)
    const byDue = (a: FollowUp, b: FollowUp) => (a.dueAt < b.dueAt ? -1 : 1)
    const open = state.followUps.filter(f => f.status !== 'closed')
    return [
      { id: 'flagged', title: 'Flagged', hint: 'Patient reported a problem. Staff action needed.', empty: 'No flagged follow-ups.', items: open.filter(f => f.status === 'flagged').sort(byDue) },
      {
        id: 'today',
        title: 'Due today',
        hint: 'Due now or overdue.',
        empty: 'Nothing due today.',
        items: open.filter(f => ['scheduled', 'due', 'sent'].includes(f.status) && day(f) <= state.today).sort(byDue),
      },
      {
        id: 'upcoming',
        title: 'Upcoming 7 days',
        hint: 'Scheduled from each protocol.',
        empty: 'No follow-ups scheduled in the next 7 days.',
        items: open.filter(f => ['scheduled', 'due', 'sent'].includes(f.status) && day(f) > state.today && day(f) <= weekEnd).sort(byDue),
      },
      { id: 'answered', title: 'Answered recently', hint: 'Patient replied with no problem. Close once reviewed.', empty: 'No recent answers.', items: open.filter(f => f.status === 'answered').sort((a, b) => (a.dueAt < b.dueAt ? 1 : -1)) },
    ]
  }, [state.followUps, state.today])

  return (
    <div className="stack">
      {groups.map(g => (
        <section key={g.id} className="card fu-group" aria-labelledby={`fu-g-${g.id}`}>
          <div className="card-head">
            <div className="row">
              <h2 id={`fu-g-${g.id}`}>{g.title}</h2>
              <span className={`pill${g.id === 'flagged' && g.items.length ? ' pill-red' : ''}`}>{g.items.length}</span>
              {g.id === 'flagged' && <WhyThisWorks id="postopCalls" />}
            </div>
            <span className="small muted">{g.hint}</span>
          </div>
          {g.items.length === 0 ? (
            <div className="empty">{g.empty}</div>
          ) : (
            <ul className="list">
              {g.items.map(f => (
                <li key={f.id}>
                  <FollowUpRow f={f} />
                </li>
              ))}
            </ul>
          )}
        </section>
      ))}
    </div>
  )
}

function FollowUpRow({ f }: { f: FollowUp }) {
  const { state, dispatch, toast } = useStore()
  const [showPreview, setShowPreview] = useState(false)
  const patient = patientById(state, f.patientId)
  const appt = state.appointments.find(a => a.id === f.appointmentId)
  const proc = appt ? procedureById(appt.procedureId) : undefined
  const protocol = state.protocols.find(p => p.id === f.protocolId)
  const step = protocol?.steps.find(s => s.id === f.stepId)
  const call = f.callId ? state.calls.find(c => c.id === f.callId) : undefined
  const now = nowDT(state)
  const channel = step ? CHANNEL[step.channel] : undefined
  const st = STATUS[f.status]
  const canSend = step?.channel === 'whatsapp' && (f.status === 'scheduled' || f.status === 'due')
  const awaiting = step?.channel === 'whatsapp' && f.status === 'sent'

  const reply = (text: string, flagged: boolean) => {
    dispatch({ type: 'RECORD_FOLLOWUP_REPLY', followUpId: f.id, reply: text, flagged })
    toast(flagged ? `${patient?.name ?? 'Patient'} asked for a call. Flagged.` : `Reply recorded for ${patient?.name ?? 'patient'}`)
  }

  return (
    <div className="fu-row">
      <div className="stack-sm">
        <PatientLink id={f.patientId} />
        <span className="small text-2">
          {proc ? proc.name : 'Procedure'}
          {appt?.tooth ? `, tooth ${appt.tooth}` : ''}
          {appt ? ` · ${fmtDate(appt.date, false)}` : ''}
        </span>
      </div>
      <div className="stack-sm">
        <span>{step ? step.purpose : 'Step no longer in protocol'}</span>
        {channel && (
          <span className="fu-chan small">
            <channel.Icon size={14} aria-hidden="true" />
            {channel.label}
          </span>
        )}
      </div>
      <div className="stack-sm">
        <span>{fmtDateTime(f.dueAt)}</span>
        <span className="small muted">{relative(f.dueAt, now)}</span>
      </div>
      <div className="stack-sm" style={{ alignItems: 'flex-start' }}>
        <StatusPill tone={st.tone}>{st.label}</StatusPill>
      </div>

      {(f.reply || (call?.summary && call.followUpId === f.id)) && (
        <div className="fu-extra">
          {f.reply && (
            <div className="fu-reply">
              <span className="muted">Reply: </span>
              {f.reply}
            </div>
          )}
          {call?.summary && (
            <div className="callout callout-ai">
              <div className="stack-sm">
                <span>
                  <AiTag /> Call summary
                </span>
                <span>{call.summary}</span>
              </div>
            </div>
          )}
        </div>
      )}

      {awaiting && (
        <div className="fu-extra">
          <span className="small muted">Simulate the patient's reply:</span>
          <div className="row" role="group" aria-label={`Simulate reply from ${patient?.name ?? 'patient'}`}>
            <button type="button" className="btn btn-sm" onClick={() => reply('1 - Feeling fine', false)}>
              1 Feeling fine
            </button>
            <button type="button" className="btn btn-sm" onClick={() => reply('2 - Some discomfort', false)}>
              2 Some discomfort
            </button>
            <button type="button" className="btn btn-sm" onClick={() => reply('3 - Please call me', true)}>
              3 Please call me
            </button>
          </div>
        </div>
      )}

      {showPreview && patient && step?.channel === 'whatsapp' && (
        <div className="fu-extra">
          <WhatsAppPreview kind="followupCheck" vars={{ name: patient.name.split(' ')[0] }} lang={patient.lang} showToggle={false} />
        </div>
      )}

      <div className="fu-actions" style={{ gridColumn: '1 / -1' }}>
        {step?.channel === 'whatsapp' && (
          <button type="button" className="btn btn-sm btn-ghost" aria-expanded={showPreview} onClick={() => setShowPreview(v => !v)}>
            {showPreview ? <ChevronUp size={14} aria-hidden="true" /> : <ChevronDown size={14} aria-hidden="true" />}
            Message preview
          </button>
        )}
        {canSend && patient && <SendNow f={f} patient={patient} />}
        {step?.channel === 'ai-call' && (
          <button type="button" className="btn btn-sm" onClick={() => dispatch({ type: 'NAVIGATE', view: 'calls' })}>
            <Phone size={14} aria-hidden="true" />
            Open call
          </button>
        )}
        {step?.channel === 'visit' && (
          <button type="button" className="btn btn-sm" onClick={() => dispatch({ type: 'NAVIGATE', view: 'diary' })}>
            <CalendarPlus size={14} aria-hidden="true" />
            Book
          </button>
        )}
        <button type="button" className="btn btn-sm btn-ghost" onClick={() => dispatch({ type: 'CLOSE_FOLLOWUP', followUpId: f.id })}>
          <X size={14} aria-hidden="true" />
          Close
        </button>
      </div>
    </div>
  )
}

function SendNow({ f, patient }: { f: FollowUp; patient: Patient }) {
  const { dispatch, toast } = useStore()
  const noOptIn = !patient.whatsappOptInAt
  return (
    <button
      type="button"
      className="btn btn-sm btn-wa"
      disabled={noOptIn}
      title={noOptIn ? 'No WhatsApp opt-in on file. Use a call or SMS.' : undefined}
      onClick={() => {
        dispatch({ type: 'SEND_FOLLOWUP', followUpId: f.id })
        toast(`WhatsApp check sent to ${patient.name}`)
      }}
    >
      <Send size={14} aria-hidden="true" />
      Send now
    </button>
  )
}

/* ------------------------------------------------------------ Protocols */

function Protocols() {
  const { state } = useStore()
  const [selected, setSelected] = useState<string>(state.protocols[0]?.id ?? '')
  const current = state.protocols.find(p => p.id === selected) ? selected : state.protocols[0]?.id

  if (state.protocols.length === 0) return <div className="card"><div className="empty">No protocols are set up.</div></div>

  return (
    <div className="fu-protocols">
      <nav className="card" aria-label="Protocols">
        <div className="card-head">
          <h2>Protocols</h2>
          <WhyThisWorks id="protocols" />
        </div>
        <ul className="fu-plist">
          {state.protocols.map(p => (
            <li key={p.id}>
              <button type="button" aria-current={p.id === current} onClick={() => setSelected(p.id)}>
                <div style={{ fontWeight: 600 }}>{procedureById(p.procedureId)?.name ?? 'Unknown procedure'}</div>
                <div className="small muted">
                  {p.steps.length} {p.steps.length === 1 ? 'step' : 'steps'}
                  {p.editedBy ? ` · Edited by ${p.editedBy}` : ''}
                </div>
              </button>
            </li>
          ))}
        </ul>
      </nav>
      {current && <ProtocolEditor key={current} protocolId={current} />}
    </div>
  )
}

/* --------------------------------------------------------------- Recall */

const TIERS: Patient['riskTier'][] = ['low', 'medium', 'high']
const MONTHS: Patient['recallMonths'][] = [3, 6, 12, 18, 24]

function Recall() {
  const { state, dispatch, toast } = useStore()
  const rows = recallDue(state)
  const scheduled = (pid: string) => state.calls.some(c => c.patientId === pid && c.campaign === 'recall' && c.disposition === 'pending')

  return (
    <section className="card" aria-labelledby="fu-recall">
      <div className="card-head">
        <div className="row">
          <h2 id="fu-recall">Recall due in the next 30 days</h2>
          <WhyThisWorks id="recall" />
        </div>
      </div>
      <div className="card-body">
        <div className="callout callout-amber">
          <div className="row">
            <span>Recall calls are promotional under TRAI rules. Call only patients who gave explicit consent, between 9 am and 9 pm.</span>
            <WhyThisWorks id="trai" />
          </div>
        </div>
      </div>
      {rows.length === 0 ? (
        <div className="empty">No patients are due for recall in the next 30 days.</div>
      ) : (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th scope="col">Patient</th>
                <th scope="col">Last visit</th>
                <th scope="col">Risk tier</th>
                <th scope="col">Interval</th>
                <th scope="col">Due</th>
                <th scope="col">Action</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ patient: p, lastVisit, dueInDays }) => {
                const done = scheduled(p.id)
                return (
                  <tr key={p.id}>
                    <td>
                      <PatientLink id={p.id} />
                    </td>
                    <td>{lastVisit ? <>{fmtDate(lastVisit.date)}<div className="small muted">{procedureById(lastVisit.procedureId).name}</div></> : <span className="muted">No visit on record</span>}</td>
                    <td>
                      <select
                        className="select"
                        aria-label={`Risk tier for ${p.name}`}
                        value={p.riskTier}
                        onChange={e => dispatch({ type: 'SET_RECALL', patientId: p.id, months: p.recallMonths, riskTier: e.target.value as Patient['riskTier'] })}
                      >
                        {TIERS.map(t => (
                          <option key={t} value={t}>
                            {t[0].toUpperCase() + t.slice(1)}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td>
                      <select
                        className="select"
                        aria-label={`Recall interval for ${p.name}`}
                        value={p.recallMonths}
                        onChange={e => dispatch({ type: 'SET_RECALL', patientId: p.id, months: Number(e.target.value) as Patient['recallMonths'], riskTier: p.riskTier })}
                      >
                        {MONTHS.map(m => (
                          <option key={m} value={m}>
                            {m} months
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="nowrap">{dueCell(dueInDays)}</td>
                    <td>
                      <button
                        type="button"
                        className="btn btn-sm"
                        disabled={done}
                        onClick={() => {
                          dispatch({ type: 'SCHEDULE_CALL', patientId: p.id, campaign: 'recall' })
                          toast(`Recall call scheduled for ${p.name}`)
                        }}
                      >
                        <Phone size={14} aria-hidden="true" />
                        {done ? 'Call scheduled' : 'Schedule recall call'}
                      </button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}

function dueCell(days: number): ReactNode {
  if (days < 0) return <StatusPill tone="red">Overdue {Math.abs(days)} {Math.abs(days) === 1 ? 'day' : 'days'}</StatusPill>
  if (days === 0) return <StatusPill tone="amber">Due today</StatusPill>
  return <span>In {days} {days === 1 ? 'day' : 'days'}</span>
}
