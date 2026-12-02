import { FileImage, Mic, Plus, Square, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { NoteReview } from '../components/NoteReview'
import { PageHeader } from '../components/PageHeader'
import { AiTag, StatusPill, Thinking } from '../components/StatusPill'
import { procedureById } from '../domain/catalog'
import { nowDT } from '../domain/reducer'
import { draftNotes, patientById, unsignedVisitsToday } from '../domain/selectors'
import { AI_DELAY_MS } from '../domain/simulate'
import { fmtDateTime, fmtTime, relative } from '../domain/time'
import type { Note } from '../domain/types'
import { useStore } from '../store'
import './CaseFiles.css'

type Mode = 'audio' | 'scan'
interface CaptureRequest {
  key: number
  patientId?: string
  appointmentId?: string
  auto?: Mode
}

const SOURCE_LABEL = { audio: 'Dictation', scan: 'Scan', typed: 'Typed' } as const
const mmss = (s: number) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`

function CapturePanel({ initial, onCreated, onClose }: { initial: CaptureRequest; onCreated: (noteId: string) => void; onClose?: () => void }) {
  const { state, dispatch } = useStore()
  const [patientId, setPatientId] = useState(initial.patientId ?? '')
  const [apptChoice, setApptChoice] = useState<string | null>(initial.appointmentId ?? null)
  const [phase, setPhase] = useState<'idle' | 'recording' | 'scan-ready' | 'working'>(initial.auto === 'audio' ? 'recording' : initial.auto === 'scan' ? 'scan-ready' : 'idle')
  const [seconds, setSeconds] = useState(0)
  const [workLabel, setWorkLabel] = useState('')
  const seqRef = useRef(state.seq)
  const timer = useRef<number | undefined>(undefined)

  useEffect(() => {
    seqRef.current = state.seq
  }, [state.seq])
  useEffect(() => () => window.clearTimeout(timer.current), [])
  useEffect(() => {
    if (phase !== 'recording') return
    const id = window.setInterval(() => setSeconds(s => s + 1), 1000)
    return () => window.clearInterval(id)
  }, [phase])

  const appts = state.appointments
    .filter(a => a.patientId === patientId && a.date === state.today && a.status !== 'cancelled')
    .sort((a, b) => a.start - b.start)
  const apptId = apptChoice === 'none' ? '' : apptChoice && appts.some(a => a.id === apptChoice) ? apptChoice : (appts[0]?.id ?? '')
  const patients = [...state.patients].filter(p => p.status !== 'prereg').sort((a, b) => a.name.localeCompare(b.name))
  const working = phase === 'working'
  const locked = phase === 'recording' || working

  const finish = (source: Mode) => {
    setWorkLabel(source === 'audio' ? 'Transcribing and structuring' : 'Reading handwriting')
    setPhase('working')
    timer.current = window.setTimeout(() => {
      dispatch({ type: 'CREATE_DRAFT_NOTE', patientId, source, appointmentId: apptId || undefined })
      onCreated(`n${seqRef.current + 1}`)
    }, AI_DELAY_MS)
  }
  const reset = () => {
    setPhase('idle')
    setSeconds(0)
  }

  return (
    <section className="card" aria-labelledby="cf-capture-h">
      <div className="card-head">
        <h2 id="cf-capture-h">New case note</h2>
        {onClose && (
          <button type="button" className="icon-btn" aria-label="Close new note panel" onClick={onClose} disabled={locked}>
            <X size={16} aria-hidden="true" />
          </button>
        )}
      </div>
      <div className="card-body stack">
        <div className="grid-2">
          <div className="field">
            <label htmlFor="cf-patient">Patient</label>
            <select
              id="cf-patient"
              className="select"
              value={patientId}
              disabled={locked}
              onChange={e => {
                setPatientId(e.target.value)
                setApptChoice(null)
              }}
            >
              <option value="">Select patient</option>
              {patients.map(p => (
                <option key={p.id} value={p.id}>{p.name}, {p.age} {p.sex}</option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="cf-appt">Today's appointment</label>
            <select id="cf-appt" className="select" value={apptId || 'none'} disabled={locked || !patientId} onChange={e => setApptChoice(e.target.value)}>
              {appts.map(a => (
                <option key={a.id} value={a.id}>{fmtTime(a.start)}, {procedureById(a.procedureId).name}{a.tooth ? ` ${a.tooth}` : ''}</option>
              ))}
              <option value="none">{appts.length === 0 ? 'No appointment today' : 'Not linked to an appointment'}</option>
            </select>
          </div>
        </div>

        {phase === 'idle' && (
          <div className="cf-capture-grid">
            <button type="button" className="cf-big" disabled={!patientId} onClick={() => { setSeconds(0); setPhase('recording') }}>
              <strong><Mic size={18} aria-hidden="true" /> Record dictation</strong>
              <span>Speak the visit in your own words. The AI drafts the note.</span>
            </button>
            <button type="button" className="cf-big" disabled={!patientId} onClick={() => setPhase('scan-ready')}>
              <strong><FileImage size={18} aria-hidden="true" /> Scan handwritten page</strong>
              <span>Photograph the case paper. The AI reads it.</span>
            </button>
          </div>
        )}
        {phase === 'idle' && !patientId && <p className="small muted">Choose a patient to start.</p>}

        {phase === 'recording' && (
          <div className="cf-recorder" role="group" aria-label="Dictation recorder">
            <span className="cf-rec-label"><span className="cf-rec-dot" aria-hidden="true" /> Recording</span>
            <span className="cf-timer" role="timer">{mmss(seconds)}</span>
            <div className="cf-levels" aria-hidden="true">
              {Array.from({ length: 32 }, (_, i) => (
                <i key={i} style={{ animationDelay: `${(i * 137) % 900}ms`, animationDuration: `${650 + ((i * 53) % 500)}ms` }} />
              ))}
            </div>
            <div className="row">
              <button type="button" className="btn btn-danger" onClick={() => finish('audio')}>
                <Square size={13} aria-hidden="true" /> Stop
              </button>
              <button type="button" className="btn btn-ghost" onClick={reset}>Discard</button>
            </div>
          </div>
        )}

        {phase === 'scan-ready' && (
          <div className="cf-recorder" role="group" aria-label="Scan upload">
            <div className="cf-file">
              <span className="cf-file-thumb" aria-hidden="true" />
              <div>
                <div style={{ fontWeight: 600 }}>case-paper-26-10.jpg</div>
                <div className="small muted">Photo of handwritten case paper, 1.4 MB</div>
              </div>
            </div>
            <div className="row">
              <button type="button" className="btn btn-primary" onClick={() => finish('scan')}>Upload and read</button>
              <button type="button" className="btn btn-ghost" onClick={reset}>Cancel</button>
            </div>
          </div>
        )}

        {working && <Thinking label={workLabel} />}

        <p className="small muted">Audio stays with the record. Say tooth numbers in FDI, for example 36.</p>
      </div>
    </section>
  )
}

function QueueRow({ note, selected, onSelect }: { note: Note; selected: boolean; onSelect: () => void }) {
  const { state } = useStore()
  const p = patientById(state, note.patientId)
  return (
    <button type="button" className="cf-item" aria-current={selected} onClick={onSelect}>
      <div className="row-between">
        <span className="cf-item-name">{p?.name ?? note.patientId}</span>
        {note.status === 'draft' ? <AiTag>AI draft</AiTag> : <StatusPill tone="green">Signed</StatusPill>}
      </div>
      <div className="small muted">
        {SOURCE_LABEL[note.source]} · {note.status === 'signed' && note.signedAt ? `signed ${relative(note.signedAt, nowDT(state))}` : fmtDateTime(note.createdAt)}
      </div>
    </button>
  )
}

export default function CaseFiles() {
  const { state } = useStore()
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [capture, setCapture] = useState<CaptureRequest | null>(null)

  const drafts = draftNotes(state)
  const newestDraft = [...drafts].sort((a, b) => (a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : 0))[0]
  const noteless = unsignedVisitsToday(state).filter(a => !state.notes.some(n => n.appointmentId === a.id))
  const signed = state.notes
    .filter(n => n.status === 'signed' && n.signedAt)
    .sort((a, b) => ((a.signedAt ?? '') < (b.signedAt ?? '') ? 1 : -1))
    .slice(0, 5)

  const effectiveId = selectedId && state.notes.some(n => n.id === selectedId) ? selectedId : (newestDraft?.id ?? null)
  const open = (id: string) => {
    setCapture(null)
    setSelectedId(id)
  }
  const startCapture = (req: Omit<CaptureRequest, 'key'> = {}) => setCapture({ key: Date.now(), ...req })

  return (
    <>
      <PageHeader
        title="Case files"
        intro="Dictate or scan. The AI drafts a structured note. Nothing is saved to the record until you check it and sign."
        actions={
          <button type="button" className="btn btn-primary" onClick={() => startCapture()}>
            <Plus size={15} aria-hidden="true" /> New note
          </button>
        }
      />
      <div className="cf-layout">
        <div className="cf-queue">
          <section className="card" aria-labelledby="cf-q1">
            <div className="card-head">
              <h2 id="cf-q1">To review <span className="cf-count">({drafts.length})</span></h2>
            </div>
            {drafts.length === 0 ? (
              <div className="empty">No drafts waiting. Dictate or scan a new note.</div>
            ) : (
              <ul className="list">
                {drafts.map(n => (
                  <li key={n.id}>
                    <QueueRow note={n} selected={!capture && effectiveId === n.id} onSelect={() => open(n.id)} />
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="card" aria-labelledby="cf-q2">
            <div className="card-head">
              <h2 id="cf-q2">Seen today, no note yet <span className="cf-count">({noteless.length})</span></h2>
            </div>
            {noteless.length === 0 ? (
              <div className="empty">Every patient seen today has a note.</div>
            ) : (
              <ul className="list">
                {noteless.map(a => {
                  const p = patientById(state, a.patientId)
                  return (
                    <li key={a.id}>
                      <div className="cf-seen">
                        <div className="cf-item-name">{p?.name ?? a.patientId}</div>
                        <div className="small muted">{fmtTime(a.start)} · {procedureById(a.procedureId).name}{a.tooth ? ` ${a.tooth}` : ''}</div>
                        <div className="row">
                          <button type="button" className="btn btn-sm" aria-label={`Dictate note for ${p?.name ?? 'patient'}`} onClick={() => startCapture({ patientId: a.patientId, appointmentId: a.id, auto: 'audio' })}>
                            <Mic size={13} aria-hidden="true" /> Dictate
                          </button>
                          <button type="button" className="btn btn-sm" aria-label={`Scan page for ${p?.name ?? 'patient'}`} onClick={() => startCapture({ patientId: a.patientId, appointmentId: a.id, auto: 'scan' })}>
                            <FileImage size={13} aria-hidden="true" /> Scan page
                          </button>
                        </div>
                      </div>
                    </li>
                  )
                })}
              </ul>
            )}
          </section>

          <section className="card" aria-labelledby="cf-q3">
            <div className="card-head">
              <h2 id="cf-q3">Recently signed</h2>
            </div>
            {signed.length === 0 ? (
              <div className="empty">No signed notes yet.</div>
            ) : (
              <ul className="list">
                {signed.map(n => (
                  <li key={n.id}>
                    <QueueRow note={n} selected={!capture && effectiveId === n.id} onSelect={() => open(n.id)} />
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        <div className="stack">
          {capture ? (
            <CapturePanel key={capture.key} initial={capture} onCreated={open} onClose={() => setCapture(null)} />
          ) : effectiveId ? (
            <NoteReview key={effectiveId} noteId={effectiveId} />
          ) : (
            <CapturePanel key="default" initial={{ key: 0 }} onCreated={open} />
          )}
        </div>
      </div>
    </>
  )
}
