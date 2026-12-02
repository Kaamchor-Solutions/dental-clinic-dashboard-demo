import {
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ClipboardList,
  FileText,
  Link2,
  PhoneCall,
  Receipt,
  StickyNote,
  X,
  type LucideIcon,
} from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { Odontogram, type ToothMark } from '../components/Odontogram'
import { PageHeader } from '../components/PageHeader'
import { AiTag, StatusPill, Thinking, type Tone } from '../components/StatusPill'
import { StoryboardPanel } from '../components/StoryboardPanel'
import { WhatsAppPreview } from '../components/WhatsAppPreview'
import { WhyThisWorks } from '../components/WhyThisWorks'
import { CLINIC, dentistById, procedureById } from '../domain/catalog'
import { LANG_LABEL } from '../domain/i18n'
import { NOTE_FIELD_KEYS, isFieldEmpty, nowDT } from '../domain/reducer'
import { patientById } from '../domain/selectors'
import { AI_DELAY_MS, simulateBrief } from '../domain/simulate'
import { fmtDate, fmtDateTime, fmtTime, inr, relative, toDateTime } from '../domain/time'
import type {
  ApptStatus,
  Call,
  FlagLevel,
  FollowUpStatus,
  Note,
  NoteFieldKey,
  Patient,
  PaymentStatus,
  State,
} from '../domain/types'
import { useStore } from '../store'
import './PatientRecord.css'

type TabId = 'timeline' | 'teeth' | 'notes' | 'history' | 'calls' | 'payments'
const TABS: { id: TabId; label: string }[] = [
  { id: 'timeline', label: 'Timeline' },
  { id: 'teeth', label: 'Teeth' },
  { id: 'notes', label: 'Notes' },
  { id: 'history', label: 'Medical history' },
  { id: 'calls', label: 'Calls & messages' },
  { id: 'payments', label: 'Payments' },
]

const FIELD_LABEL: Record<NoteFieldKey, string> = {
  chiefComplaint: 'Chief complaint',
  historyUpdate: 'History update',
  extraOral: 'Extra-oral',
  intraOral: 'Intra-oral',
  findings: 'Findings',
  diagnosis: 'Diagnosis',
  procedures: 'Procedures done',
  prescriptions: 'Prescriptions',
  consent: 'Consent',
  postOp: 'Post-op instructions',
  nextVisit: 'Next visit',
}

const APPT_TONE: Record<ApptStatus, Tone> = {
  booked: 'neutral',
  confirmed: 'brand',
  arrived: 'blue',
  'in-chair': 'blue',
  done: 'green',
  'no-show': 'red',
  cancelled: 'neutral',
}
const FLAG_TONE: Record<FlagLevel, Tone> = { none: 'neutral', 'next-day': 'amber', 'same-day': 'red', emergency: 'solid-red' }
const FLAG_LABEL: Record<FlagLevel, string> = { none: 'No flag', 'next-day': 'Flag: next day', 'same-day': 'Flag: same day', emergency: 'Flag: emergency' }
const PAY_TONE: Record<PaymentStatus, Tone> = { sent: 'amber', viewed: 'blue', paid: 'green', expired: 'red' }
const FU_TONE: Record<FollowUpStatus, Tone> = { scheduled: 'neutral', due: 'amber', sent: 'blue', answered: 'green', flagged: 'red', closed: 'neutral' }
const CAMPAIGN_LABEL: Record<Call['campaign'], string> = { 'post-op': 'Post-op check', recall: 'Recall', payment: 'Payment reminder' }
const SOURCE_LABEL: Record<Note['source'], string> = { audio: 'Dictation', scan: 'Scan', typed: 'Typed' }

const firstName = (name: string) => name.replace(/^(Mr|Mrs|Ms|Dr|Master|Baby)\.?\s+/i, '').split(' ')[0]
const invoiceTotal = (lines: { amount: number; gstRate: number }[]) => lines.reduce((s, l) => s + Math.round(l.amount * (1 + l.gstRate / 100)), 0)
const teethIn = (text: string) => Array.from(text.matchAll(/\b([1-4][1-8])\b/g), m => m[1])
const isRemoval = (text: string) => /extract|removal/i.test(text)

/* ---------------- Tooth data ---------------- */

interface ToothEvent {
  date: string
  kind: 'Finding' | 'Procedure' | 'Appointment' | 'Plan item'
  text: string
  noteId?: string
  mark?: ToothMark
}

function toothEvents(state: State, patientId: string): Record<string, ToothEvent[]> {
  const out: Record<string, ToothEvent[]> = {}
  const add = (tooth: string, ev: ToothEvent) => {
    ;(out[tooth] ??= []).push(ev)
  }
  for (const a of state.appointments.filter(x => x.patientId === patientId && x.tooth && x.status !== 'cancelled')) {
    const proc = procedureById(a.procedureId)
    const done = a.status === 'done'
    add(a.tooth!, {
      date: a.date,
      kind: 'Appointment',
      text: `${proc.name}, ${done ? 'done' : a.status.replace('-', ' ')} (${fmtTime(a.start)})`,
      mark: done ? (isRemoval(proc.name) ? 'missing' : 'treated') : undefined,
    })
  }
  for (const n of state.notes.filter(x => x.patientId === patientId)) {
    const date = n.createdAt.slice(0, 10)
    const draft = n.status === 'draft' ? ' (draft, not signed)' : ''
    for (const f of n.fields.findings) {
      for (const t of teethIn(f.tooth)) add(t, { date, kind: 'Finding', text: `${f.surface ? `${f.surface}: ` : ''}${f.finding}${draft}`, noteId: n.id, mark: 'finding' })
    }
    for (const pr of n.fields.procedures) {
      for (const t of teethIn(pr.tooth)) {
        add(t, { date, kind: 'Procedure', text: `${pr.procedure}${draft}`, noteId: n.id, mark: n.status === 'signed' ? (isRemoval(pr.procedure) ? 'missing' : 'treated') : undefined })
      }
    }
  }
  for (const pl of state.plans.filter(x => x.patientId === patientId && x.status !== 'completed')) {
    for (const it of pl.items.filter(i => !i.done && i.tooth)) {
      add(it.tooth!, { date: pl.createdOn, kind: 'Plan item', text: `${procedureById(it.procedureId).name}, planned (${inr(it.fee)})`, mark: 'planned' })
    }
  }
  for (const k of Object.keys(out)) out[k].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0))
  return out
}

function toothMarks(events: Record<string, ToothEvent[]>): Record<string, ToothMark> {
  const marks: Record<string, ToothMark> = {}
  for (const [tooth, evs] of Object.entries(events)) {
    // evs are newest first. A pending plan item shows as planned unless the tooth is already gone.
    const clinical = evs.find(e => e.mark && e.mark !== 'planned')
    const planned = evs.some(e => e.mark === 'planned')
    if (clinical?.mark === 'missing') marks[tooth] = 'missing'
    else if (planned) marks[tooth] = 'planned'
    else if (clinical?.mark) marks[tooth] = clinical.mark
  }
  return marks
}

/* ---------------- Page ---------------- */

export default function PatientRecord() {
  const { state, dispatch } = useStore()
  const p = patientById(state, state.selectedPatientId)
  if (!p) {
    return (
      <>
        <PageHeader title="Patient record" />
        <div className="card">
          <div className="empty">
            <p>No patient is selected.</p>
            <p style={{ marginTop: 10 }}>
              <button type="button" className="btn btn-primary" onClick={() => dispatch({ type: 'NAVIGATE', view: 'patients' })}>
                Back to Patients
              </button>
            </p>
          </div>
        </div>
      </>
    )
  }
  return <RecordBody key={p.id} patient={p} />
}

function RecordBody({ patient: p }: { patient: Patient }) {
  const { state, dispatch } = useStore()
  const [tab, setTab] = useState<TabId>('timeline')
  const [highlight, setHighlight] = useState<string | null>(null)
  const [bannerOff, setBannerOff] = useState(false)

  const goNote = (noteId: string) => {
    setTab('notes')
    setHighlight(noteId)
  }

  useEffect(() => {
    if (!highlight || tab !== 'notes') return
    document.getElementById(`note-${highlight}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    const t = setTimeout(() => setHighlight(null), 3500)
    return () => clearTimeout(t)
  }, [highlight, tab])

  const sideNotes = state.sideNotes.filter(n => n.patientId === p.id && (!n.expiresOn || n.expiresOn >= state.today))
  const recent = sideNotes.slice().reverse().slice(0, 2)
  const go = (view: 'diary' | 'payments' | 'casefiles') => dispatch({ type: 'NAVIGATE', view, patientId: p.id })

  return (
    <>
      <PageHeader
        title={p.name}
        intro={
          <>
            Patient since {fmtDate(p.registeredOn, false)}
            {p.referralSource ? ` · ${p.referralSource}` : ''}
          </>
        }
        actions={
          <>
            <button type="button" className="btn" onClick={() => go('diary')}>Book</button>
            <button type="button" className="btn" onClick={() => go('payments')}>Payment link</button>
            <button type="button" className="btn" onClick={() => go('casefiles')}>Case note</button>
          </>
        }
      />
      <div className="pr-layout">
        <StoryboardPanel patientId={p.id} />
        <div className="pr-main stack">
          {recent.length > 0 && !bannerOff && (
            <div className="callout callout-amber pr-banner" role="note">
              <div className="grow">
                <strong>Before you see {firstName(p.name)}</strong>
                <ul>
                  {recent.map(n => (
                    <li key={n.id}>{n.text}</li>
                  ))}
                </ul>
              </div>
              <button type="button" className="icon-btn" aria-label="Dismiss reminder" onClick={() => setBannerOff(true)}>
                <X size={16} />
              </button>
            </div>
          )}

          {p.status === 'prereg' && <PreRegWaiting patient={p} />}
          {p.status === 'submitted' && <SubmissionReview patient={p} />}

          <BriefCard patientId={p.id} onSource={goNote} />

          <div className="card">
            <div className="tabs" role="tablist" aria-label="Patient record sections">
              {TABS.map(t => (
                <button key={t.id} type="button" role="tab" id={`tab-${t.id}`} aria-selected={tab === t.id} aria-controls={`panel-${t.id}`} onClick={() => setTab(t.id)}>
                  {t.label}
                </button>
              ))}
            </div>
            <div className="card-body" role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`}>
              {tab === 'timeline' && <TimelineTab patient={p} onNote={goNote} />}
              {tab === 'teeth' && <TeethTab patient={p} onNote={goNote} />}
              {tab === 'notes' && <NotesTab patient={p} highlight={highlight} />}
              {tab === 'history' && <HistoryTab patient={p} />}
              {tab === 'calls' && <CallsTab patient={p} />}
              {tab === 'payments' && <PaymentsTab patient={p} />}
            </div>
          </div>
        </div>
      </div>
    </>
  )
}

/* ---------------- Intake cards ---------------- */

function PreRegWaiting({ patient: p }: { patient: Patient }) {
  return (
    <div className="card">
      <div className="card-head">
        <h2>Pre-registration</h2>
        <WhyThisWorks id="prereg" />
      </div>
      <div className="card-body stack">
        <div className="callout callout-amber">
          <span>Waiting for the patient to fill the WhatsApp form. The medical history is empty until then.</span>
        </div>
        <WhatsAppPreview kind="prereg" lang={p.lang} showToggle={false} vars={{ name: firstName(p.name), link: `brightmolar.example/f/${p.id}` }} />
        <p className="small muted">Message goes out in {LANG_LABEL[p.lang]}, the patient's language.</p>
      </div>
    </div>
  )
}

function SubmissionReview({ patient: p }: { patient: Patient }) {
  const { dispatch } = useStore()
  const [read, setRead] = useState(false)
  const sub = p.pendingSubmission
  if (!sub) return null
  const yes = sub.medicalHistory.filter(h => h.answer)
  const newAlerts = sub.alerts.filter(a => !p.alerts.some(x => x.label === a.label))
  return (
    <div className="card">
      <div className="card-head">
        <h2>Form submitted by patient</h2>
        <StatusPill tone="amber">Needs review</StatusPill>
      </div>
      <div className="card-body stack">
        <p className="small text-2">Submitted {fmtDateTime(sub.submittedAt)}. Nothing is in the record until you merge it.</p>
        <div>
          <h3 className="pr-h">Yes answers ({yes.length})</h3>
          {yes.length === 0 ? (
            <p className="small muted">The patient answered No to every question.</p>
          ) : (
            <ul className="pr-yes">
              {yes.map(h => (
                <li key={h.question}>
                  <strong>{h.question}</strong>
                  {h.detail && <div className="small text-2">{h.detail}</div>}
                </li>
              ))}
            </ul>
          )}
        </div>
        <div>
          <h3 className="pr-h">New alerts</h3>
          {newAlerts.length === 0 ? (
            <p className="small muted">No new alerts.</p>
          ) : (
            <div className="row">
              {newAlerts.map(a => (
                <StatusPill key={a.label} tone="red">{a.label}</StatusPill>
              ))}
            </div>
          )}
        </div>
        <div>
          <h3 className="pr-h">Consents</h3>
          <div className="row">
            <StatusPill tone={sub.whatsappOptIn ? 'green' : 'amber'}>WhatsApp messages: {sub.whatsappOptIn ? 'agreed' : 'not agreed'}</StatusPill>
            <StatusPill tone={sub.dpdpConsent ? 'green' : 'red'}>DPDP data consent: {sub.dpdpConsent ? 'given' : 'not given'}</StatusPill>
          </div>
        </div>
        <label className="check">
          <input type="checkbox" checked={read} onChange={e => setRead(e.target.checked)} />
          I have read every answer
        </label>
        <div>
          <button type="button" className="btn btn-primary" disabled={!read} onClick={() => dispatch({ type: 'MERGE_PREREG', patientId: p.id })}>
            Merge into record
          </button>
        </div>
      </div>
    </div>
  )
}

function BriefCard({ patientId, onSource }: { patientId: string; onSource: (noteId: string) => void }) {
  const { state } = useStore()
  return <BriefInner key={patientId} patientId={patientId} state={state} onSource={onSource} />
}

function BriefInner({ patientId, state, onSource }: { patientId: string; state: State; onSource: (noteId: string) => void }) {
  const [ready, setReady] = useState(false)
  useEffect(() => {
    const t = setTimeout(() => setReady(true), AI_DELAY_MS)
    return () => clearTimeout(t)
  }, [])
  const lines = simulateBrief(state, patientId)
  if (lines.length === 0) return null
  return (
    <div className="card pr-brief">
      <div className="card-head">
        <div className="row">
          <h2>Since last visit</h2>
          <AiTag>AI summary</AiTag>
          <WhyThisWorks id="aiBrief" />
        </div>
      </div>
      <div className="card-body stack-sm">
        <p className="small text-2">Check each line against its source.</p>
        {!ready ? (
          <Thinking label="Reading notes, calls and plans" />
        ) : (
          <ul className="pr-brief-list">
            {lines.map((l, i) => (
              <li key={i}>
                <span>{l.text}</span>
                {l.noteId && (
                  <button type="button" className="btn btn-sm" onClick={() => onSource(l.noteId!)}>
                    Source
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}

/* ---------------- Timeline ---------------- */

interface TimelineItem {
  key: string
  at: string
  when: string
  Icon: LucideIcon
  type: string
  title: ReactNode
  detail?: ReactNode
  pill?: ReactNode
  noteId?: string
}

function TimelineTab({ patient: p, onNote }: { patient: Patient; onNote: (id: string) => void }) {
  const { state } = useStore()
  const now = nowDT(state)
  const items: TimelineItem[] = []

  for (const a of state.appointments.filter(x => x.patientId === p.id)) {
    items.push({
      key: a.id, at: toDateTime(a.date, a.start), when: `${fmtDate(a.date)}, ${fmtTime(a.start)}`, Icon: CalendarDays, type: 'Appointment',
      title: `${procedureById(a.procedureId).name}${a.tooth ? `, tooth ${a.tooth}` : ''}`,
      detail: `${dentistById(a.dentistId).short}, chair ${a.chair}${a.note ? `. ${a.note}` : ''}`,
      pill: <StatusPill tone={APPT_TONE[a.status]}>{a.status.replace('-', ' ')}</StatusPill>,
    })
  }
  for (const n of state.notes.filter(x => x.patientId === p.id)) {
    items.push({
      key: n.id, at: n.createdAt, when: fmtDateTime(n.createdAt), Icon: FileText, type: 'Case note', noteId: n.id,
      title: n.fields.diagnosis || n.fields.chiefComplaint || 'No diagnosis entered yet',
      detail: `${SOURCE_LABEL[n.source]} · ${n.author}`,
      pill: n.status === 'signed' ? <StatusPill tone="green">Signed</StatusPill> : <><AiTag /> <StatusPill tone="amber">Draft</StatusPill></>,
    })
  }
  for (const c of state.calls.filter(x => x.patientId === p.id)) {
    items.push({
      key: c.id, at: c.scheduledAt, when: fmtDateTime(c.scheduledAt), Icon: PhoneCall, type: 'Call',
      title: `${CAMPAIGN_LABEL[c.campaign]}, ${c.disposition.replace('-', ' ')}`,
      detail: c.summary,
      pill: c.flag !== 'none' ? <StatusPill tone={FLAG_TONE[c.flag]}>{FLAG_LABEL[c.flag]}</StatusPill> : undefined,
    })
  }
  for (const l of state.payments.filter(x => x.patientId === p.id)) {
    items.push({
      key: l.id, at: l.createdAt, when: fmtDateTime(l.createdAt), Icon: Link2, type: 'Payment link',
      title: `${inr(l.amount)} for ${l.purpose}`,
      detail: `${l.provider} on ${l.channel === 'whatsapp' ? 'WhatsApp' : 'SMS'}${l.paidAt ? `. Paid ${fmtDateTime(l.paidAt)}${l.method ? ` by ${l.method}` : ''}` : ''}`,
      pill: <StatusPill tone={PAY_TONE[l.status]}>{l.status}</StatusPill>,
    })
  }
  for (const inv of state.invoices.filter(x => x.patientId === p.id)) {
    const total = invoiceTotal(inv.lines)
    items.push({
      key: inv.id, at: `${inv.date}T00:00`, when: fmtDate(inv.date), Icon: Receipt, type: 'Invoice',
      title: `${inv.number}, ${inr(total)}`,
      detail: inv.lines.map(l => l.description).join(', '),
      pill: <StatusPill tone={inv.paid >= total ? 'green' : 'amber'}>{inv.paid >= total ? 'Paid' : `${inr(inv.paid)} paid`}</StatusPill>,
    })
  }
  for (const f of state.followUps.filter(x => x.patientId === p.id)) {
    const step = state.protocols.find(pr => pr.id === f.protocolId)?.steps.find(s => s.id === f.stepId)
    items.push({
      key: f.id, at: f.dueAt, when: fmtDateTime(f.dueAt), Icon: ClipboardList, type: 'Follow-up',
      title: step?.purpose ?? 'Follow-up check',
      detail: f.reply,
      pill: <StatusPill tone={FU_TONE[f.status]}>{f.status}</StatusPill>,
    })
  }
  for (const s of state.sideNotes.filter(x => x.patientId === p.id)) {
    items.push({
      key: s.id, at: `${s.createdOn}T00:00`, when: fmtDate(s.createdOn), Icon: StickyNote, type: 'Side note',
      title: s.text, detail: s.author,
      pill: s.scope === 'family' ? <StatusPill tone="blue">Family</StatusPill> : undefined,
    })
  }
  items.sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0))

  return (
    <div className="stack">
      <h2>Timeline</h2>
      {items.length === 0 ? (
        <div className="empty">Nothing recorded for this patient yet.</div>
      ) : (
        <ol className="pr-timeline">
          {items.map(it => (
            <li key={it.key}>
              <span className="pr-tl-icon" aria-hidden="true"><it.Icon size={16} /></span>
              <div className="grow">
                <div className="small muted">
                  {it.type} · {it.when}
                  {it.at > now && ' · upcoming'}
                </div>
                <div className="pr-tl-title">{it.title}</div>
                {it.detail && <div className="small text-2">{it.detail}</div>}
                {it.noteId && (
                  <button type="button" className="btn btn-sm btn-ghost pr-link" onClick={() => onNote(it.noteId!)}>
                    Open note
                  </button>
                )}
              </div>
              {it.pill && <div className="pr-tl-pill">{it.pill}</div>}
            </li>
          ))}
        </ol>
      )}
    </div>
  )
}

/* ---------------- Teeth ---------------- */

function TeethTab({ patient: p, onNote }: { patient: Patient; onNote: (id: string) => void }) {
  const { state } = useStore()
  const [selected, setSelected] = useState<string | null>(null)
  const events = toothEvents(state, p.id)
  const marks = toothMarks(events)
  const hist = selected ? events[selected] ?? [] : []
  return (
    <div className="stack">
      <h2>Teeth</h2>
      <Odontogram marks={marks} selected={selected} onSelect={t => setSelected(s => (s === t ? null : t))} />
      <div className="pr-tooth-hist" aria-live="polite">
        {!selected ? (
          <p className="small muted">Select a tooth to see its findings, procedures and appointments.</p>
        ) : (
          <>
            <h3>Tooth {selected}</h3>
            {hist.length === 0 ? (
              <div className="empty">Nothing recorded for tooth {selected}.</div>
            ) : (
              <ul className="pr-hist-list">
                {hist.map((e, i) => (
                  <li key={i}>
                    <div className="small muted">{fmtDate(e.date)} · {e.kind}</div>
                    <div>{e.text}</div>
                    {e.noteId && (
                      <button type="button" className="btn btn-sm btn-ghost pr-link" onClick={() => onNote(e.noteId!)}>
                        Source note
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </div>
    </div>
  )
}

/* ---------------- Notes ---------------- */

function NotesTab({ patient: p, highlight }: { patient: Patient; highlight: string | null }) {
  const { state, dispatch } = useStore()
  const notes = state.notes.filter(n => n.patientId === p.id).sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))
  return (
    <div className="stack">
      <div className="row">
        <h2>Case notes</h2>
        <WhyThisWorks id="noteFields" />
        <WhyThisWorks id="addenda" label="Why addenda" />
      </div>
      {notes.length === 0 ? (
        <div className="empty">No case notes yet.</div>
      ) : (
        notes.map(n => (
          <article key={n.id} id={`note-${n.id}`} className={`pr-note${highlight === n.id ? ' pr-hl' : ''}`} aria-label={`Case note, ${fmtDateTime(n.createdAt)}`}>
            <header className="row-between">
              <div className="row">
                <strong>{fmtDateTime(n.createdAt)}</strong>
                <StatusPill tone="brand">{SOURCE_LABEL[n.source]}</StatusPill>
                {n.status === 'signed' ? (
                  <StatusPill tone="green"><CheckCircle2 size={12} aria-hidden="true" /> Signed by {n.author}{n.signedAt ? `, ${fmtDateTime(n.signedAt)}` : ''}</StatusPill>
                ) : (
                  <>
                    {n.source !== 'typed' && <AiTag />}
                    <StatusPill tone="amber">Draft, not signed</StatusPill>
                  </>
                )}
              </div>
              {n.status === 'draft' && (
                <button type="button" className="btn btn-sm btn-primary" onClick={() => dispatch({ type: 'NAVIGATE', view: 'casefiles', patientId: p.id })}>
                  Review in Case files
                </button>
              )}
            </header>
            <dl className="pr-fields">
              {NOTE_FIELD_KEYS.filter(k => !isFieldEmpty(n, k)).map(k => (
                <div key={k} className="pr-field">
                  <dt>{FIELD_LABEL[k]}</dt>
                  <dd>
                    <NoteFieldValue note={n} k={k} />
                  </dd>
                </div>
              ))}
            </dl>
            {n.addenda.length > 0 && (
              <div className="pr-addenda">
                <h3 className="pr-h">Addenda</h3>
                <ul>
                  {n.addenda.map((a, i) => (
                    <li key={i}>
                      <span className="small muted">{fmtDateTime(a.at)} · {a.author}</span>
                      <div>{a.text}</div>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </article>
        ))
      )}
    </div>
  )
}

function NoteFieldValue({ note, k }: { note: Note; k: NoteFieldKey }) {
  const f = note.fields
  if (k === 'findings')
    return (
      <ul className="pr-plain">
        {f.findings.map((x, i) => (
          <li key={i}><strong>{x.tooth}{x.surface ? ` ${x.surface}` : ''}:</strong> {x.finding}</li>
        ))}
      </ul>
    )
  if (k === 'procedures')
    return (
      <ul className="pr-plain">
        {f.procedures.map((x, i) => (
          <li key={i}>
            <strong>{x.tooth}:</strong> {x.procedure}
            {(x.material || x.anaesthetic) && <div className="small text-2">{[x.material, x.anaesthetic].filter(Boolean).join(' · ')}</div>}
          </li>
        ))}
      </ul>
    )
  if (k === 'prescriptions')
    return (
      <div className="table-wrap">
        <table className="table">
          <thead>
            <tr><th>Drug</th><th>Dose</th><th>Frequency</th><th>Days</th></tr>
          </thead>
          <tbody>
            {f.prescriptions.map((x, i) => (
              <tr key={i}><td>{x.drug}</td><td>{x.dose}</td><td>{x.frequency}</td><td>{x.days}</td></tr>
            ))}
          </tbody>
        </table>
      </div>
    )
  return <>{String(f[k])}</>
}

/* ---------------- Medical history ---------------- */

function HistoryTab({ patient: p }: { patient: Patient }) {
  const [yesOnly, setYesOnly] = useState(true)
  const rows = yesOnly ? p.medicalHistory.filter(h => h.answer) : p.medicalHistory
  return (
    <div className="stack">
      <div className="row-between">
        <div className="row">
          <h2>Medical history</h2>
          <WhyThisWorks id="historyYesOnly" />
        </div>
        <label className="check">
          <input type="checkbox" checked={yesOnly} onChange={e => setYesOnly(e.target.checked)} />
          Only Yes answers
        </label>
      </div>
      <div className="small text-2">
        {p.historyConfirmedOn ? `Last confirmed with the patient on ${fmtDate(p.historyConfirmedOn)}.` : 'Not confirmed with the patient yet.'}
      </div>
      {p.medicalHistory.length === 0 ? (
        <div className="empty">No medical history on file. {p.status === 'prereg' ? 'The patient has not filled the form yet.' : ''}</div>
      ) : rows.length === 0 ? (
        <div className="empty">Every answer is No. Untick the filter to see all questions.</div>
      ) : (
        <ul className="pr-q">
          {rows.map(h => (
            <li key={h.question} className={h.answer ? 'pr-q-yes' : ''}>
              <span className="grow">
                {h.question}
                {h.detail && <div className="small text-2">{h.detail}</div>}
              </span>
              <StatusPill tone={h.answer ? 'red' : 'neutral'}>{h.answer ? 'Yes' : 'No'}</StatusPill>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

/* ---------------- Calls & messages ---------------- */

function CallsTab({ patient: p }: { patient: Patient }) {
  const { state } = useStore()
  const [open, setOpen] = useState<string[]>([])
  const calls = state.calls.filter(c => c.patientId === p.id).sort((a, b) => (a.scheduledAt < b.scheduledAt ? 1 : -1))
  const fus = state.followUps.filter(f => f.patientId === p.id).sort((a, b) => (a.dueAt < b.dueAt ? 1 : -1))
  const toggle = (id: string) => setOpen(o => (o.includes(id) ? o.filter(x => x !== id) : [...o, id]))
  return (
    <div className="stack-lg">
      <section className="stack">
        <div className="row">
          <h2>Calls</h2>
          <WhyThisWorks id="postopCalls" />
        </div>
        {calls.length === 0 ? (
          <div className="empty">No calls yet.</div>
        ) : (
          calls.map(c => (
            <div key={c.id} className="pr-call">
              <div className="row-between">
                <div className="row">
                  <strong>{CAMPAIGN_LABEL[c.campaign]}</strong>
                  <span className="small muted">{fmtDateTime(c.scheduledAt)} · {LANG_LABEL[c.lang]} · attempt {c.attempt}</span>
                </div>
                <div className="row">
                  <StatusPill tone={c.disposition === 'reached' ? 'green' : 'neutral'}>{c.disposition.replace('-', ' ')}</StatusPill>
                  {c.flag !== 'none' && <StatusPill tone={FLAG_TONE[c.flag]}>{FLAG_LABEL[c.flag]}{c.resolved ? ', resolved' : ''}</StatusPill>}
                </div>
              </div>
              {c.summary && <p>{c.summary}</p>}
              {c.painScore !== undefined && (
                <p className="small text-2">Pain {c.painScore}/10{c.painTrend ? `, ${c.painTrend}` : ''}.{c.symptoms.length ? ` Symptoms: ${c.symptoms.join(', ')}.` : ''}</p>
              )}
              {c.resolution && <p className="small text-2">Resolved{c.resolvedBy ? ` by ${c.resolvedBy}` : ''}: {c.resolution}</p>}
              {c.transcript.length > 0 && (
                <>
                  <button type="button" className="btn btn-sm btn-ghost pr-link" aria-expanded={open.includes(c.id)} aria-controls={`tr-${c.id}`} onClick={() => toggle(c.id)}>
                    {open.includes(c.id) ? <ChevronDown size={14} aria-hidden="true" /> : <ChevronRight size={14} aria-hidden="true" />}
                    Transcript ({LANG_LABEL[c.lang]})
                  </button>
                  {open.includes(c.id) && (
                    <ul className="pr-transcript" id={`tr-${c.id}`} lang={c.lang}>
                      {c.transcript.map((t, i) => (
                        <li key={i}>
                          <span className="pr-speaker">{t.speaker === 'ai' ? 'AI caller' : t.speaker === 'staff' ? 'Staff' : 'Patient'}</span> {t.text}
                        </li>
                      ))}
                    </ul>
                  )}
                </>
              )}
            </div>
          ))
        )}
      </section>
      <section className="stack">
        <h2>Follow-ups</h2>
        {fus.length === 0 ? (
          <div className="empty">No follow-ups scheduled.</div>
        ) : (
          <ul className="pr-fu">
            {fus.map(f => {
              const step = state.protocols.find(pr => pr.id === f.protocolId)?.steps.find(s => s.id === f.stepId)
              return (
                <li key={f.id}>
                  <div className="grow">
                    <strong>{step?.purpose ?? 'Follow-up check'}</strong>
                    <div className="small muted">
                      {fmtDateTime(f.dueAt)} · {step?.channel === 'ai-call' ? 'AI call' : step?.channel === 'whatsapp' ? 'WhatsApp' : 'Visit'}
                    </div>
                    {f.reply && <div className="small text-2">Reply: {f.reply}</div>}
                  </div>
                  <StatusPill tone={FU_TONE[f.status]}>{f.status}</StatusPill>
                </li>
              )
            })}
          </ul>
        )}
      </section>
    </div>
  )
}

/* ---------------- Payments ---------------- */

function PaymentsTab({ patient: p }: { patient: Patient }) {
  const { state } = useStore()
  const now = nowDT(state)
  const plans = state.plans.filter(x => x.patientId === p.id)
  const links = state.payments.filter(x => x.patientId === p.id).sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))
  const invoices = state.invoices.filter(x => x.patientId === p.id).sort((a, b) => (a.date < b.date ? 1 : -1))
  return (
    <div className="stack-lg">
      <section className="stack">
        <h2>Treatment plans</h2>
        {plans.length === 0 ? (
          <div className="empty">No treatment plans.</div>
        ) : (
          plans.map(pl => (
            <div key={pl.id} className="pr-call">
              <div className="row-between">
                <strong>Plan from {fmtDate(pl.createdOn)}</strong>
                <StatusPill tone={pl.status === 'completed' ? 'green' : pl.status === 'accepted' ? 'brand' : 'amber'}>{pl.status}</StatusPill>
              </div>
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr><th>Procedure</th><th>Tooth</th><th>Status</th><th className="pr-num">Fee</th></tr>
                  </thead>
                  <tbody>
                    {pl.items.map((it, i) => (
                      <tr key={i}>
                        <td>{procedureById(it.procedureId).name}</td>
                        <td>{it.tooth ?? '-'}</td>
                        <td>{it.done ? <StatusPill tone="green">Done</StatusPill> : <StatusPill>Pending</StatusPill>}</td>
                        <td className="pr-num mono">{inr(it.fee)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="small text-2">
                Total {inr(pl.items.reduce((s, i) => s + i.fee, 0))}. Deposit required {inr(pl.depositRequired)}.
              </p>
            </div>
          ))
        )}
      </section>
      <section className="stack">
        <div className="row">
          <h2>Payment links</h2>
          <WhyThisWorks id="paymentLinks" />
        </div>
        {links.length === 0 ? (
          <div className="empty">No payment links sent.</div>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr><th>Sent</th><th>Purpose</th><th className="pr-num">Amount</th><th>Status</th></tr>
              </thead>
              <tbody>
                {links.map(l => (
                  <tr key={l.id}>
                    <td className="nowrap">{fmtDateTime(l.createdAt)}</td>
                    <td>
                      {l.purpose}
                      <div className="small muted">{l.provider}, {l.channel === 'whatsapp' ? 'WhatsApp' : 'SMS'}, {l.remindersSent} reminders</div>
                    </td>
                    <td className="pr-num mono">{inr(l.amount)}</td>
                    <td>
                      <StatusPill tone={PAY_TONE[l.status]}>{l.status}</StatusPill>
                      <div className="small muted">
                        {l.paidAt ? `${fmtDateTime(l.paidAt)}${l.method ? `, ${l.method}` : ''}` : `Expires ${relative(l.expiresAt, now)}`}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      <section className="stack">
        <div className="row">
          <h2>Invoices</h2>
          <WhyThisWorks id="gst" />
        </div>
        {invoices.length === 0 ? (
          <div className="empty">No invoices issued.</div>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr><th>Number</th><th>Date</th><th>Items</th><th className="pr-num">Total</th><th className="pr-num">Paid</th></tr>
              </thead>
              <tbody>
                {invoices.map(inv => (
                  <tr key={inv.id}>
                    <td className="nowrap">{inv.number}</td>
                    <td className="nowrap">{fmtDate(inv.date)}</td>
                    <td>{inv.lines.map(l => l.description).join(', ')}</td>
                    <td className="pr-num mono">{inr(invoiceTotal(inv.lines))}</td>
                    <td className="pr-num mono">{inr(inv.paid)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      <p className="small muted">{CLINIC.name}, GSTIN {CLINIC.gstin}</p>
    </div>
  )
}
