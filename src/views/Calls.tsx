import { ArrowDown, ArrowRight, ArrowUp, FileText, Phone } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { AiTag, StatusPill, Thinking, type Tone } from '../components/StatusPill'
import { CallTranscript } from '../components/CallTranscript'
import { LangToggle } from '../components/WhatsAppPreview'
import { Modal } from '../components/Modal'
import { PageHeader } from '../components/PageHeader'
import { PatientLink } from '../components/PatientLink'
import { WhyThisWorks } from '../components/WhyThisWorks'
import { AI_CALL_PROVIDERS, CLINIC, procedureById } from '../domain/catalog'
import { message } from '../domain/i18n'
import { nowDT } from '../domain/reducer'
import { escalations, patientById, pendingCalls, slaMinutesLeft } from '../domain/selectors'
import { AI_DELAY_MS, type CallScenario } from '../domain/simulate'
import { fmtDate, fmtDateTime, fmtTime, relative, splitDateTime } from '../domain/time'
import type { Call, Campaign, Disposition, FlagLevel, Lang, State } from '../domain/types'
import { useStore } from '../store'
import './Calls.css'

type Tab = 'escalations' | 'scheduled' | 'log' | 'settings'

const FLAG_LABEL: Record<FlagLevel, string> = { none: 'No flag', 'next-day': 'Next day', 'same-day': 'Same day', emergency: 'Emergency' }
const FLAG_TONE: Record<FlagLevel, Tone> = { none: 'neutral', 'next-day': 'blue', 'same-day': 'amber', emergency: 'solid-red' }
const DISP_LABEL: Record<Disposition, string> = { pending: 'Pending', reached: 'Reached', 'no-answer': 'No answer', voicemail: 'Voicemail', declined: 'Declined', 'wrong-number': 'Wrong number' }
const DISP_TONE: Record<Disposition, Tone> = { pending: 'neutral', reached: 'green', 'no-answer': 'amber', voicemail: 'amber', declined: 'red', 'wrong-number': 'red' }
const CAMPAIGN_LABEL: Record<Campaign, string> = { 'post-op': 'Post-op check-in', recall: 'Recall reminder', payment: 'Payment reminder' }
const LANG_NAME: Record<Lang, string> = { en: 'English', hi: 'Hindi', mr: 'Marathi' }
const TREND_WORD = { better: 'better', same: 'same', worse: 'worse' } as const
const RESOLVE_OPTIONS = ['Called back, advice given', 'Booked review visit', 'Sent to hospital emergency']
const SCENARIOS: { id: CallScenario; label: string; hint: string }[] = [
  { id: 'better', label: 'Recovering well', hint: 'Patient picks up, pain is settling.' },
  { id: 'worse', label: 'Getting worse', hint: 'Patient picks up, pain or swelling is up. Flags the doctor.' },
  { id: 'no-answer', label: 'No answer', hint: 'Phone rings out. Retry is scheduled.' },
]

function slaText(min: number) {
  const abs = Math.abs(min)
  const t = abs >= 120 ? `${Math.round(abs / 60)} h` : abs >= 60 ? `${Math.floor(abs / 60)} h ${abs % 60} min` : `${abs} min`
  return min >= 0 ? `${t} left` : `Overdue by ${t}`
}

function procedureContext(s: State, c: Call): string | null {
  const fu = c.followUpId ? s.followUps.find(f => f.id === c.followUpId) : undefined
  const ap = fu ? s.appointments.find(a => a.id === fu.appointmentId) : undefined
  if (!ap) return null
  const proc = procedureById(ap.procedureId)
  return `${proc.name}${ap.tooth ? `, tooth ${ap.tooth}` : ''}, ${fmtDate(ap.date)}`
}

function Trend({ call }: { call: Call }) {
  if (call.painScore === undefined) return <span className="muted">No pain score</span>
  const t = call.painTrend
  const Icon = t === 'worse' ? ArrowUp : t === 'better' ? ArrowDown : ArrowRight
  return (
    <span className={`pain ${t ?? ''}`}>
      Pain {call.painScore}/10
      {t && (
        <>
          <Icon size={14} aria-hidden="true" /> {TREND_WORD[t]}
        </>
      )}
    </span>
  )
}

export default function Calls() {
  const { state, dispatch, toast } = useStore()
  const [tab, setTab] = useState<Tab>('escalations')
  const [viewId, setViewId] = useState<string | null>(null)
  const [resolveId, setResolveId] = useState<string | null>(null)
  const [chooseId, setChooseId] = useState<string | null>(null)
  const [running, setRunning] = useState<{ callId: string; name: string } | null>(null)
  const [choice, setChoice] = useState(RESOLVE_OPTIONS[0])
  const [extra, setExtra] = useState('')
  const [lang, setLang] = useState<Lang>('en')
  const timer = useRef<number | null>(null)
  useEffect(() => () => { if (timer.current) window.clearTimeout(timer.current) }, [])

  const now = nowDT(state)
  const open = escalations(state)
  const pending = pendingCalls(state)
  const attempted = state.calls.filter(c => c.disposition !== 'pending')
  const reached = attempted.filter(c => c.disposition === 'reached')
  const rate = attempted.length ? Math.round((reached.length / attempted.length) * 100) : 0
  const postOpPain = reached.filter(c => c.campaign === 'post-op' && c.painScore !== undefined)
  const avgPain = postOpPain.length ? (postOpPain.reduce((n, c) => n + (c.painScore ?? 0), 0) / postOpPain.length).toFixed(1) : 'None'
  const scheduledToday = pending.filter(c => c.scheduledAt.startsWith(state.today)).length
  const resolved = state.calls.filter(c => c.flag !== 'none' && c.resolved)
  const log = [...attempted].sort((a, b) => (a.scheduledAt < b.scheduledAt ? 1 : -1))
  const name = (id: string) => patientById(state, id)?.name ?? id

  const startRun = (call: Call, scenario: CallScenario) => {
    setChooseId(null)
    setRunning({ callId: call.id, name: name(call.patientId) })
    timer.current = window.setTimeout(() => {
      dispatch({ type: 'RUN_CALL', callId: call.id, scenario })
      setRunning(null)
      setViewId(call.id)
    }, AI_DELAY_MS)
  }

  const chooseCall = state.calls.find(c => c.id === chooseId)
  const resolveCall = state.calls.find(c => c.id === resolveId)
  const submitResolve = () => {
    if (!resolveCall) return
    const resolution = extra.trim() ? `${choice}. ${extra.trim()}` : choice
    dispatch({ type: 'RESOLVE_ESCALATION', callId: resolveCall.id, resolution })
    toast(`Escalation for ${name(resolveCall.patientId)} resolved`)
    setResolveId(null)
    setExtra('')
    setChoice(RESOLVE_OPTIONS[0])
  }

  const tabs: [Tab, string][] = [
    ['escalations', `Escalations (${open.length})`],
    ['scheduled', `Scheduled (${pending.length})`],
    ['log', 'Call log'],
    ['settings', 'Settings'],
  ]

  const postOpProtocolStep = state.protocols.flatMap(p => p.steps).find(st => st.channel === 'ai-call' && st.offsetHours === 48)
  const questions = postOpProtocolStep?.questions ?? []
  const postOpSettings = state.campaigns.find(c => c.campaign === 'post-op')

  return (
    <>
      <PageHeader
        title="AI calls"
        intro="Automated 48-hour post-op calls, recall calls and payment reminders. They run from our in-house caller or a third-party provider. Anything worrying goes to a person on this screen."
        actions={<WhyThisWorks id="postopCalls" />}
      />

      <div className="calls-stats">
        <div className="card stat"><div className="label">Calls scheduled today</div><div className="value">{scheduledToday}</div><div className="sub">{pending.length} waiting in total</div></div>
        <div className="card stat"><div className="label">Reached rate</div><div className="value">{rate}%</div><div className="sub">{reached.length} reached of {attempted.length} attempted</div></div>
        <div className="card stat"><div className="label">Open escalations</div><div className="value" style={open.length ? { color: 'var(--red)' } : undefined}>{open.length}</div><div className="sub">{open.length ? 'Needs a call back' : 'Nothing waiting'}</div></div>
        <div className="card stat"><div className="label">Average pain score</div><div className="value">{avgPain}{postOpPain.length > 0 && <span className="small muted"> / 10</span>}</div><div className="sub">Reached post-op calls</div></div>
      </div>

      <div className="tabs calls-tabs" role="tablist" aria-label="AI calls sections">
        {tabs.map(([id, label]) => (
          <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)}>{label}</button>
        ))}
      </div>

      {tab === 'escalations' && (
        <div className="stack-lg" role="tabpanel">
          <section className="stack" aria-labelledby="esc-open">
            <h2 id="esc-open">Open escalations</h2>
            {open.length === 0 ? (
              <div className="card empty">No open escalations.</div>
            ) : (
              open.map(c => {
                const min = slaMinutesLeft(state, c)
                const overdue = min < 0
                const p = patientById(state, c.patientId)
                const ctx = procedureContext(state, c)
                return (
                  <article key={c.id} className={`card esc-card${overdue ? ' overdue' : ''}`}>
                    <div className="esc-top">
                      <div className="row">
                        <StatusPill tone={FLAG_TONE[c.flag]}>{FLAG_LABEL[c.flag]}</StatusPill>
                        <PatientLink id={c.patientId} />
                        {p && <span className="muted small">{p.age} y, {p.phone}</span>}
                      </div>
                      <span className={`esc-sla${overdue ? ' overdue' : ''}`}>{slaText(min)}</span>
                    </div>
                    {p && p.alerts.length > 0 && <div className="pills">{p.alerts.map(a => <StatusPill key={a.label} tone="red">{a.label}</StatusPill>)}</div>}
                    {ctx && <div className="small text-2">{ctx}</div>}
                    <p>{c.summary ?? 'No summary.'} <AiTag /></p>
                    <div className="row"><Trend call={c} /></div>
                    {c.symptoms.length > 0 && <div className="pills">{c.symptoms.map(sy => <StatusPill key={sy} tone="amber">{sy}</StatusPill>)}</div>}
                    <div className="row">
                      <button type="button" className="btn btn-sm" onClick={() => setViewId(c.id)}><FileText size={14} aria-hidden="true" /> Read transcript</button>
                      <button type="button" className="btn btn-sm btn-primary" onClick={() => setResolveId(c.id)}>Resolve</button>
                    </div>
                  </article>
                )
              })
            )}
          </section>
          <section className="stack" aria-labelledby="esc-done">
            <h2 id="esc-done">Resolved escalations</h2>
            {resolved.length === 0 ? (
              <div className="card empty">No resolved escalations yet.</div>
            ) : (
              <div className="card">
                <ul className="list">
                  {resolved.map(c => (
                    <li key={c.id}>
                      <div className="row-between">
                        <div className="row"><StatusPill tone={FLAG_TONE[c.flag]}>{FLAG_LABEL[c.flag]}</StatusPill><PatientLink id={c.patientId} showAlert={false} /><span className="muted small">{fmtDateTime(c.scheduledAt)}</span></div>
                        <button type="button" className="btn btn-sm btn-ghost" onClick={() => setViewId(c.id)}>Read transcript</button>
                      </div>
                      <div className="small text-2">{c.resolution ?? 'No resolution noted'}{c.resolvedBy && <span className="muted"> ({c.resolvedBy})</span>}</div>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>
        </div>
      )}

      {tab === 'scheduled' && (
        <section className="card" role="tabpanel" aria-labelledby="sched-h">
          <div className="card-head"><h2 id="sched-h">Scheduled calls</h2></div>
          {running && <div className="card-body"><Thinking label={`Calling ${running.name}`} /></div>}
          {pending.length === 0 ? (
            <div className="empty">No calls scheduled.</div>
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead><tr><th>Patient</th><th>Campaign</th><th>Scheduled</th><th>Provider</th><th>Language</th><th>Attempts</th><th><span className="sr-only" style={{ position: 'absolute', left: -9999 }}>Action</span></th></tr></thead>
                <tbody>
                  {pending.map(c => (
                    <tr key={c.id}>
                      <td><PatientLink id={c.patientId} /></td>
                      <td>{CAMPAIGN_LABEL[c.campaign]}</td>
                      <td>{fmtDateTime(c.scheduledAt)}<div className="small muted">{relative(c.scheduledAt, now)}</div></td>
                      <td>{c.provider}</td>
                      <td lang={c.lang}>{LANG_NAME[c.lang]}</td>
                      <td>{c.attempt}{c.disposition === 'no-answer' && <div className="small muted">Last: no answer</div>}</td>
                      <td><button type="button" className="btn btn-sm" disabled={!!running} onClick={() => setChooseId(c.id)}><Phone size={14} aria-hidden="true" /> Run now</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {tab === 'log' && (
        <section className="card" role="tabpanel" aria-labelledby="log-h">
          <div className="card-head"><h2 id="log-h">Call log</h2></div>
          {log.length === 0 ? (
            <div className="empty">No calls have been made yet.</div>
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead><tr><th>Date</th><th>Patient</th><th>Campaign</th><th>Provider</th><th>Outcome</th><th>Flag</th><th>Pain</th><th><span style={{ position: 'absolute', left: -9999 }}>Transcript</span></th></tr></thead>
                <tbody>
                  {log.map(c => (
                    <tr key={c.id} className="clickable" onClick={() => setViewId(c.id)}>
                      <td className="nowrap">{fmtDate(splitDateTime(c.scheduledAt).date)}, {fmtTime(splitDateTime(c.scheduledAt).minutes)}</td>
                      <td><PatientLink id={c.patientId} /></td>
                      <td>{CAMPAIGN_LABEL[c.campaign]}</td>
                      <td>{c.provider}</td>
                      <td><StatusPill tone={DISP_TONE[c.disposition]}>{DISP_LABEL[c.disposition]}</StatusPill></td>
                      <td><StatusPill tone={FLAG_TONE[c.flag]}>{FLAG_LABEL[c.flag]}</StatusPill></td>
                      <td>{c.painScore !== undefined ? `${c.painScore}/10` : <span className="muted">None</span>}</td>
                      <td><button type="button" className="btn btn-sm btn-ghost" onClick={e => { e.stopPropagation(); setViewId(c.id) }}>Transcript</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {tab === 'settings' && (
        <div className="stack-lg" role="tabpanel">
          <div className="grid-2">
            {state.campaigns.map(cs => {
              const prov = AI_CALL_PROVIDERS.find(p => p.name === cs.provider)
              const sel = `prov-${cs.campaign}`
              return (
                <section key={cs.campaign} className="card settings-card" aria-labelledby={`h-${cs.campaign}`}>
                  <div className="card-head"><h2 id={`h-${cs.campaign}`}>{cs.label}</h2></div>
                  <div className="card-body">
                    <div className="field">
                      <label htmlFor={sel}>Provider</label>
                      <select id={sel} className="select" value={cs.provider} onChange={e => { dispatch({ type: 'UPDATE_CAMPAIGN', campaign: cs.campaign, patch: { provider: e.target.value } }); toast(`${CAMPAIGN_LABEL[cs.campaign]} provider changed`) }}>
                        {AI_CALL_PROVIDERS.map(p => <option key={p.id} value={p.name}>{p.name}</option>)}
                      </select>
                      {prov && <p className="small muted">{prov.note}</p>}
                    </div>
                    <div>
                      <div className="row"><h3>Compliance</h3><WhyThisWorks id="trai" /></div>
                      <dl className="compliance">
                        <dt>Category</dt><dd>{cs.category === 'service' ? 'Service' : 'Promotional'}</dd>
                        <dt>Number series</dt><dd>{cs.numberSeries}</dd>
                        <dt>Calling window</dt><dd>{cs.callingWindow}</dd>
                        <dt>Explicit consent needed</dt><dd>{cs.needsExplicitConsent ? 'Yes' : 'No'}</dd>
                        <dt>Retry after</dt><dd>{cs.retryAfterHours} hours</dd>
                        <dt>Fallback channel</dt><dd>{cs.fallback === 'none' ? 'None' : cs.fallback === 'whatsapp' ? 'WhatsApp' : 'SMS'}</dd>
                      </dl>
                    </div>
                  </div>
                </section>
              )
            })}
          </div>

          <div className="grid-2">
            <section className="card settings-card" aria-labelledby="script-h">
              <div className="card-head"><h2 id="script-h">Script preview</h2><AiTag>AI script</AiTag></div>
              <div className="card-body">
                <LangToggle value={lang} onChange={setLang} />
                <div>
                  <h3>Opening line</h3>
                  <p className="opener" lang={lang}>{message('callOpener', lang, { clinic: CLINIC.name, name: 'Arjun' })}</p>
                </div>
                <div>
                  <h3>Post-op questions ({postOpSettings ? `${postOpSettings.provider}` : 'in-house'})</h3>
                  {questions.length === 0 ? <div className="empty">No questions set.</div> : <ol className="script-list">{questions.map(q => <li key={q}>{q}</li>)}</ol>}
                </div>
                <div>
                  <h3>Escalation rules</h3>
                  <ul className="script-list">
                    <li>Pain worse than previous call, bleeding over 1 hour, fever, swelling spreading, difficulty swallowing or breathing: same-day flag to doctor.</li>
                    <li>Emergency words: advise hospital emergency and flag as emergency.</li>
                  </ul>
                </div>
              </div>
            </section>
            <section className="card settings-card" aria-labelledby="conn-h">
              <div className="card-head"><h2 id="conn-h">Connect provider</h2></div>
              <div className="card-body">
                <div className="field">
                  <label htmlFor="api-key">API key</label>
                  <input id="api-key" className="input" type="password" disabled placeholder="Not available" />
                </div>
                <p className="small muted">Not connected in this prototype. No calls leave this screen. Results come from sample conversations.</p>
              </div>
            </section>
          </div>
        </div>
      )}

      {viewId && (
        <Modal title={`Call with ${name(state.calls.find(c => c.id === viewId)?.patientId ?? '')}`} onClose={() => setViewId(null)} wide>
          <CallTranscript callId={viewId} />
        </Modal>
      )}

      {resolveCall && (
        <Modal
          title={`Resolve escalation for ${name(resolveCall.patientId)}`}
          onClose={() => setResolveId(null)}
          footer={<><button type="button" className="btn" onClick={() => setResolveId(null)}>Cancel</button><button type="button" className="btn btn-primary" onClick={submitResolve}>Resolve</button></>}
        >
          <fieldset className="opt-list">
            <legend className="label">What was done</legend>
            {RESOLVE_OPTIONS.map(o => (
              <label key={o}><input type="radio" name="resolution" checked={choice === o} onChange={() => setChoice(o)} /> {o}</label>
            ))}
          </fieldset>
          <div className="field">
            <label htmlFor="res-extra">Details (optional)</label>
            <textarea id="res-extra" className="textarea" value={extra} onChange={e => setExtra(e.target.value)} placeholder="For example: advised warm saline rinses, review tomorrow 10:00." />
          </div>
        </Modal>
      )}

      {chooseCall && (
          <Modal title={`Run call for ${name(chooseCall.patientId)}`} onClose={() => setChooseId(null)}>
            <p className="small text-2" style={{ marginBottom: 10 }}>This is a simulation. Pick how the patient answers.</p>
            <div className="stack">
              {SCENARIOS.map(sc => (
                <button key={sc.id} type="button" className="btn" style={{ justifyContent: 'flex-start', flexDirection: 'column', alignItems: 'flex-start', whiteSpace: 'normal' }} onClick={() => startRun(chooseCall, sc.id)}>
                  <strong>{sc.label}</strong>
                  <span className="small muted">{sc.hint}</span>
                </button>
              ))}
            </div>
          </Modal>
      )}
    </>
  )
}
