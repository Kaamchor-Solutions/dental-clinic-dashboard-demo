import { AlertTriangle, Armchair, Ban, CalendarPlus, Check, ChevronLeft, ChevronRight, CircleCheck, Clock, UserCheck, UserX } from 'lucide-react'
import { useId, useMemo, useState, type MouseEvent, type ReactNode } from 'react'
import { Modal } from '../components/Modal'
import { PageHeader } from '../components/PageHeader'
import { PatientLink } from '../components/PatientLink'
import { StatusPill, type Tone } from '../components/StatusPill'
import { WhatsAppPreview } from '../components/WhatsAppPreview'
import { WhyThisWorks } from '../components/WhyThisWorks'
import { CLINIC, PROCEDURES, dentistById, procedureById } from '../domain/catalog'
import { LANG_LABEL } from '../domain/i18n'
import { nowDT } from '../domain/reducer'
import { appointmentsOn, patientById } from '../domain/selectors'
import { DENTIST_OF_CHAIR, GRID, findFreeSlots, isFree, reservedAt, type Slot } from '../domain/slots'
import { addDays, fmtDate, fmtDateTime, fmtTime, inr, relative, weekDates, weekday } from '../domain/time'
import type { Appointment, ApptStatus, ProcedureId, Reminder, State, WaitlistEntry } from '../domain/types'
import { useStore } from '../store'
import './Diary.css'

/* ---------- Grid geometry ---------- */
const SLOT = 18 // px per 10 minutes. Keep in sync with --dy-slot in Diary.css
const BREAK_H = 26
const [S1, S2] = CLINIC.sessions
const H1 = ((S1.end - S1.start) / GRID) * SLOT
const H2 = ((S2.end - S2.start) / GRID) * SLOT
const TOTAL_H = H1 + BREAK_H + H2
const SESSION_MINUTES = CLINIC.sessions.reduce((n, s) => n + (s.end - s.start), 0) * CLINIC.chairs

const yOf = (min: number): number => {
  if (min <= S1.end) return (Math.max(min, S1.start) - S1.start) / GRID * SLOT
  if (min < S2.start) return H1 + BREAK_H / 2
  return H1 + BREAK_H + (Math.min(min, S2.end) - S2.start) / GRID * SLOT
}
const minuteAt = (y: number): number | null => {
  if (y < 0 || y >= TOTAL_H) return null
  if (y < H1) return S1.start + Math.floor(y / SLOT) * GRID
  if (y < H1 + BREAK_H) return null
  return S2.start + Math.floor((y - H1 - BREAK_H) / SLOT) * GRID
}
const GRID_STARTS: number[] = CLINIC.sessions.flatMap(s => Array.from({ length: (s.end - s.start) / GRID }, (_, i) => s.start + i * GRID))
const hourLabel = (h: number) => `${((h + 11) % 12) + 1} ${h < 12 ? 'am' : 'pm'}`
const breakLabel = `Break ${fmtTime(S1.end).replace(' pm', '')} to ${fmtTime(S2.start)}`

const STATUS_META: Record<ApptStatus, { label: string; icon: ReactNode; tone: Tone }> = {
  booked: { label: 'Booked', icon: <Clock size={12} />, tone: 'neutral' },
  confirmed: { label: 'Confirmed', icon: <CircleCheck size={12} />, tone: 'green' },
  arrived: { label: 'Arrived', icon: <UserCheck size={12} />, tone: 'blue' },
  'in-chair': { label: 'In chair', icon: <Armchair size={12} />, tone: 'brand' },
  done: { label: 'Done', icon: <Check size={12} />, tone: 'green' },
  'no-show': { label: 'No-show', icon: <UserX size={12} />, tone: 'red' },
  cancelled: { label: 'Cancelled', icon: <Ban size={12} />, tone: 'neutral' },
}
const REMINDER_LABEL: Record<Reminder['kind'], string> = { booking: 'Booking message', '48h': '48-hour reminder', '24h': '24-hour reminder' }
const REMINDER_STATUS: Record<Reminder['status'], { label: string; tone: Tone }> = {
  scheduled: { label: 'Scheduled', tone: 'neutral' },
  sent: { label: 'Sent', tone: 'blue' },
  confirmed: { label: 'Confirmed', tone: 'green' },
  'no-reply': { label: 'No reply', tone: 'amber' },
}
const RESERVED_LABEL = { 'new-patient': 'Reserved: new patient', emergency: 'Emergency slot' } as const
const isMuted = (s: ApptStatus) => s === 'done' || s === 'no-show'
const FDI = /^(?:[1-4][1-8]|[5-8][1-5])$/
const apptEnd = (a: Appointment) => a.start + a.minutes

/* ---------- Waitlist preference parsing (local, no AI) ---------- */
function offerCandidates(state: State, w: WaitlistEntry, fromDate: string): { slots: Slot[]; matched: boolean } {
  const minutes = procedureById(w.procedureId).minutes
  const week = weekDates(state.today)
  const from = fromDate < state.today ? state.today : fromDate
  const dates = week.filter(d => d >= from)
  const p = w.preferred.toLowerCase()
  const dentistId = p.includes('mehta') ? 'd-mehta' : p.includes('shaikh') ? 'd-shaikh' : undefined
  const earlier = /earlier than (mon|tue|wed|thu|fri|sat)/.exec(p)
  const limitDate = earlier ? week.find(d => weekday(d).toLowerCase() === earlier[1]) : undefined
  const after = /after (\d{1,2}) pm/.exec(p)
  const pref = (s: Slot) => {
    if (limitDate && s.date >= limitDate) return false
    if (p.includes('saturday') && weekday(s.date) !== 'Sat') return false
    if (p.includes('weekday') && weekday(s.date) === 'Sat') return false
    if (p.includes('morning') && s.start >= S1.end) return false
    if (p.includes('evening') && s.start < S2.start) return false
    if (after && s.start < (Number(after[1]) + 12) * 60) return false
    return true
  }
  const strict = dates.flatMap(d => findFreeSlots(state, { date: d, minutes, dentistId })).filter(pref).slice(0, 6)
  if (strict.length) return { slots: strict, matched: true }
  return { slots: dates.flatMap(d => findFreeSlots(state, { date: d, minutes, limit: 3 })).slice(0, 6), matched: false }
}

export default function Diary() {
  const { state, dispatch, toast } = useStore()
  const week = weekDates(state.today)
  const [mode, setMode] = useState<'day' | 'week'>('day')
  const [date, setDate] = useState(week.includes(state.today) ? state.today : week[0])
  const [detailId, setDetailId] = useState<string | null>(null)
  const [booking, setBooking] = useState<{ date: string; chair: 1 | 2; start: number } | null>(null)
  const [offer, setOffer] = useState<WaitlistEntry | null>(null)

  const idx = week.indexOf(date)
  const tomorrow = addDays(state.today, 1)
  const unconfirmed = appointmentsOn(state, tomorrow).filter(a => a.status === 'booked').sort((a, b) => a.start - b.start || a.chair - b.chair)

  const openBookingFirstFree = () => {
    const slot = findFreeSlots(state, { date, minutes: 20, limit: 1 })[0]
    setBooking(slot ? { date, chair: slot.chair, start: slot.start } : { date, chair: 1, start: S1.start })
  }

  return (
    <div>
      <PageHeader
        title="Diary"
        intro="Two chairs, 10-minute grid. Click an empty time to book. Click an appointment to see its status and reminders."
        actions={<WhyThisWorks id="slotGrid" />}
      />

      <div className="dy-toolbar">
        <div className="segmented" role="group" aria-label="Diary view">
          <button type="button" aria-pressed={mode === 'day'} onClick={() => setMode('day')}>Day</button>
          <button type="button" aria-pressed={mode === 'week'} onClick={() => setMode('week')}>Week</button>
        </div>
        {mode === 'day' ? (
          <div className="dy-stepper" role="group" aria-label="Change day">
            <button type="button" className="icon-btn" aria-label="Previous day" disabled={idx <= 0} onClick={() => setDate(week[idx - 1])}><ChevronLeft size={18} /></button>
            <span className="dy-date" aria-live="polite">{fmtDate(date)}</span>
            <button type="button" className="icon-btn" aria-label="Next day" disabled={idx >= week.length - 1} onClick={() => setDate(week[idx + 1])}><ChevronRight size={18} /></button>
          </div>
        ) : (
          <span className="dy-date" style={{ minWidth: 0 }}>{fmtDate(week[0], false)} to {fmtDate(week[week.length - 1], false)}</span>
        )}
        <button type="button" className="btn btn-sm" disabled={mode === 'day' && date === state.today} onClick={() => { setDate(state.today); setMode('day') }}>Today</button>
        <span className="spacer" />
        <button type="button" className="btn btn-primary" onClick={openBookingFirstFree}><CalendarPlus size={16} aria-hidden="true" />Book appointment</button>
      </div>

      <div className="dy-layout">
        <div>
          {mode === 'day' ? (
            <DayView date={date} onSlot={(chair, start) => setBooking({ date, chair, start })} onOpen={setDetailId} />
          ) : (
            <WeekView week={week} onDay={d => { setDate(d); setMode('day') }} onOpen={setDetailId} />
          )}
        </div>

        <aside className="dy-side" aria-label="Diary side panel">
          <section className="card">
            <div className="card-head"><h2>Waitlist</h2><span className="pill">{state.waitlist.length}</span></div>
            {state.waitlist.length === 0 ? (
              <p className="empty">No one is waiting for an earlier slot.</p>
            ) : (
              <ul className="list">
                {state.waitlist.map(w => {
                  const proc = procedureById(w.procedureId)
                  const lapsed = w.removeAfter < state.today
                  return (
                    <li key={w.id} className="dy-side-item">
                      <div className="row-between">
                        <PatientLink id={w.patientId} />
                        {lapsed && <StatusPill tone="amber">Past remove-after date</StatusPill>}
                      </div>
                      <div className="small"><b>{proc.name}</b>, {proc.minutes} min</div>
                      <div className="small text-2">Prefers: {w.preferred}</div>
                      <div className="small muted">Added {fmtDate(w.addedOn, false)}. Remove after {fmtDate(w.removeAfter, false)}.</div>
                      <div><button type="button" className="btn btn-sm" onClick={() => setOffer(w)}>Offer next slot</button></div>
                    </li>
                  )
                })}
              </ul>
            )}
          </section>

          <section className="card">
            <div className="card-head">
              <h2>Unconfirmed for tomorrow</h2>
              <span className={`pill${unconfirmed.length ? ' pill-amber' : ''}`}>{unconfirmed.length}</span>
            </div>
            {unconfirmed.length === 0 ? (
              <p className="empty">All appointments for {fmtDate(tomorrow)} are confirmed, or none are booked.</p>
            ) : (
              <ul className="list">
                {unconfirmed.map(a => (
                  <li key={a.id} className="dy-side-item">
                    <div className="row-between">
                      <PatientLink id={a.patientId} />
                      <span className="small mono">{fmtTime(a.start)}</span>
                    </div>
                    <div className="small text-2">{procedureById(a.procedureId).name}{a.tooth ? `, tooth ${a.tooth}` : ''}. Chair {a.chair}.</div>
                    <div className="row">
                      <button type="button" className="btn btn-sm" onClick={() => setDetailId(a.id)}>Open</button>
                      <button type="button" className="btn btn-sm" onClick={() => { dispatch({ type: 'CONFIRM_REMINDER', appointmentId: a.id }); toast(`${patientById(state, a.patientId)?.name ?? 'Patient'} marked confirmed for ${fmtTime(a.start)}`) }}>Mark confirmed</button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="card">
            <div className="card-head"><h2>Legend</h2></div>
            <ul className="list dy-legend" style={{ listStyle: 'none', margin: 0 }}>
              {PROCEDURES.map(p => (
                <li key={p.id} style={{ padding: 0, border: 0 }}>
                  <span className="dy-swatch" style={{ '--c': p.colour } as React.CSSProperties} aria-hidden="true" />
                  <span title={`${p.name}, ${p.minutes} min`}>{p.name.split(' (')[0]}</span>
                </li>
              ))}
              <li style={{ padding: 0, border: 0 }}><span className="dy-swatch hatch" aria-hidden="true" /><span>Reserved: new patient</span></li>
              <li style={{ padding: 0, border: 0 }}><span className="dy-swatch hatch red" aria-hidden="true" /><span>Emergency slot</span></li>
            </ul>
          </section>
        </aside>
      </div>

      {booking && (
        <BookingModal
          initial={booking}
          onClose={() => setBooking(null)}
          onBooked={d => { setDate(d); setMode('day') }}
        />
      )}
      {detailId && <DetailsModal id={detailId} onClose={() => setDetailId(null)} />}
      {offer && <OfferModal entry={offer} fromDate={date} onClose={() => setOffer(null)} onBooked={d => { setDate(d); setMode('day') }} />}
    </div>
  )
}

/* ====================== Day view ====================== */

function DayView({ date, onSlot, onOpen }: { date: string; onSlot: (chair: 1 | 2, start: number) => void; onOpen: (id: string) => void }) {
  const { state } = useStore()
  const [hover, setHover] = useState<{ chair: 1 | 2; start: number } | null>(null)
  const appts = appointmentsOn(state, date)
  const showNow = date === state.today && state.now >= S1.start && state.now <= S2.end
  const hours = CLINIC.sessions.flatMap(s => Array.from({ length: (s.end - s.start) / 60 }, (_, i) => s.start / 60 + i))

  const slotFromEvent = (e: MouseEvent<HTMLDivElement>) => minuteAt(e.clientY - e.currentTarget.getBoundingClientRect().top)

  return (
    <section className="card dy-day" aria-label={`Diary for ${fmtDate(date)}`}>
      <div className="card-head">
        <h2>{fmtDate(date)}</h2>
        <div className="row">
          {date === state.today && <StatusPill tone="brand">Today</StatusPill>}
          <span className="small muted">{appts.length} appointments</span>
        </div>
      </div>
      <div className="dy-day-inner">
        <div className="dy-cols-head">
          <div />
          {([1, 2] as const).map(c => (
            <div key={c} className="dy-chair-head">
              <h3>Chair {c}</h3>
              <span className="small text-2">{dentistById(DENTIST_OF_CHAIR[c]).name}</span>
            </div>
          ))}
        </div>
        <div className="dy-cols">
          <div className="dy-axis" style={{ height: TOTAL_H }} aria-hidden="true">
            {hours.map(h => <span key={h} className="dy-axis-label" style={{ top: yOf(h * 60) }}>{hourLabel(h)}</span>)}
            {showNow && <span className="dy-now-label" style={{ top: yOf(state.now) }}>{fmtTime(state.now).replace(' ', '')}</span>}
          </div>
          {([1, 2] as const).map(chair => (
            <div
              key={chair}
              className="dy-col"
              style={{ height: TOTAL_H }}
              title="Click an empty time to book"
              onMouseMove={e => { const m = slotFromEvent(e); setHover(m === null ? null : { chair, start: m }) }}
              onMouseLeave={() => setHover(null)}
              onClick={e => { const m = slotFromEvent(e); if (m !== null) onSlot(chair, m) }}
            >
              <div className="dy-session" style={{ top: 0, height: H1 }} />
              <div className="dy-break" style={{ top: H1, height: BREAK_H }}>{breakLabel}</div>
              <div className="dy-session" style={{ top: H1 + BREAK_H, height: H2 }} />
              {state.blocks.filter(b => b.date === date && b.chair === chair).map(b => (
                <div key={b.id} className={`dy-reserved${b.kind === 'emergency' ? ' emergency' : ''}`} style={{ top: yOf(b.start), height: (b.minutes / GRID) * SLOT }}>
                  {RESERVED_LABEL[b.kind]}
                </div>
              ))}
              {hover && hover.chair === chair && !appts.some(a => a.chair === chair && hover.start >= a.start && hover.start < apptEnd(a)) && (
                <div className="dy-ghost" style={{ top: yOf(hover.start), height: SLOT }}>+ {fmtTime(hover.start)}</div>
              )}
              {appts.filter(a => a.chair === chair).map(a => <ApptBlock key={a.id} a={a} onOpen={onOpen} />)}
              {showNow && <div className="dy-now" style={{ top: yOf(state.now) }} />}
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}

function ApptBlock({ a, onOpen }: { a: Appointment; onOpen: (id: string) => void }) {
  const { state } = useStore()
  const p = patientById(state, a.patientId)
  const proc = procedureById(a.procedureId)
  const st = STATUS_META[a.status]
  const alerts = p?.alerts ?? []
  const what = `${proc.name}${a.tooth ? `, tooth ${a.tooth}` : ''}`
  const short = a.minutes < 30
  return (
    <button
      type="button"
      className={`dy-appt${isMuted(a.status) ? ' is-muted' : ''} is-${a.status}`}
      style={{ top: yOf(a.start) + 1, height: (a.minutes / GRID) * SLOT - 2, '--c': proc.colour } as React.CSSProperties}
      onClick={e => { e.stopPropagation(); onOpen(a.id) }}
      onMouseMove={e => e.stopPropagation()}
    >
      <span className="dy-appt-1">
        <span className="dy-appt-name">{p?.name ?? 'Unknown patient'}</span>
        <span className="dy-appt-icons">
          {a.isNewPatient && short && <span className="dy-flag" title="First visit">New</span>}
          {alerts.length > 0 && <span role="img" aria-label="Medical alert" title={alerts.map(x => x.label).join(', ')} style={{ display: 'inline-flex' }}><AlertTriangle size={13} color="var(--red)" /></span>}
          <span role="img" aria-label={st.label} title={st.label} style={{ display: 'inline-flex' }}>{st.icon}</span>
        </span>
      </span>
      {short ? (
        <span className="dy-appt-2">{fmtTime(a.start)} · {what}</span>
      ) : (
        <>
          <span className="dy-appt-2">{fmtTime(a.start)} to {fmtTime(apptEnd(a))}</span>
          <span className="dy-appt-2">{what}</span>
          {a.isNewPatient && <span className="dy-appt-3"><span className="dy-flag">First visit</span></span>}
        </>
      )}
    </button>
  )
}

/* ====================== Week view ====================== */

function WeekView({ week, onDay, onOpen }: { week: string[]; onDay: (d: string) => void; onOpen: (id: string) => void }) {
  const { state } = useStore()
  return (
    <section aria-label="Week overview">
      <h2 className="sr-only" style={{ position: 'absolute', width: 1, height: 1, overflow: 'hidden', clip: 'rect(0 0 0 0)' }}>Week overview</h2>
      <div className="dy-week">
        {week.map(d => {
          const appts = appointmentsOn(state, d).sort((a, b) => a.start - b.start || a.chair - b.chair)
          const booked = appts.filter(a => a.status !== 'no-show').reduce((n, a) => n + a.minutes, 0)
          const pct = Math.min(100, Math.round((booked / SESSION_MINUTES) * 100))
          const done = appts.filter(a => a.status === 'done').length
          const noShow = appts.filter(a => a.status === 'no-show').length
          const fresh = appts.filter(a => a.isNewPatient).length
          return (
            <div key={d} className="card dy-wday">
              <div className="dy-wday-head">
                <button type="button" className="dy-wday-btn" onClick={() => onDay(d)} aria-label={`Open ${fmtDate(d)} in day view`}>
                  <span className="dy-wday-title">{fmtDate(d)}</span>
                  {d === state.today && <StatusPill tone="brand">Today</StatusPill>}
                </button>
                <div className={`dy-bar${pct >= 85 ? ' high' : ''}`} role="img" aria-label={`${pct}% of chair time booked`}><span style={{ width: `${pct}%` }} /></div>
                <div className="small text-2">{pct}% booked ({Math.round(booked / 6) / 10} of {SESSION_MINUTES / 60} chair hours)</div>
                <div className="small muted">{appts.length} appts{done ? `, ${done} done` : ''}{noShow ? `, ${noShow} no-show` : ''}{fresh ? `, ${fresh} first visit` : ''}</div>
              </div>
              {appts.length === 0 ? (
                <p className="empty">Nothing booked.</p>
              ) : (
                <ul className="dy-wlist">
                  {appts.map(a => {
                    const proc = procedureById(a.procedureId)
                    const p = patientById(state, a.patientId)
                    return (
                      <li key={a.id}>
                        <button type="button" className={`dy-wrow${isMuted(a.status) ? ' is-muted' : ''}`} style={{ '--c': proc.colour } as React.CSSProperties} onClick={() => onOpen(a.id)}
                          aria-label={`${fmtTime(a.start)}, ${p?.name}, ${proc.name}${a.tooth ? ` tooth ${a.tooth}` : ''}, chair ${a.chair}, ${STATUS_META[a.status].label}`}>
                          <span className="t">{fmtTime(a.start)} · Ch {a.chair}{a.status === 'no-show' ? ' · No-show' : a.status === 'done' ? ' · Done' : ''}</span>
                          <span className="n">{p?.name}</span>
                          <span className="p">{proc.name.split(' (')[0]}{a.tooth ? ` ${a.tooth}` : ''}</span>
                        </button>
                      </li>
                    )
                  })}
                </ul>
              )}
            </div>
          )
        })}
      </div>
    </section>
  )
}

/* ====================== Booking modal ====================== */

function BookingModal({ initial, onClose, onBooked }: { initial: { date: string; chair: 1 | 2; start: number }; onClose: () => void; onBooked: (date: string) => void }) {
  const { state, dispatch, toast } = useStore()
  const uid = useId()
  const [date, setDate] = useState(initial.date)
  const [chair, setChair] = useState<1 | 2>(initial.chair)
  const [start, setStart] = useState(initial.start)
  const [query, setQuery] = useState('')
  const [patientId, setPatientId] = useState('')
  const [procedureId, setProcedureId] = useState<ProcedureId>('consult')
  const [tooth, setTooth] = useState('')
  const [note, setNote] = useState('')

  const proc = procedureById(procedureId)
  const end = start + proc.minutes
  const patient = patientById(state, patientId)
  const q = query.trim().toLowerCase()
  const patients = state.patients
    .filter(p => p.status === 'active' && (p.id === patientId || !q || p.name.toLowerCase().includes(q) || p.phone.replace(/\s/g, '').includes(q.replace(/\s/g, ''))))
    .sort((a, b) => a.name.localeCompare(b.name))

  const inSession = CLINIC.sessions.some(s => start >= s.start && end <= s.end)
  const free = isFree(state, date, chair, start, proc.minutes)
  const clash = state.appointments.find(a => a.date === date && a.chair === chair && a.status !== 'cancelled' && start < apptEnd(a) && a.start < end)
  const block = reservedAt(state, date, chair, start, proc.minutes)
  const patientClash = patientId
    ? state.appointments.find(a => a.patientId === patientId && a.date === date && a.status !== 'cancelled' && start < apptEnd(a) && a.start < end)
    : undefined
  const toothOk = tooth.trim() === '' || FDI.test(tooth.trim())
  const passed = date === state.today && start < state.now

  const problems: string[] = []
  if (!patientId) problems.push('Select a patient.')
  if (!inSession) problems.push(`${proc.name} would run outside session hours. Choose an earlier start.`)
  else if (!free) problems.push(clash ? `Chair ${chair} is taken from ${fmtTime(clash.start)} to ${fmtTime(apptEnd(clash))} (${patientById(state, clash.patientId)?.name}).` : 'This time is not free.')
  if (!toothOk) problems.push('Tooth must be an FDI number such as 36 or 18.')

  const book = () => {
    if (problems.length) return
    dispatch({ type: 'BOOK_APPOINTMENT', patientId, date, start, chair, dentistId: DENTIST_OF_CHAIR[chair], procedureId, tooth: tooth.trim() || undefined, note: note.trim() || undefined })
    toast(`Booked ${proc.name} for ${patient?.name}, ${fmtDate(date)}, ${fmtTime(start)}`)
    onBooked(date)
    onClose()
  }

  return (
    <Modal
      title="Book appointment"
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
          <button type="button" className="btn btn-primary" disabled={problems.length > 0} onClick={book}>Book</button>
        </>
      }
    >
      <div className="stack">
        <div className="dy-form-grid">
          <div className="field">
            <label htmlFor={`${uid}-date`}>Date</label>
            <select id={`${uid}-date`} className="select" value={date} onChange={e => setDate(e.target.value)}>
              {weekDates(state.today).map(d => <option key={d} value={d}>{fmtDate(d)}</option>)}
            </select>
          </div>
          <div className="field">
            <label htmlFor={`${uid}-chair`}>Chair</label>
            <select id={`${uid}-chair`} className="select" value={chair} onChange={e => setChair(Number(e.target.value) as 1 | 2)}>
              <option value={1}>Chair 1, {dentistById(DENTIST_OF_CHAIR[1]).short}</option>
              <option value={2}>Chair 2, {dentistById(DENTIST_OF_CHAIR[2]).short}</option>
            </select>
          </div>
          <div className="field">
            <label htmlFor={`${uid}-start`}>Start</label>
            <select id={`${uid}-start`} className="select" value={start} onChange={e => setStart(Number(e.target.value))}>
              {GRID_STARTS.map(m => <option key={m} value={m}>{fmtTime(m)}</option>)}
            </select>
          </div>
          <div className="field">
            <label htmlFor={`${uid}-proc`}>Procedure</label>
            <select id={`${uid}-proc`} className="select" value={procedureId} onChange={e => setProcedureId(e.target.value as ProcedureId)}>
              {PROCEDURES.map(p => <option key={p.id} value={p.id}>{p.name} ({p.minutes} min)</option>)}
            </select>
          </div>
          <p className="full small text-2" style={{ gridColumn: '1 / -1' }}>
            {fmtTime(start)} to {fmtTime(end)}, {proc.minutes} min. Fee {inr(proc.fee)}{proc.gstRate ? ` plus ${proc.gstRate}% GST` : ''}.
          </p>
        </div>

        <div className="field">
          <label htmlFor={`${uid}-q`}>Find patient</label>
          <input id={`${uid}-q`} className="input" type="search" placeholder="Name or mobile number" value={query} onChange={e => setQuery(e.target.value)} autoComplete="off" />
        </div>
        <div className="field">
          <label htmlFor={`${uid}-pt`}>Patient ({patients.length} active)</label>
          <select id={`${uid}-pt`} className="select" size={5} value={patientId} onChange={e => setPatientId(e.target.value)}>
            {patients.map(p => <option key={p.id} value={p.id}>{p.name}, {p.age}{p.sex}, {p.phone}{p.alerts.length ? ' (alert)' : ''}</option>)}
          </select>
          {patients.length === 0 && <span className="small muted">No active patient matches. New patients are added from the Patients screen.</span>}
        </div>

        {patient && patient.alerts.length > 0 && (
          <div className="callout callout-red" role="note">
            <AlertTriangle size={16} aria-hidden="true" />
            <span><b>Medical alert:</b> {patient.alerts.map(x => x.label).join('; ')}</span>
          </div>
        )}

        <div className="dy-form-grid">
          <div className="field">
            <label htmlFor={`${uid}-tooth`}>Tooth (FDI, optional)</label>
            <input id={`${uid}-tooth`} className="input" value={tooth} maxLength={2} inputMode="numeric" placeholder="36" onChange={e => setTooth(e.target.value)} aria-invalid={!toothOk} />
          </div>
          <div className="field">
            <label htmlFor={`${uid}-note`}>Note (optional)</label>
            <input id={`${uid}-note`} className="input" value={note} placeholder="Pain lower left, IOPA taken" onChange={e => setNote(e.target.value)} />
          </div>
        </div>

        {block && (
          <div className="callout callout-amber" role="status">
            <span><b>{RESERVED_LABEL[block.kind]}.</b> This time is held for {block.kind === 'new-patient' ? 'first-visit patients' : 'pain and emergency visits'}. Book here only if the patient fits.</span>
          </div>
        )}
        {passed && <div className="callout callout-amber" role="status"><span>This time has already passed today. Use it only for a walk-in.</span></div>}
        {patientClash && <div className="callout callout-amber" role="status"><span>{patient?.name} already has an appointment from {fmtTime(patientClash.start)} to {fmtTime(apptEnd(patientClash))} on this day.</span></div>}
        {problems.length > 0 && patientId && (
          <div className="callout callout-red" role="alert">
            <ul style={{ margin: 0, paddingLeft: 18 }}>{problems.map(p => <li key={p}>{p}</li>)}</ul>
          </div>
        )}
        {problems.length > 0 && !patientId && <p className="small muted">{problems.join(' ')}</p>}
      </div>
    </Modal>
  )
}

/* ====================== Details modal ====================== */

const STATUS_BUTTONS: { status: ApptStatus; label: string }[] = [
  { status: 'arrived', label: 'Arrived' },
  { status: 'in-chair', label: 'In chair' },
  { status: 'done', label: 'Done' },
  { status: 'no-show', label: 'No-show' },
]

function DetailsModal({ id, onClose }: { id: string; onClose: () => void }) {
  const { state, dispatch, toast } = useStore()
  const [confirmCancel, setConfirmCancel] = useState(false)
  const a = state.appointments.find(x => x.id === id)
  if (!a) return null
  const p = patientById(state, a.patientId)
  const proc = procedureById(a.procedureId)
  const dentist = dentistById(a.dentistId)
  const st = STATUS_META[a.status]
  const closed = a.status === 'done' || a.status === 'no-show' || a.status === 'cancelled'
  const unconfirmed = a.reminders.some(r => r.status !== 'confirmed')
  const now = nowDT(state)

  const setStatus = (status: ApptStatus, label: string) => {
    dispatch({ type: 'SET_APPT_STATUS', id: a.id, status })
    toast(`${p?.name ?? 'Patient'} marked ${label.toLowerCase()}`)
  }

  return (
    <Modal title={`${p?.name ?? 'Appointment'}, ${fmtTime(a.start)}`} wide onClose={onClose} footer={<button type="button" className="btn" onClick={onClose}>Close</button>}>
      <div className="dy-detail-grid">
        <div className="stack">
          <dl className="dy-kv">
            <dt>Patient</dt>
            <dd>
              <PatientLink id={a.patientId} />
              {p && <span className="small muted"> {p.age}{p.sex}, {p.phone}, {LANG_LABEL[p.lang]}</span>}
            </dd>
            {p && p.alerts.length > 0 && (
              <>
                <dt>Alerts</dt>
                <dd className="row">{p.alerts.map(x => <StatusPill key={x.label} tone="red"><AlertTriangle size={11} aria-hidden="true" />{x.label}</StatusPill>)}</dd>
              </>
            )}
            <dt>Procedure</dt>
            <dd><span className="dy-swatch" style={{ '--c': proc.colour, display: 'inline-block', verticalAlign: 'middle', marginRight: 6 } as React.CSSProperties} aria-hidden="true" />{proc.name}{a.tooth ? `, tooth ${a.tooth}` : ''}</dd>
            <dt>When</dt>
            <dd>{fmtDate(a.date)}, {fmtTime(a.start)} to {fmtTime(apptEnd(a))} ({a.minutes} min)</dd>
            <dt>Chair</dt>
            <dd>Chair {a.chair}, {dentist.name}</dd>
            <dt>Status</dt>
            <dd className="row"><StatusPill tone={st.tone}>{st.icon}{st.label}</StatusPill>{a.isNewPatient && <StatusPill tone="blue">First visit</StatusPill>}</dd>
            {a.note && (<><dt>Note</dt><dd>{a.note}</dd></>)}
          </dl>

          <div className="stack-sm">
            <h3>Update status</h3>
            <div className="row">
              {STATUS_BUTTONS.map(b => (
                <button key={b.status} type="button" className="btn btn-sm" aria-pressed={a.status === b.status} disabled={a.status === b.status || a.status === 'cancelled'} onClick={() => setStatus(b.status, b.label)}>
                  {STATUS_META[b.status].icon}{b.label}
                </button>
              ))}
              {!confirmCancel && a.status !== 'cancelled' && (
                <button type="button" className="btn btn-sm" onClick={() => setConfirmCancel(true)}><Ban size={12} aria-hidden="true" />Cancel appointment</button>
              )}
            </div>
            {confirmCancel && (
              <div className="callout callout-red" role="alertdialog" aria-label="Confirm cancellation">
                <div className="stack-sm">
                  <span>Cancel this appointment? The slot becomes free.</span>
                  <div className="row">
                    <button type="button" className="btn btn-sm btn-danger" onClick={() => { dispatch({ type: 'SET_APPT_STATUS', id: a.id, status: 'cancelled' }); toast(`Cancelled ${fmtTime(a.start)} for ${p?.name ?? 'patient'}`); onClose() }}>Yes, cancel it</button>
                    <button type="button" className="btn btn-sm" onClick={() => setConfirmCancel(false)}>Keep it</button>
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className="stack-sm">
            <div className="row-between">
              <div className="row"><h3>Reminders</h3><WhyThisWorks id="reminders" /></div>
              <button type="button" className="btn btn-sm" disabled={closed || !unconfirmed} onClick={() => { dispatch({ type: 'CONFIRM_REMINDER', appointmentId: a.id }); toast(`${p?.name ?? 'Patient'} marked confirmed`) }}>
                <CircleCheck size={12} aria-hidden="true" />Mark confirmed
              </button>
            </div>
            {a.reminders.length === 0 ? (
              <p className="empty">No reminders scheduled.</p>
            ) : (
              <ol className="dy-timeline">
                {a.reminders.map(r => {
                  const rs = REMINDER_STATUS[r.status]
                  return (
                    <li key={r.kind}>
                      <span className={`dy-dot ${r.status}`} aria-hidden="true" />
                      <div>
                        <b>{REMINDER_LABEL[r.kind]}</b>
                        <div className="small text-2">{r.channel === 'whatsapp' ? 'WhatsApp' : 'SMS'}, {fmtDateTime(r.at)} ({relative(r.at, now)})</div>
                      </div>
                      <StatusPill tone={rs.tone}>{rs.label}</StatusPill>
                    </li>
                  )
                })}
              </ol>
            )}
          </div>
        </div>

        <div className="stack-sm">
          <h3>24-hour reminder as sent</h3>
          {p ? (
            <>
              <p className="small muted">Language: {LANG_LABEL[p.lang]} (patient preference).</p>
              <WhatsAppPreview kind="reminder24" lang={p.lang} showToggle={false} vars={{ name: p.name, time: fmtTime(a.start), date: fmtDate(a.date), doctor: dentist.name }} buttonLabel="Reply 1 to confirm" />
            </>
          ) : (
            <p className="empty">Patient record not found.</p>
          )}
        </div>
      </div>
    </Modal>
  )
}

/* ====================== Waitlist offer modal ====================== */

function OfferModal({ entry, fromDate, onClose, onBooked }: { entry: WaitlistEntry; fromDate: string; onClose: () => void; onBooked: (date: string) => void }) {
  const { state, dispatch, toast } = useStore()
  const uid = useId()
  const proc = procedureById(entry.procedureId)
  const p = patientById(state, entry.patientId)
  const { slots, matched } = useMemo(() => offerCandidates(state, entry, fromDate), [state, entry, fromDate])
  const [pick, setPick] = useState(0)
  const slot = slots[pick]

  const confirm = () => {
    if (!slot) return
    dispatch({ type: 'FILL_FROM_WAITLIST', waitlistId: entry.id, date: slot.date, start: slot.start, chair: slot.chair, dentistId: slot.dentistId })
    toast(`Booked ${p?.name ?? 'patient'} for ${proc.name}, ${fmtDate(slot.date)}, ${fmtTime(slot.start)}`)
    onBooked(slot.date)
    onClose()
  }

  return (
    <Modal
      title="Offer next slot"
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn" onClick={onClose}>Not now</button>
          <button type="button" className="btn btn-primary" disabled={!slot} onClick={confirm}>Book this slot</button>
        </>
      }
    >
      <div className="stack">
        <p>
          <b>{p?.name}</b> is waiting for <b>{proc.name}</b> ({proc.minutes} min). Prefers: {entry.preferred}.
        </p>
        {slots.length === 0 ? (
          <p className="empty">No free slot of {proc.minutes} minutes in the rest of this week. Keep the patient on the waitlist.</p>
        ) : (
          <>
            {!matched && <div className="callout callout-amber" role="status"><span>No slot matches the stated preference. These are the first free slots instead.</span></div>}
            <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
              <legend className="label" style={{ marginBottom: 6 }}>{matched ? 'Slots that match the preference' : 'Free slots'}</legend>
              <div className="stack-sm">
                {slots.map((s, i) => (
                  <label key={`${s.date}-${s.start}-${s.chair}`} className="dy-slot-opt" htmlFor={`${uid}-${i}`}>
                    <input id={`${uid}-${i}`} type="radio" name={`${uid}-slot`} checked={pick === i} onChange={() => setPick(i)} />
                    <span><b>{fmtDate(s.date)}, {fmtTime(s.start)} to {fmtTime(s.start + proc.minutes)}</b><br /><span className="small text-2">Chair {s.chair}, {dentistById(s.dentistId).name}{i === 0 ? '. Earliest.' : ''}</span></span>
                  </label>
                ))}
              </div>
            </fieldset>
            <p className="small muted">Phone or message the patient before booking. Booking adds the appointment and removes the waitlist entry.</p>
          </>
        )}
      </div>
    </Modal>
  )
}
