// Read-only derived views over State. Keep these pure.
import { procedureById } from './catalog'
import { nowDT } from './reducer'
import type { Appointment, Call, FlagLevel, FollowUp, Patient, PaymentLink, State } from './types'
import { daysBetween, hoursBetween } from './time'

export const patientById = (s: State, id: string | null | undefined): Patient | undefined => (id ? s.patients.find(p => p.id === id) : undefined)

export const todaysAppointments = (s: State): Appointment[] =>
  s.appointments.filter(a => a.date === s.today && a.status !== 'cancelled').sort((a, b) => a.start - b.start || a.chair - b.chair)

export const appointmentsOn = (s: State, date: string) => s.appointments.filter(a => a.date === date && a.status !== 'cancelled')

export const patientAppointments = (s: State, patientId: string) =>
  s.appointments.filter(a => a.patientId === patientId).sort((a, b) => (a.date + a.start < b.date + b.start ? -1 : 1))

export const nextAppointment = (s: State, patientId: string) =>
  patientAppointments(s, patientId).find(a => (a.date > s.today || (a.date === s.today && a.start >= s.now)) && !['done', 'cancelled', 'no-show'].includes(a.status))

export const lastVisit = (s: State, patientId: string) =>
  [...patientAppointments(s, patientId)].reverse().find(a => a.status === 'done')

/** Treatment value minus payments received. Positive = patient owes the clinic. */
export const balanceFor = (s: State, patientId: string) => {
  const billed = s.plans
    .filter(p => p.patientId === patientId && p.status !== 'proposed')
    .flatMap(p => p.items.filter(i => i.done))
    .reduce((sum, i) => sum + i.fee, 0)
  const paid = s.invoices.filter(i => i.patientId === patientId).reduce((sum, i) => sum + i.paid, 0)
  const doneUnplanned = s.appointments
    .filter(a => a.patientId === patientId && a.status === 'done' && !s.plans.some(p => p.patientId === patientId && p.items.some(i => i.procedureId === a.procedureId)))
    .reduce((sum, a) => sum + procedureById(a.procedureId).fee, 0)
  return Math.max(0, billed + doneUnplanned - paid)
}

export const outstanding = (s: State) =>
  s.patients
    .map(p => ({ patient: p, balance: balanceFor(s, p.id), link: openLinkFor(s, p.id) }))
    .filter(x => x.balance > 0)
    .sort((a, b) => b.balance - a.balance)

export const openLinkFor = (s: State, patientId: string): PaymentLink | undefined =>
  s.payments.find(l => l.patientId === patientId && (l.status === 'sent' || l.status === 'viewed'))

const FLAG_RANK: Record<FlagLevel, number> = { emergency: 0, 'same-day': 1, 'next-day': 2, none: 3 }

export const escalations = (s: State): Call[] =>
  s.calls.filter(c => c.flag !== 'none' && !c.resolved).sort((a, b) => FLAG_RANK[a.flag] - FLAG_RANK[b.flag] || (a.scheduledAt < b.scheduledAt ? -1 : 1))

/** SLA for an escalation: same-day = 1 hour, next-day = 24 hours. Returns minutes left (negative = overdue). */
export const slaMinutesLeft = (s: State, c: Call) => {
  const limitH = c.flag === 'emergency' ? 0.25 : c.flag === 'same-day' ? 1 : 24
  return Math.round((limitH - hoursBetween(c.scheduledAt, nowDT(s))) * 60)
}

export const dueFollowUps = (s: State): FollowUp[] => {
  const now = nowDT(s)
  return s.followUps
    .filter(f => f.status !== 'closed' && f.status !== 'answered' && (f.dueAt <= now.slice(0, 10) + 'T23:59' || f.status === 'flagged'))
    .sort((a, b) => (a.dueAt < b.dueAt ? -1 : 1))
}

export const pendingCalls = (s: State) => s.calls.filter(c => c.disposition === 'pending' || c.disposition === 'no-answer').sort((a, b) => (a.scheduledAt < b.scheduledAt ? -1 : 1))

export const draftNotes = (s: State) => s.notes.filter(n => n.status === 'draft')

/** Patients seen today (done) without a signed note: blocks day close. */
export const unsignedVisitsToday = (s: State) =>
  todaysAppointments(s).filter(a => a.status === 'done' && !s.notes.some(n => n.appointmentId === a.id && n.status === 'signed'))

export const historyStale = (s: State, p: Patient) => !p.historyConfirmedOn || daysBetween(p.historyConfirmedOn, s.today) > 0

export const awaitingReview = (s: State) => s.patients.filter(p => p.status === 'submitted')
export const awaitingForm = (s: State) => s.patients.filter(p => p.status === 'prereg')

export const recallDue = (s: State) =>
  s.patients
    .filter(p => p.status === 'active')
    .map(p => {
      const lv = lastVisit(s, p.id)
      const dueIn = lv ? p.recallMonths * 30 - daysBetween(lv.date, s.today) : 0
      return { patient: p, lastVisit: lv, dueInDays: dueIn }
    })
    .filter(x => x.dueInDays <= 30)
    .sort((a, b) => a.dueInDays - b.dueInDays)

export const collectedToday = (s: State) =>
  s.payments.filter(l => l.status === 'paid' && l.paidAt?.startsWith(s.today)).reduce((sum, l) => sum + l.amount, 0)

export const trainingFor = (s: State, staffId: string) => s.training.filter(t => t.staffId === staffId)
