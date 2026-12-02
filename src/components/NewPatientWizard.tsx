import { CheckCircle2, XCircle } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { dentistById, PROCEDURES, procedureById } from '../domain/catalog'
import { LANG_LABEL } from '../domain/i18n'
import { patientById } from '../domain/selectors'
import { AI_DELAY_MS } from '../domain/simulate'
import { findFreeSlots, type Slot } from '../domain/slots'
import { addDays, fmtDate, fmtDateTime, fmtTime, inr, weekDates } from '../domain/time'
import type { Lang, ProcedureId } from '../domain/types'
import { useStore } from '../store'
import '../views/Patients.css'
import { LangToggle, WhatsAppPreview } from './WhatsAppPreview'
import { Modal } from './Modal'
import { Thinking } from './StatusPill'
import { WhyThisWorks } from './WhyThisWorks'

type Reason = 'Pain' | 'Check-up' | 'Cleaning' | 'Braces' | 'Other'
const REASONS: Reason[] = ['Pain', 'Check-up', 'Cleaning', 'Braces', 'Other']
const REASON_PROC: Record<Reason, ProcedureId> = {
  Pain: 'emergency',
  'Check-up': 'consult',
  Cleaning: 'scaling',
  Braces: 'ortho-adjust',
  Other: 'consult',
}
const STEPS = ['Call details', 'Send form', 'Review & merge', 'Book']

const shortCode = (id: string) => {
  let h = 7
  for (const c of `${id}smile`) h = (h * 31 + c.charCodeAt(0)) >>> 0
  return h.toString(36).slice(0, 5).padStart(5, 'a')
}

interface Booked {
  date: string
  start: number
  dentistId: string
  procedureId: ProcedureId
}

export function NewPatientWizard({ onClose, patientId }: { onClose: () => void; patientId?: string }) {
  const { state, dispatch, toast, openPatient } = useStore()
  const initial = patientId ? patientById(state, patientId) : undefined

  const [step, setStep] = useState<1 | 2 | 3 | 4>(() =>
    !initial ? 1 : initial.status === 'submitted' ? 3 : initial.status === 'active' ? 4 : 2,
  )
  // step 1
  const [name, setName] = useState('')
  const [digits, setDigits] = useState('')
  const [lang, setLang] = useState<Lang>('en')
  const [reason, setReason] = useState<Reason>('Check-up')
  const [tried, setTried] = useState(false)
  const [started, setStarted] = useState(false)
  // step 2
  const [previewLang, setPreviewLang] = useState<Lang | null>(null)
  const [waiting, setWaiting] = useState(false)
  // step 3
  const [showAll, setShowAll] = useState(false)
  const [readAll, setReadAll] = useState(false)
  // step 4
  const [procOverride, setProcOverride] = useState<ProcedureId | null>(null)
  const [dateSel, setDateSel] = useState<string | null>(null)
  const [slotKey, setSlotKey] = useState<string | null>(null)
  const [booked, setBooked] = useState<Booked | null>(null)

  const timer = useRef<number | null>(null)
  useEffect(() => () => { if (timer.current) window.clearTimeout(timer.current) }, [])

  const pid = patientId ?? (started ? state.selectedPatientId : null)
  const patient = patientById(state, pid)
  const sub = patient?.pendingSubmission

  const nameOk = name.trim().length >= 2
  const phoneOk = /^[6-9]\d{9}$/.test(digits)

  const startRegistration = () => {
    setTried(true)
    if (!nameOk || !phoneOk || started) return
    dispatch({
      type: 'START_REGISTRATION',
      name: name.trim(),
      phone: `+91 ${digits.slice(0, 5)} ${digits.slice(5)}`,
      lang,
    })
    setStarted(true)
    setStep(2)
  }

  const simulateSubmit = () => {
    if (!patient) return
    setWaiting(true)
    timer.current = window.setTimeout(() => {
      dispatch({ type: 'SIMULATE_PREREG_SUBMIT', patientId: patient.id })
      setWaiting(false)
      setStep(3)
    }, AI_DELAY_MS)
  }

  const merge = () => {
    if (!patient || !readAll) return
    dispatch({ type: 'MERGE_PREREG', patientId: patient.id })
    toast(`${patient.name} merged into the record`)
    setStep(4)
  }

  // booking data
  const procId = procOverride ?? REASON_PROC[reason]
  const proc = procedureById(procId)
  const dates = (() => {
    const week = weekDates(state.today).filter(d => d >= state.today)
    return week.length >= 3 ? week : [...week, ...weekDates(addDays(state.today, 7))]
  })()
  const date = dateSel && dates.includes(dateSel) ? dateSel : dates[0]
  const kind = reason === 'Pain' ? 'emergency' : 'new-patient'
  const slots: Slot[] = step === 4 && date
    ? (() => {
        const all = findFreeSlots(state, { date, minutes: proc.minutes, allowReserved: kind })
        return [...all.filter(s => s.reserved), ...all.filter(s => !s.reserved)].slice(0, 8)
      })()
    : []
  const keyOf = (s: Slot) => `${s.date}|${s.start}|${s.chair}`
  const chosen = slots.find(s => keyOf(s) === slotKey)

  const book = () => {
    if (!patient || !chosen) return
    dispatch({
      type: 'BOOK_APPOINTMENT',
      patientId: patient.id,
      date: chosen.date,
      start: chosen.start,
      chair: chosen.chair,
      dentistId: chosen.dentistId,
      procedureId: procId,
      note: `Reason: ${reason}`,
    })
    setBooked({ date: chosen.date, start: chosen.start, dentistId: chosen.dentistId, procedureId: procId })
  }

  const title = step === 1 ? 'New patient' : patient ? `New patient: ${patient.name}` : 'New patient'

  let footer
  if (step === 1) {
    footer = (
      <>
        <button type="button" className="btn" onClick={onClose}>Cancel</button>
        <button type="button" className="btn btn-primary" onClick={startRegistration}>Continue</button>
      </>
    )
  } else if (step === 2) {
    footer = (
      <>
        <button type="button" className="btn" onClick={onClose} disabled={waiting}>Finish later</button>
        <button type="button" className="btn btn-primary" onClick={simulateSubmit} disabled={waiting || !patient}>
          Simulate: patient submits the form
        </button>
      </>
    )
  } else if (step === 3) {
    footer = (
      <>
        <button type="button" className="btn" onClick={onClose}>Close</button>
        <button type="button" className="btn btn-primary" onClick={merge} disabled={!readAll || !sub}>Merge into record</button>
      </>
    )
  } else if (booked && patient) {
    footer = (
      <>
        <button type="button" className="btn" onClick={onClose}>Done</button>
        <button type="button" className="btn btn-primary" onClick={() => { openPatient(patient.id); onClose() }}>Open patient file</button>
      </>
    )
  } else {
    footer = (
      <>
        <button type="button" className="btn" onClick={onClose}>Skip booking</button>
        <button type="button" className="btn btn-primary" onClick={book} disabled={!chosen}>Book</button>
      </>
    )
  }

  const pLang = previewLang ?? patient?.lang ?? lang

  return (
    <Modal title={title} onClose={onClose} wide footer={footer}>
      <ol className="nps-steps" aria-label="Steps">
        {STEPS.map((label, i) => (
          <li key={label} aria-current={step === i + 1 ? 'step' : undefined} className={step > i + 1 ? 'done' : undefined}>
            <span className="n" aria-hidden="true">{step > i + 1 ? '✓' : i + 1}</span>
            <span className="lbl">{label}{step > i + 1 ? ' (done)' : ''}</span>
          </li>
        ))}
      </ol>

      {step === 1 && (
        <div className="nps-cols">
          <form className="stack" onSubmit={e => { e.preventDefault(); startRegistration() }} noValidate>
            <div className="field">
              <label htmlFor="np-name">Patient name</label>
              <input id="np-name" className="input" value={name} onChange={e => setName(e.target.value)} autoComplete="off" aria-invalid={tried && !nameOk} />
              {tried && !nameOk && <span className="nps-err">Enter the patient name.</span>}
            </div>
            <div className="field">
              <label htmlFor="np-phone">WhatsApp mobile</label>
              <div className="nps-phone-row">
                <span className="prefix" aria-hidden="true">+91</span>
                <input
                  id="np-phone" className="input" inputMode="numeric" maxLength={10} value={digits} placeholder="10 digits"
                  onChange={e => setDigits(e.target.value.replace(/\D/g, '').slice(0, 10))} aria-invalid={tried && !phoneOk}
                  aria-describedby="np-phone-help"
                />
              </div>
              <span id="np-phone-help" className={tried && !phoneOk ? 'nps-err' : 'small muted'}>
                {tried && !phoneOk ? 'Enter a 10 digit mobile number starting with 6, 7, 8 or 9.' : 'The form link goes to this number on WhatsApp.'}
              </span>
            </div>
            <fieldset className="field" style={{ border: 0, padding: 0, margin: 0 }}>
              <legend className="label">Preferred language</legend>
              <div className="nps-radios">
                {(Object.keys(LANG_LABEL) as Lang[]).map(l => (
                  <label key={l}>
                    <input type="radio" name="np-lang" value={l} checked={lang === l} onChange={() => setLang(l)} />
                    <span lang={l}>{LANG_LABEL[l]}</span>
                  </label>
                ))}
              </div>
            </fieldset>
            <div className="field">
              <label htmlFor="np-reason">Reason for visit</label>
              <select id="np-reason" className="select" value={reason} onChange={e => setReason(e.target.value as Reason)}>
                {REASONS.map(r => <option key={r}>{r}</option>)}
              </select>
            </div>
          </form>
          <div className="stack">
            <div className="callout callout-blue">
              <div className="stack-sm">
                <strong>Take only these on the phone. The patient fills the rest.</strong>
                <span>Date of birth, medical history, consent and ABHA are all on the WhatsApp form. Do not ask them on the call.</span>
              </div>
            </div>
            <div className="row"><span className="small muted">Why a form instead of a long call</span><WhyThisWorks id="prereg" /></div>
          </div>
        </div>
      )}

      {step === 2 && (
        <div className="nps-cols">
          <div className="stack">
            <h3>Form link sent on WhatsApp</h3>
            <p className="text-2">
              {patient ? `${patient.name}, ${patient.phone}.` : ''} The patient fills the form on their phone. The record stays as Waiting for form until they submit.
            </p>
            <div>
              <h4>What the form asks</h4>
              <ul className="stack-sm" style={{ margin: '6px 0 0', paddingLeft: 18 }}>
                <li>Date of birth, area, occupation, how they heard of the clinic</li>
                <li>Medical history: 12 yes/no questions with details</li>
                <li>Consent: WhatsApp messages and the DPDP privacy notice</li>
                <li>ABHA number (optional)</li>
              </ul>
            </div>
            {waiting && <Thinking label="Waiting for the patient to submit" />}
            <div className="row"><span className="small muted">Why the patient fills this</span><WhyThisWorks id="prereg" /></div>
          </div>
          <div className="stack-sm">
            <LangToggle value={pLang} onChange={setPreviewLang} />
            <WhatsAppPreview
              kind="prereg" lang={pLang} showToggle={false} buttonLabel="Open form"
              vars={{ name: patient?.name.split(' ')[0] ?? name, link: `brightmolar.example/f/${shortCode(pid ?? name)}` }}
            />
          </div>
        </div>
      )}

      {step === 3 && (
        sub && patient ? (
          <div className="stack-lg">
            <div className="callout callout-amber">
              <span>Submitted {fmtDateTime(sub.submittedAt)} by {patient.name}. Nothing is in the record until you merge.</span>
            </div>
            <section className="stack-sm" aria-labelledby="nps-details">
              <h3 id="nps-details">Details</h3>
              <div className="table-wrap">
                <table className="table nps-merge">
                  <thead><tr><th scope="col">Detail</th><th scope="col">On file now</th><th scope="col">Submitted by patient</th></tr></thead>
                  <tbody>
                    <tr><th scope="row">Date of birth</th><td className="muted">{patient.age ? `Age ${patient.age}` : 'Not on file'}</td><td>{fmtDate(sub.dob, false)}</td></tr>
                    <tr><th scope="row">Sex</th><td className="muted">{patient.sex === 'F' ? 'Female' : 'Male'}</td><td>{sub.sex === 'F' ? 'Female' : 'Male'}</td></tr>
                    <tr><th scope="row">Area</th><td className="muted">{patient.area || 'Not on file'}</td><td>{sub.area || 'Not given'}</td></tr>
                    <tr><th scope="row">Occupation</th><td className="muted">{patient.occupation || 'Not on file'}</td><td>{sub.occupation || 'Not given'}</td></tr>
                    <tr><th scope="row">Heard about us from</th><td className="muted">{patient.referralSource || 'Not on file'}</td><td>{sub.referralSource || 'Not given'}</td></tr>
                    <tr><th scope="row">ABHA</th><td className="muted">{patient.abha || 'Not on file'}</td><td>{sub.abha || 'Not given'}</td></tr>
                  </tbody>
                </table>
              </div>
            </section>
            <section className="stack-sm" aria-labelledby="nps-hist">
              <div className="row-between">
                <div className="row"><h3 id="nps-hist">Medical history</h3><WhyThisWorks id="historyYesOnly" /></div>
                <label className="check small">
                  <input type="checkbox" checked={showAll} onChange={e => setShowAll(e.target.checked)} />
                  Show all {sub.medicalHistory.length} questions
                </label>
              </div>
              {(() => {
                const rows = showAll ? sub.medicalHistory : sub.medicalHistory.filter(h => h.answer)
                if (!rows.length) return <div className="empty">No Yes answers. The patient reported no conditions, allergies or medicines.</div>
                return (
                  <ul className="nps-yes">
                    {rows.map(h => (
                      <li key={h.question}>
                        <div className="row-between">
                          <span>{h.question}</span>
                          <span className={`pill ${h.answer ? 'pill-amber' : ''}`}>{h.answer ? 'Yes' : 'No'}</span>
                        </div>
                        {h.detail && <div className="small text-2">{h.detail}</div>}
                      </li>
                    ))}
                  </ul>
                )
              })()}
            </section>
            <section className="stack-sm" aria-labelledby="nps-alerts">
              <h3 id="nps-alerts">Alerts that will be created</h3>
              {sub.alerts.length ? (
                <div className="row">{sub.alerts.map(a => <span key={a.label} className="pill pill-red">Alert: {a.label}</span>)}</div>
              ) : <div className="small muted">No alerts. The record will show no red flags.</div>}
            </section>
            <section className="stack-sm" aria-labelledby="nps-consent">
              <h3 id="nps-consent">Consents</h3>
              <div className="nps-consent">
                {sub.whatsappOptIn ? <CheckCircle2 size={16} color="var(--green)" aria-hidden="true" /> : <XCircle size={16} color="var(--red)" aria-hidden="true" />}
                <span>WhatsApp opt-in: {sub.whatsappOptIn ? `given ${fmtDateTime(sub.submittedAt)}` : 'not given'}</span>
              </div>
              <div className="nps-consent">
                {sub.dpdpConsent ? <CheckCircle2 size={16} color="var(--green)" aria-hidden="true" /> : <XCircle size={16} color="var(--red)" aria-hidden="true" />}
                <span>DPDP privacy notice: {sub.dpdpConsent ? `accepted ${fmtDateTime(sub.submittedAt)}` : 'not accepted'}</span>
              </div>
              {(!sub.whatsappOptIn || !sub.dpdpConsent) && (
                <div className="callout callout-red small">Missing consent. Ask the patient to accept it at the visit before treatment.</div>
              )}
            </section>
            <label className="check">
              <input type="checkbox" checked={readAll} onChange={e => setReadAll(e.target.checked)} />
              I have read every answer
            </label>
          </div>
        ) : (
          <div className="empty">There is no submitted form for this patient.</div>
        )
      )}

      {step === 4 && patient && (booked ? (
        <div className="nps-cols">
          <div className="stack">
            <div className="callout callout-green">
              <span>
                Booked {procedureById(booked.procedureId).name} for {patient.name} on {fmtDate(booked.date)} at {fmtTime(booked.start)} with {dentistById(booked.dentistId).name}.
              </span>
            </div>
            <p className="text-2">The confirmation below goes to the patient on WhatsApp. The 48 hour and 24 hour reminders are queued.</p>
          </div>
          <WhatsAppPreview
            kind="booking" lang={patient.lang} showToggle={false}
            vars={{ name: patient.name.split(' ')[0], date: fmtDate(booked.date), time: fmtTime(booked.start), doctor: dentistById(booked.dentistId).name }}
          />
        </div>
      ) : (
        <div className="stack-lg">
          <div className="grid-2">
            <div className="field">
              <label htmlFor="np-reason2">Reason for visit</label>
              <select id="np-reason2" className="select" value={reason} onChange={e => { setReason(e.target.value as Reason); setProcOverride(null); setSlotKey(null) }}>
                {REASONS.map(r => <option key={r}>{r}</option>)}
              </select>
            </div>
            <div className="field">
              <label htmlFor="np-proc">Procedure</label>
              <select id="np-proc" className="select" value={procId} onChange={e => { setProcOverride(e.target.value as ProcedureId); setSlotKey(null) }}>
                {PROCEDURES.map(p => <option key={p.id} value={p.id}>{p.name} ({p.minutes} min, {inr(p.fee)})</option>)}
              </select>
            </div>
          </div>
          <div className="small text-2">{proc.name}: {proc.minutes} min, fee {inr(proc.fee)}.</div>
          <div className="stack-sm">
            <div className="label" id="np-days">Day</div>
            <div className="nps-chips" role="group" aria-labelledby="np-days">
              {dates.map(d => (
                <button key={d} type="button" className="nps-chip" aria-pressed={d === date} onClick={() => { setDateSel(d); setSlotKey(null) }}>
                  {fmtDate(d)}{d === state.today ? ' (today)' : ''}
                </button>
              ))}
            </div>
          </div>
          <div className="stack-sm">
            <div className="row"><h3>Free slots</h3><WhyThisWorks id="slotGrid" /></div>
            {slots.length === 0 ? (
              <div className="empty">No free {proc.minutes} minute slots on {fmtDate(date)}. Pick another day.</div>
            ) : (
              <div className="nps-slots" role="group" aria-label="Free slots">
                {slots.map(s => (
                  <button key={keyOf(s)} type="button" className="btn nps-slot" aria-pressed={keyOf(s) === slotKey} onClick={() => setSlotKey(keyOf(s))}>
                    <span className="t">{fmtTime(s.start)}</span>
                    <span className="small text-2">{dentistById(s.dentistId).name}, chair {s.chair}</span>
                    {s.reserved && <span className="pill pill-brand">{s.reserved === 'emergency' ? 'Emergency slot' : 'Reserved for new patients'}</span>}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      ))}
    </Modal>
  )
}
