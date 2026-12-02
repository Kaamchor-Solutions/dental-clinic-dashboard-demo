import { AlertTriangle, Lock, Plus, Trash2 } from 'lucide-react'
import { useId, useState, type ReactNode } from 'react'
import { procedureById } from '../domain/catalog'
import { canSign, isFieldEmpty, MANDATORY_NOTE_FIELDS, nowDT } from '../domain/reducer'
import { patientById } from '../domain/selectors'
import { fmtDateTime } from '../domain/time'
import type { Note, NoteFieldKey, NoteFields, Patient } from '../domain/types'
import { useStore } from '../store'
import '../views/CaseFiles.css'
import { PatientLink } from './PatientLink'
import { AiTag, StatusPill } from './StatusPill'
import { WhyThisWorks } from './WhyThisWorks'

type Row = Record<string, string | number | undefined>
interface Col {
  key: string
  placeholder: string
  label: string
  type?: 'number'
  cls?: string
}

const FIELDS: { key: NoteFieldKey; label: string; kind: 'text' | 'area' | 'rows'; hint?: string }[] = [
  { key: 'chiefComplaint', label: "Chief complaint (patient's words)", kind: 'area' },
  { key: 'historyUpdate', label: 'Medical history update', kind: 'area' },
  { key: 'extraOral', label: 'Extra-oral exam', kind: 'area' },
  { key: 'intraOral', label: 'Intra-oral exam', kind: 'area' },
  { key: 'findings', label: 'Findings', kind: 'rows' },
  { key: 'diagnosis', label: 'Diagnosis', kind: 'area' },
  { key: 'procedures', label: 'Treatment done', kind: 'rows' },
  { key: 'prescriptions', label: 'Prescriptions', kind: 'rows' },
  { key: 'consent', label: 'Consent', kind: 'area' },
  { key: 'postOp', label: 'Post-op advice', kind: 'area' },
  { key: 'nextVisit', label: 'Next visit', kind: 'area' },
]

const COLS: Partial<Record<NoteFieldKey, Col[]>> = {
  findings: [
    { key: 'tooth', placeholder: '36', label: 'Tooth (FDI)', cls: 'nr-c-sm' },
    { key: 'surface', placeholder: 'O, MOD', label: 'Surface', cls: 'nr-c-sm' },
    { key: 'finding', placeholder: 'Deep caries, TTP', label: 'Finding', cls: 'nr-c-lg' },
  ],
  procedures: [
    { key: 'tooth', placeholder: '36', label: 'Tooth (FDI)', cls: 'nr-c-sm' },
    { key: 'procedure', placeholder: 'Extraction', label: 'Procedure', cls: 'nr-c-lg' },
    { key: 'material', placeholder: 'Material', label: 'Material', cls: 'nr-c-md' },
    { key: 'anaesthetic', placeholder: 'LA: drug, dose, site', label: 'Anaesthetic (drug, dose, site)', cls: 'nr-c-lg' },
  ],
  prescriptions: [
    { key: 'drug', placeholder: 'Paracetamol', label: 'Drug', cls: 'nr-c-md' },
    { key: 'dose', placeholder: '650 mg', label: 'Dose', cls: 'nr-c-sm' },
    { key: 'frequency', placeholder: 'Three times a day', label: 'Frequency', cls: 'nr-c-md' },
    { key: 'days', placeholder: 'Days', label: 'Days', type: 'number', cls: 'nr-c-xs' },
  ],
}

const BLANK_ROW: Partial<Record<NoteFieldKey, Row>> = {
  findings: { tooth: '', surface: '', finding: '' },
  procedures: { tooth: '', procedure: '', material: '', anaesthetic: '' },
  prescriptions: { drug: '', dose: '', frequency: '', days: 0 },
}

const ADD_LABEL: Partial<Record<NoteFieldKey, string>> = { findings: 'Add finding', procedures: 'Add treatment', prescriptions: 'Add prescription' }

const fieldLabel = (k: NoteFieldKey) => FIELDS.find(f => f.key === k)?.label ?? k
const SOURCE_LABEL = { audio: 'Dictation', scan: 'Scan', typed: 'Typed' } as const

/** Local drug safety check. Compares prescriptions against the patient's alerts. */
function drugSafety(patient: Patient | undefined, note: Note): { id: string; text: string }[] {
  if (!patient) return []
  const drugs = note.fields.prescriptions.map(p => p.drug)
  const out: { id: string; text: string }[] = []
  const pen = patient.alerts.find(a => a.kind === 'allergy' && /penicillin/i.test(a.label))
  const penDrug = drugs.find(d => /amox|penicillin|augmentin/i.test(d))
  if (pen && penDrug) {
    out.push({ id: 'pen', text: 'Penicillin allergy on file. Amoxicillin prescribed. Choose a non-penicillin antibiotic (for example azithromycin) or confirm the allergy history with the patient before signing.' })
  }
  const anti = patient.alerts.find(a => a.kind === 'anticoagulant')
  const nsaid = drugs.find(d => /ibuprofen|diclofenac|aspirin|metronidazole|aceclofenac/i.test(d))
  if (anti && nsaid) {
    out.push({
      id: 'anti',
      text: `${anti.label} on file. ${nsaid} prescribed. This drug raises bleeding risk and can push the INR up. Check the latest INR and consider paracetamol instead.`,
    })
  }
  return out
}

interface Range {
  start: number
  end: number
}

function findRanges(text: string, quote: string): Range[] {
  const lower = text.toLowerCase()
  const whole = lower.indexOf(quote.toLowerCase())
  if (whole >= 0) return [{ start: whole, end: whole + quote.length }]
  return quote
    .split(' / ')
    .map(p => p.trim())
    .filter(Boolean)
    .flatMap(p => {
      const i = lower.indexOf(p.toLowerCase())
      return i >= 0 ? [{ start: i, end: i + p.length }] : []
    })
}

function Transcript({ text, quote }: { text: string; quote?: string }) {
  const flags = new Uint8Array(text.length)
  if (quote) for (const r of findRanges(text, quote)) flags.fill(1, r.start, r.end)
  const unclear: string[] = []
  for (const m of text.matchAll(/(\S+\s)?(\(\?\)|\?\?)/g)) {
    const start = m.index ?? 0
    for (let i = start; i < start + m[0].length; i++) flags[i] |= 2
    unclear.push(m[0].trim())
  }
  const parts: ReactNode[] = []
  let i = 0
  while (i < text.length) {
    let j = i + 1
    while (j < text.length && flags[j] === flags[i]) j++
    const chunk = text.slice(i, j)
    const f = flags[i]
    if (f === 0) parts.push(chunk)
    else
      parts.push(
        <mark key={i} className={`${f & 1 ? 'nr-hit' : ''} ${f & 2 ? 'nr-unclear' : ''}`} title={f & 2 ? 'Unclear in scan' : undefined}>
          {chunk}
        </mark>,
      )
    i = j
  }
  return (
    <>
      <p className="nr-transcript">{parts}</p>
      {unclear.length > 0 && (
        <p className="nr-unclear-note small">
          <AlertTriangle size={13} aria-hidden="true" /> Unclear in scan: {unclear.map(u => `"${u}"`).join(', ')}. Check against the paper.
        </p>
      )}
    </>
  )
}

export function NoteReview({ noteId }: { noteId: string }) {
  const { state, dispatch, toast } = useStore()
  const uid = useId()
  const [hover, setHover] = useState<NoteFieldKey | null>(null)
  const [focus, setFocus] = useState<NoteFieldKey | null>(null)
  const [addendum, setAddendum] = useState('')
  const note = state.notes.find(n => n.id === noteId)
  if (!note) return <div className="card"><div className="empty">This note is no longer available.</div></div>

  const patient = patientById(state, note.patientId)
  const appt = note.appointmentId ? state.appointments.find(a => a.id === note.appointmentId) : undefined
  const signed = note.status === 'signed'
  const active = hover ?? focus
  const quote = active ? note.sourceSpans[active] : undefined
  const warnings = signed ? [] : drugSafety(patient, note)
  const required = MANDATORY_NOTE_FIELDS
  const checkedCount = required.filter(f => note.confirmedFields.includes(f)).length
  const missing = required.filter(f => !note.confirmedFields.includes(f))
  const ready = canSign(note)
  const reasonId = `${uid}-reason`

  const setField = (field: NoteFieldKey, value: NoteFields[NoteFieldKey]) => dispatch({ type: 'UPDATE_NOTE_FIELD', noteId, field, value })
  const toggle = (field: NoteFieldKey) => dispatch({ type: 'TOGGLE_NOTE_FIELD_CONFIRMED', noteId, field })
  const markNA = (field: NoteFieldKey) => {
    if (!Array.isArray(note.fields[field])) setField(field, 'N/A')
    if (!note.confirmedFields.includes(field)) toggle(field)
  }
  const transcriptTitle = note.source === 'scan' ? 'What the AI read' : note.source === 'audio' ? 'What the AI heard' : 'Typed note'

  const renderField = (def: (typeof FIELDS)[number]) => {
    const { key, label, kind } = def
    const id = `${uid}-${key}`
    const isRequired = MANDATORY_NOTE_FIELDS.includes(key)
    const empty = isFieldEmpty(note, key)
    const confirmed = note.confirmedFields.includes(key)
    const span = note.sourceSpans[key]
    const naArray = empty && Array.isArray(note.fields[key]) && confirmed
    const flagEmpty = !signed && empty && !naArray
    const rows = kind === 'rows' ? (note.fields[key] as unknown as Row[]) : []
    const cols = COLS[key] ?? []
    const value = kind === 'rows' ? '' : String(note.fields[key])

    return (
      <div
        key={key}
        className={`nr-field${flagEmpty ? ' is-empty' : ''}${active === key ? ' is-active' : ''}`}
        onMouseEnter={() => setHover(key)}
        onMouseLeave={() => setHover(null)}
        onFocus={() => setFocus(key)}
        onBlur={() => setFocus(null)}
        tabIndex={signed ? 0 : undefined}
        role={signed ? 'group' : undefined}
        aria-label={signed ? label : undefined}
      >
        <div className="row-between nr-field-head">
          {kind === 'rows' || signed ? (
            <span className="nr-label" id={`${id}-l`}>{label}</span>
          ) : (
            <label className="nr-label" htmlFor={id}>{label}</label>
          )}
          <span className="row" style={{ gap: 6 }}>
            {isRequired && <StatusPill tone={flagEmpty ? 'amber' : 'neutral'}>Required</StatusPill>}
            {signed && confirmed && <StatusPill tone="green">Checked</StatusPill>}
          </span>
        </div>

        {signed ? (
          kind === 'rows' ? (
            rows.length === 0 ? (
              <p className="muted">{naArray ? 'N/A' : 'Nothing recorded.'}</p>
            ) : (
              <ul className="nr-ro-rows">
                {rows.map((r, i) => (
                  <li key={i}>{cols.map(c => (r[c.key] ? `${c.key === 'days' ? `${r[c.key]} days` : r[c.key]}` : null)).filter(Boolean).join(' · ')}</li>
                ))}
              </ul>
            )
          ) : (
            <p className="nr-ro-text">{value || <span className="muted">Nothing recorded.</span>}</p>
          )
        ) : kind === 'rows' ? (
          <div role="group" aria-labelledby={`${id}-l`} className="stack-sm">
            {rows.map((r, i) => (
              <div className="nr-row" key={i}>
                {cols.map(c => (
                  <input
                    key={c.key}
                    className={`input ${c.cls ?? ''}`}
                    type={c.type ?? 'text'}
                    min={c.type === 'number' ? 0 : undefined}
                    inputMode={c.type === 'number' ? 'numeric' : undefined}
                    placeholder={c.placeholder}
                    aria-label={`${label} row ${i + 1}: ${c.label}`}
                    value={c.type === 'number' ? (Number(r[c.key]) || '') : (r[c.key] ?? '')}
                    onChange={e => {
                      const v = c.type === 'number' ? Number(e.target.value) || 0 : e.target.value
                      setField(key, rows.map((x, xi) => (xi === i ? { ...x, [c.key]: v } : x)) as unknown as NoteFields[NoteFieldKey])
                    }}
                  />
                ))}
                <button
                  type="button"
                  className="icon-btn"
                  aria-label={`Remove ${label.toLowerCase()} row ${i + 1}`}
                  onClick={() => setField(key, rows.filter((_, xi) => xi !== i) as unknown as NoteFields[NoteFieldKey])}
                >
                  <Trash2 size={15} aria-hidden="true" />
                </button>
              </div>
            ))}
            <div>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => setField(key, [...rows, { ...BLANK_ROW[key] }] as unknown as NoteFields[NoteFieldKey])}
              >
                <Plus size={14} aria-hidden="true" /> {ADD_LABEL[key]}
              </button>
            </div>
          </div>
        ) : (
          <textarea id={id} className="textarea nr-area" rows={2} value={value} onChange={e => setField(key, e.target.value)} />
        )}

        {span && (
          <p className="nr-heard small muted">
            Heard: “{span}”{/\(\?\)|\?\?/.test(span) && <span className="nr-unclear-tag"> Unclear in scan</span>}
          </p>
        )}
        {flagEmpty && (
          <div className="nr-empty-msg small">
            <span>Not captured. Add it, or mark N/A.</span>
            <button type="button" className="btn btn-sm" onClick={() => markNA(key)}>Mark N/A</button>
          </div>
        )}
        {naArray && !signed && <p className="small muted">Marked N/A.</p>}
        {!signed && (
          <label className="check small nr-check">
            <input type="checkbox" checked={confirmed} aria-label={`Checked: ${label}`} onChange={() => toggle(key)} />
            Checked
          </label>
        )}
      </div>
    )
  }

  return (
    <section className="card nr" aria-label={`Case note for ${patient?.name ?? 'patient'}`}>
      <div className="card-head nr-head">
        <div>
          <h2>{patient?.name ?? note.patientId}</h2>
          <p className="small muted">
            {SOURCE_LABEL[note.source]} · {note.author} · {fmtDateTime(note.createdAt)}
            {appt && ` · ${procedureById(appt.procedureId).name}${appt.tooth ? ` ${appt.tooth}` : ''}`}
          </p>
        </div>
        {signed ? (
          <span className="row small nr-signed">
            <Lock size={14} aria-hidden="true" /> Signed by {note.author}, {note.signedAt ? fmtDateTime(note.signedAt) : ''}
          </span>
        ) : (
          <AiTag>AI draft, not signed</AiTag>
        )}
      </div>

      <div className="nr-context">
        {patient && (
          <span className="nr-ctx-name">
            <PatientLink id={patient.id} showAlert={false} />
            <span className="muted small"> {patient.age} {patient.sex === 'F' ? 'F' : 'M'}</span>
          </span>
        )}
        {patient && patient.alerts.length > 0 ? (
          patient.alerts.map(a => (
            <span key={`${a.kind}-${a.label}`} className="pill pill-red">
              <AlertTriangle size={12} aria-hidden="true" /> {a.label}
            </span>
          ))
        ) : (
          <span className="small muted">No medical alerts on file.</span>
        )}
      </div>

      {warnings.length > 0 && (
        <div className="stack-sm nr-warnings">
          {warnings.map(w => (
            <div key={w.id} className="callout callout-red" role="alert">
              <AlertTriangle size={16} aria-hidden="true" style={{ flex: 'none', marginTop: 2 }} />
              <div>
                <strong>Drug safety check.</strong> {w.text}
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="nr-cols">
        <div className="nr-left">
          <div className="row-between">
            <h3>{transcriptTitle}</h3>
            <WhyThisWorks id="scribeReview" />
          </div>
          {note.transcript ? <Transcript text={note.transcript} quote={quote} /> : <p className="muted small">No transcript stored for this note.</p>}
          <p className="small muted">{active ? `Showing where “${fieldLabel(active)}” came from.` : 'Point at or select a field to see where it came from.'}</p>
        </div>

        <div className="nr-right">
          <div className="row-between">
            <h3>Note fields</h3>
            <WhyThisWorks id="noteFields" />
          </div>
          {!signed && <p className="small muted">Fields marked Required must be checked before you can sign.</p>}
          <div className="stack">{FIELDS.map(renderField)}</div>

          {signed && (
            <div className="nr-addenda stack">
              <div className="row-between">
                <h3>Addenda</h3>
                <WhyThisWorks id="addenda" />
              </div>
              {note.addenda.length === 0 ? (
                <p className="small muted">No addenda. This note is locked. Corrections go in as dated addenda.</p>
              ) : (
                <ul className="list nr-add-list">
                  {note.addenda.map((a, i) => (
                    <li key={i}>
                      <p className="small muted">{a.author}, {fmtDateTime(a.at)}</p>
                      <p>{a.text}</p>
                    </li>
                  ))}
                </ul>
              )}
              <div className="field">
                <label htmlFor={`${uid}-add`}>Add addendum</label>
                <textarea id={`${uid}-add`} className="textarea" rows={2} value={addendum} onChange={e => setAddendum(e.target.value)} placeholder="Correction or later detail. It is saved with date and your name." />
              </div>
              <div>
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={!addendum.trim()}
                  onClick={() => {
                    dispatch({ type: 'ADD_ADDENDUM', noteId, text: addendum.trim() })
                    setAddendum('')
                    toast(`Addendum added at ${fmtDateTime(nowDT(state))}`)
                  }}
                >
                  Add addendum
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {!signed && (
        <div className={`nr-footer${state.guideStep !== null ? ' guide-on' : ''}`}>
          <div className="nr-progress">
            <strong>{checkedCount} of {required.length} required fields checked</strong>
            <div className="nr-bar" aria-hidden="true"><i style={{ width: `${(checkedCount / required.length) * 100}%` }} /></div>
            <p className="small muted" id={reasonId}>
              {ready ? 'All required fields are checked. You can sign.' : `Still to check: ${missing.map(fieldLabel).join(', ')}.`}
            </p>
          </div>
          <div className="row">
            <button type="button" className="btn" onClick={() => dispatch({ type: 'CONFIRM_ALL_NOTE_FIELDS', noteId })}>Check all</button>
            <button
              type="button"
              className="btn btn-primary"
              disabled={!ready}
              aria-describedby={reasonId}
              title={ready ? 'Sign and lock this note' : `Cannot sign yet. Still to check: ${missing.map(fieldLabel).join(', ')}.`}
              onClick={() => {
                dispatch({ type: 'SIGN_NOTE', noteId })
                toast('Note signed and locked')
              }}
            >
              <Lock size={14} aria-hidden="true" /> Sign note
            </button>
          </div>
        </div>
      )}
    </section>
  )
}

