// Pure, deterministic state machine for the whole prototype.
// UI components dispatch these actions; they never mutate state directly.
import { PROCEDURES, procedureById } from './catalog'
import { initialState } from './fixtures'
import { simulateAudioDraft, simulateCall, simulatePreRegSubmission, simulateScanDraft, type CallScenario, defaultScenario } from './simulate'
import type {
  Appointment,
  ApptStatus,
  Call,
  Campaign,
  CampaignSettings,
  FollowUp,
  GuideStep,
  Invoice,
  Lang,
  Note,
  NoteFieldKey,
  NoteFields,
  Patient,
  PaymentLink,
  ProcedureId,
  Protocol,
  Role,
  State,
  TrainingStatus,
  View,
  WaitlistEntry,
} from './types'
import { addDays, addHours, addMonths, toDateTime } from './time'

export type Action =
  | { type: 'SET_ROLE'; role: Role }
  | { type: 'NAVIGATE'; view: View; patientId?: string }
  | { type: 'SET_PREVIEW_LANG'; lang: Lang }
  // Intake
  | { type: 'START_REGISTRATION'; name: string; phone: string; lang: Lang; sex?: 'F' | 'M'; age?: number; area?: string }
  | { type: 'SIMULATE_PREREG_SUBMIT'; patientId: string }
  | { type: 'MERGE_PREREG'; patientId: string }
  | { type: 'CONFIRM_HISTORY'; patientId: string }
  | { type: 'UPDATE_PATIENT'; patientId: string; patch: Partial<Patient> }
  | { type: 'ADD_SIDE_NOTE'; patientId: string; text: string; scope: 'patient' | 'family'; expiresOn?: string }
  | { type: 'REMOVE_SIDE_NOTE'; id: string }
  // Diary
  | { type: 'BOOK_APPOINTMENT'; patientId: string; date: string; start: number; chair: 1 | 2; dentistId: string; procedureId: ProcedureId; tooth?: string; note?: string }
  | { type: 'MOVE_APPOINTMENT'; id: string; date: string; start: number; chair: 1 | 2 }
  | { type: 'SET_APPT_STATUS'; id: string; status: ApptStatus }
  | { type: 'CONFIRM_REMINDER'; appointmentId: string }
  | { type: 'ADD_WAITLIST'; patientId: string; procedureId: ProcedureId; preferred: string }
  | { type: 'FILL_FROM_WAITLIST'; waitlistId: string; date: string; start: number; chair: 1 | 2; dentistId: string }
  // Case files
  | { type: 'CREATE_DRAFT_NOTE'; patientId: string; source: 'audio' | 'scan'; appointmentId?: string }
  | { type: 'UPDATE_NOTE_FIELD'; noteId: string; field: NoteFieldKey; value: NoteFields[NoteFieldKey] }
  | { type: 'TOGGLE_NOTE_FIELD_CONFIRMED'; noteId: string; field: NoteFieldKey }
  | { type: 'CONFIRM_ALL_NOTE_FIELDS'; noteId: string }
  | { type: 'SIGN_NOTE'; noteId: string }
  | { type: 'ADD_ADDENDUM'; noteId: string; text: string }
  // Follow-ups & calls
  | { type: 'UPDATE_PROTOCOL'; protocol: Protocol }
  | { type: 'RESET_PROTOCOL'; protocolId: string }
  | { type: 'SEND_FOLLOWUP'; followUpId: string }
  | { type: 'RECORD_FOLLOWUP_REPLY'; followUpId: string; reply: string; flagged: boolean }
  | { type: 'CLOSE_FOLLOWUP'; followUpId: string }
  | { type: 'RUN_CALL'; callId: string; scenario?: CallScenario }
  | { type: 'RESOLVE_ESCALATION'; callId: string; resolution: string }
  | { type: 'SCHEDULE_CALL'; patientId: string; campaign: Campaign; at?: string }
  | { type: 'UPDATE_CAMPAIGN'; campaign: Campaign; patch: Partial<CampaignSettings> }
  | { type: 'SET_RECALL'; patientId: string; months: Patient['recallMonths']; riskTier: Patient['riskTier'] }
  // Payments
  | { type: 'ACCEPT_PLAN'; planId: string }
  | { type: 'CREATE_PAYMENT_LINK'; patientId: string; amount: number; purpose: string; provider?: PaymentLink['provider']; channel?: PaymentLink['channel'] }
  | { type: 'ADVANCE_PAYMENT'; id: string } // sent -> viewed -> paid (simulates the patient)
  | { type: 'SEND_PAYMENT_REMINDER'; id: string }
  | { type: 'RECORD_CASH_PAYMENT'; patientId: string; amount: number; purpose: string }
  // Training & day ops
  | { type: 'TOGGLE_CHECKLIST'; itemId: string }
  | { type: 'SET_TRAINING_STATUS'; staffId: string; moduleId: string; status: TrainingStatus }
  // Demo
  | { type: 'GUIDE_START' }
  | { type: 'GUIDE_NEXT' }
  | { type: 'GUIDE_PREV' }
  | { type: 'GUIDE_GOTO'; step: number }
  | { type: 'GUIDE_EXIT' }
  | { type: 'RESET' }

export const ACTOR: Record<Role, string> = { frontdesk: 'Priya (front desk)', doctor: 'Dr Mehta', owner: 'Dr Mehta (owner)' }
export const NOTE_FIELD_KEYS: NoteFieldKey[] = [
  'chiefComplaint', 'historyUpdate', 'extraOral', 'intraOral', 'findings', 'diagnosis',
  'procedures', 'prescriptions', 'consent', 'postOp', 'nextVisit',
]
/** Fields the IDA guideline treats as mandatory for every visit. */
export const MANDATORY_NOTE_FIELDS: NoteFieldKey[] = ['chiefComplaint', 'historyUpdate', 'intraOral', 'diagnosis', 'procedures', 'consent', 'postOp', 'nextVisit']

export const nowDT = (s: State) => toDateTime(s.today, s.now)
const nextId = (s: State, prefix: string): [string, State] => [`${prefix}${s.seq + 1}`, { ...s, seq: s.seq + 1 }]
const log = (s: State, text: string, patientId?: string): State => ({
  ...s,
  activity: [{ at: nowDT(s), actor: ACTOR[s.role], text, patientId }, ...s.activity].slice(0, 200),
})
const patientName = (s: State, id: string) => s.patients.find(p => p.id === id)?.name ?? id
const mapById = <T extends { id: string }>(xs: T[], id: string, f: (x: T) => T) => xs.map(x => (x.id === id ? f(x) : x))

const makeReminders = (date: string, start: number, bookedAt: string) => {
  const at = toDateTime(date, start)
  return [
    { kind: 'booking' as const, channel: 'whatsapp' as const, at: bookedAt, status: 'sent' as const },
    { kind: '48h' as const, channel: 'whatsapp' as const, at: addHours(at, -48), status: 'scheduled' as const },
    { kind: '24h' as const, channel: 'whatsapp' as const, at: addHours(at, -24), status: 'scheduled' as const },
  ]
}

/** When a procedure is completed, create follow-ups (and AI calls) from its protocol, plus a recall. */
const scheduleFollowUps = (s0: State, appt: Appointment): State => {
  let s = s0
  const proc = procedureById(appt.procedureId)
  const protocol = s.protocols.find(p => p.id === proc.protocolId)
  if (!protocol) return s
  if (s.followUps.some(f => f.appointmentId === appt.id)) return s
  const doneAt = toDateTime(appt.date, appt.start + appt.minutes)
  const patient = s.patients.find(p => p.id === appt.patientId)!
  const settings = s.campaigns.find(c => c.campaign === 'post-op')!
  for (const step of protocol.steps) {
    let fid: string
    ;[fid, s] = nextId(s, 'f')
    const fu: FollowUp = { id: fid, patientId: appt.patientId, appointmentId: appt.id, protocolId: protocol.id, stepId: step.id, dueAt: addHours(doneAt, step.offsetHours), status: 'scheduled' }
    if (step.channel === 'ai-call') {
      let cid: string
      ;[cid, s] = nextId(s, 'c')
      const call: Call = {
        id: cid, patientId: appt.patientId, campaign: 'post-op', followUpId: fid, scheduledAt: fu.dueAt, provider: settings.provider,
        lang: patient.lang, attempt: 0, disposition: 'pending', consentRecorded: false, symptoms: [], flag: 'none', transcript: [], resolved: false,
      }
      fu.callId = cid
      s = { ...s, calls: [...s.calls, call] }
    }
    s = { ...s, followUps: [...s.followUps, fu] }
  }
  return log(s, `Scheduled ${protocol.steps.length} follow-ups from the "${protocol.name}" protocol`, appt.patientId)
}

const createInvoice = (s0: State, patientId: string, description: string, amount: number, gstRate: 0 | 18): [string, State] => {
  const [id, s] = nextId(s0, 'inv')
  const prefix = gstRate ? 'INV' : 'BOS'
  const last = Math.max(0, ...s.invoices.filter(i => i.number.startsWith(prefix)).map(i => Number(i.number.split('/').pop())))
  const number = `${prefix}/26-27/${String(last + 1).padStart(4, '0')}`
  const net = gstRate ? Math.round(amount / 1.18) : amount
  const inv: Invoice = { id, number, patientId, date: s.today, lines: [{ description, amount: net, gstRate }], paid: amount }
  return [id, { ...s, invoices: [...s.invoices, inv] }]
}

export function reducer(state: State, action: Action): State {
  const s = state
  switch (action.type) {
    case 'SET_ROLE':
      return { ...s, role: action.role }
    case 'NAVIGATE':
      return { ...s, view: action.view, selectedPatientId: action.patientId ?? (action.view === 'patient' ? s.selectedPatientId : s.selectedPatientId) }
    case 'SET_PREVIEW_LANG':
      return { ...s, previewLang: action.lang }

    // ---------------- Intake ----------------
    case 'START_REGISTRATION': {
      const [id, s1] = nextId(s, 'p')
      const p: Patient = {
        id, name: action.name.trim(), sex: action.sex ?? 'F', age: action.age ?? 0, phone: action.phone, lang: action.lang,
        area: action.area ?? '', referralSource: '', registeredOn: s.today, status: 'prereg',
        whatsappOptInAt: null, dpdpConsentAt: null, medicalHistory: [], alerts: [], historyConfirmedOn: null,
        riskTier: 'medium', recallMonths: 6,
      }
      return log({ ...s1, patients: [...s1.patients, p], selectedPatientId: id }, `Started registration for ${p.name}. Pre-registration link sent on WhatsApp.`, id)
    }
    case 'SIMULATE_PREREG_SUBMIT': {
      const at = addHours(nowDT(s), 0.25)
      return log(
        { ...s, patients: mapById(s.patients, action.patientId, p => ({ ...p, status: 'submitted', pendingSubmission: simulatePreRegSubmission(p, at) })) },
        `${patientName(s, action.patientId)} submitted the pre-registration form`,
        action.patientId,
      )
    }
    case 'MERGE_PREREG': {
      const p = s.patients.find(x => x.id === action.patientId)
      const sub = p?.pendingSubmission
      if (!p || !sub) return s
      const age = 2026 - Number(sub.dob.slice(0, 4))
      const merged: Patient = {
        ...p, status: 'active', sex: sub.sex, age, area: sub.area, occupation: sub.occupation, referralSource: sub.referralSource,
        abha: sub.abha, medicalHistory: sub.medicalHistory, alerts: sub.alerts, historyConfirmedOn: s.today,
        whatsappOptInAt: sub.whatsappOptIn ? sub.submittedAt : null, dpdpConsentAt: sub.dpdpConsent ? sub.submittedAt : null,
        pendingSubmission: undefined,
      }
      return log({ ...s, patients: mapById(s.patients, p.id, () => merged) }, `Reviewed and merged pre-registration for ${p.name}`, p.id)
    }
    case 'CONFIRM_HISTORY':
      return log({ ...s, patients: mapById(s.patients, action.patientId, p => ({ ...p, historyConfirmedOn: s.today })) }, `Medical history confirmed with ${patientName(s, action.patientId)}`, action.patientId)
    case 'UPDATE_PATIENT':
      return { ...s, patients: mapById(s.patients, action.patientId, p => ({ ...p, ...action.patch })) }
    case 'ADD_SIDE_NOTE': {
      const [id, s1] = nextId(s, 'sn')
      return log(
        { ...s1, sideNotes: [...s1.sideNotes, { id, patientId: action.patientId, text: action.text, scope: action.scope, expiresOn: action.expiresOn, author: ACTOR[s.role], createdOn: s.today }] },
        `Added side note for ${patientName(s, action.patientId)}`,
        action.patientId,
      )
    }
    case 'REMOVE_SIDE_NOTE':
      return { ...s, sideNotes: s.sideNotes.filter(n => n.id !== action.id) }

    // ---------------- Diary ----------------
    case 'BOOK_APPOINTMENT': {
      const [id, s1] = nextId(s, 'a')
      const p = s.patients.find(x => x.id === action.patientId)
      const a: Appointment = {
        id, patientId: action.patientId, date: action.date, start: action.start, chair: action.chair, dentistId: action.dentistId,
        procedureId: action.procedureId, minutes: procedureById(action.procedureId).minutes, tooth: action.tooth, note: action.note,
        status: 'booked', reminders: makeReminders(action.date, action.start, nowDT(s)),
        isNewPatient: p ? p.status !== 'active' || p.registeredOn === s.today : false,
      }
      return log({ ...s1, appointments: [...s1.appointments, a] }, `Booked ${procedureById(a.procedureId).name} for ${patientName(s, a.patientId)}`, a.patientId)
    }
    case 'MOVE_APPOINTMENT':
      return {
        ...s,
        appointments: mapById(s.appointments, action.id, a => ({ ...a, date: action.date, start: action.start, chair: action.chair, reminders: makeReminders(action.date, action.start, nowDT(s)) })),
      }
    case 'SET_APPT_STATUS': {
      const a = s.appointments.find(x => x.id === action.id)
      if (!a) return s
      let s1: State = { ...s, appointments: mapById(s.appointments, a.id, x => ({ ...x, status: action.status })) }
      s1 = log(s1, `${patientName(s, a.patientId)}: appointment marked ${action.status}`, a.patientId)
      if (action.status === 'done') {
        s1 = scheduleFollowUps(s1, { ...a, status: 'done' })
        s1 = { ...s1, plans: s1.plans.map(pl => (pl.patientId === a.patientId ? { ...pl, items: pl.items.map(it => (it.procedureId === a.procedureId && (!it.tooth || it.tooth === a.tooth) ? { ...it, done: true } : it)) } : pl)) }
      }
      return s1
    }
    case 'CONFIRM_REMINDER':
      return { ...s, appointments: mapById(s.appointments, action.appointmentId, a => ({ ...a, status: a.status === 'booked' ? 'confirmed' : a.status, reminders: a.reminders.map(r => (r.status === 'sent' || r.status === 'scheduled' ? { ...r, status: 'confirmed' } : r)) })) }
    case 'ADD_WAITLIST': {
      const [id, s1] = nextId(s, 'w')
      const w: WaitlistEntry = { id, patientId: action.patientId, procedureId: action.procedureId, preferred: action.preferred, addedOn: s.today, removeAfter: addDays(s.today, 30) }
      return log({ ...s1, waitlist: [...s1.waitlist, w] }, `Added ${patientName(s, action.patientId)} to the waitlist`, action.patientId)
    }
    case 'FILL_FROM_WAITLIST': {
      const w = s.waitlist.find(x => x.id === action.waitlistId)
      if (!w) return s
      const s1 = reducer({ ...s, waitlist: s.waitlist.filter(x => x.id !== w.id) }, { type: 'BOOK_APPOINTMENT', patientId: w.patientId, procedureId: w.procedureId, date: action.date, start: action.start, chair: action.chair, dentistId: action.dentistId, note: 'Filled from waitlist' })
      return s1
    }

    // ---------------- Case files ----------------
    case 'CREATE_DRAFT_NOTE': {
      const p = s.patients.find(x => x.id === action.patientId)
      if (!p) return s
      const appt = action.appointmentId ? s.appointments.find(a => a.id === action.appointmentId) : undefined
      const draft = action.source === 'audio' ? simulateAudioDraft(p, appt) : simulateScanDraft(p)
      const [id, s1] = nextId(s, 'n')
      const note: Note = {
        id, patientId: p.id, appointmentId: appt?.id, source: action.source, status: 'draft',
        author: appt ? (appt.dentistId === 'd-shaikh' ? 'Dr Shaikh' : 'Dr Mehta') : 'Dr Mehta',
        createdAt: nowDT(s), transcript: draft.transcript, fields: draft.fields, sourceSpans: draft.sourceSpans, confirmedFields: [], addenda: [],
      }
      return log({ ...s1, notes: [...s1.notes, note] }, `AI drafted a case note from ${action.source === 'audio' ? 'dictation' : 'a scanned page'} for ${p.name}`, p.id)
    }
    case 'UPDATE_NOTE_FIELD':
      return { ...s, notes: mapById(s.notes, action.noteId, n => (n.status === 'signed' ? n : { ...n, fields: { ...n.fields, [action.field]: action.value } })) }
    case 'TOGGLE_NOTE_FIELD_CONFIRMED':
      return {
        ...s,
        notes: mapById(s.notes, action.noteId, n =>
          n.status === 'signed' ? n : { ...n, confirmedFields: n.confirmedFields.includes(action.field) ? n.confirmedFields.filter(f => f !== action.field) : [...n.confirmedFields, action.field] },
        ),
      }
    case 'CONFIRM_ALL_NOTE_FIELDS':
      return { ...s, notes: mapById(s.notes, action.noteId, n => (n.status === 'signed' ? n : { ...n, confirmedFields: [...NOTE_FIELD_KEYS] })) }
    case 'SIGN_NOTE': {
      const n = s.notes.find(x => x.id === action.noteId)
      if (!n || n.status === 'signed' || !canSign(n)) return s
      return log({ ...s, notes: mapById(s.notes, n.id, x => ({ ...x, status: 'signed', signedAt: nowDT(s) })) }, `Signed case note for ${patientName(s, n.patientId)}`, n.patientId)
    }
    case 'ADD_ADDENDUM':
      return { ...s, notes: mapById(s.notes, action.noteId, n => ({ ...n, addenda: [...n.addenda, { at: nowDT(s), author: ACTOR[s.role], text: action.text }] })) }

    // ---------------- Follow-ups & calls ----------------
    case 'UPDATE_PROTOCOL':
      return log({ ...s, protocols: s.protocols.map(p => (p.id === action.protocol.id ? { ...action.protocol, editedBy: ACTOR[s.role] } : p)) }, `Edited follow-up protocol "${action.protocol.name}"`)
    case 'RESET_PROTOCOL': {
      const orig = initialState().protocols.find(p => p.id === action.protocolId)
      return orig ? { ...s, protocols: s.protocols.map(p => (p.id === orig.id ? orig : p)) } : s
    }
    case 'SEND_FOLLOWUP':
      return { ...s, followUps: mapById(s.followUps, action.followUpId, f => ({ ...f, status: 'sent' })) }
    case 'RECORD_FOLLOWUP_REPLY':
      return { ...s, followUps: mapById(s.followUps, action.followUpId, f => ({ ...f, reply: action.reply, status: action.flagged ? 'flagged' : 'answered' })) }
    case 'CLOSE_FOLLOWUP':
      return { ...s, followUps: mapById(s.followUps, action.followUpId, f => ({ ...f, status: 'closed' })) }
    case 'RUN_CALL': {
      const c = s.calls.find(x => x.id === action.callId)
      const p = c && s.patients.find(x => x.id === c.patientId)
      if (!c || !p) return s
      const fu = c.followUpId ? s.followUps.find(f => f.id === c.followUpId) : undefined
      const step = fu ? s.protocols.find(pr => pr.id === fu.protocolId)?.steps.find(st => st.id === fu.stepId) : undefined
      const result = simulateCall(c, p, step, action.scenario ?? defaultScenario(p.id))
      // The call happens now (the demo clock stands in for 'when it was due').
      const updated: Call = { ...c, ...result, scheduledAt: nowDT(s) }
      let s1: State = { ...s, calls: mapById(s.calls, c.id, () => updated) }
      if (fu && result.disposition === 'reached') {
        s1 = { ...s1, followUps: mapById(s1.followUps, fu.id, f => ({ ...f, status: result.flag === 'none' ? 'answered' : 'flagged' })) }
      }
      return log(s1, `AI call to ${p.name}: ${result.disposition}${result.flag !== 'none' ? `, flagged ${result.flag}` : ''}`, p.id)
    }
    case 'RESOLVE_ESCALATION': {
      const c = s.calls.find(x => x.id === action.callId)
      if (!c) return s
      let s1: State = { ...s, calls: mapById(s.calls, c.id, x => ({ ...x, resolved: true, resolution: action.resolution, resolvedBy: ACTOR[s.role] })) }
      if (c.followUpId) s1 = { ...s1, followUps: mapById(s1.followUps, c.followUpId, f => ({ ...f, status: 'closed' })) }
      return log(s1, `Escalation for ${patientName(s, c.patientId)} resolved: ${action.resolution}`, c.patientId)
    }
    case 'SCHEDULE_CALL': {
      const p = s.patients.find(x => x.id === action.patientId)
      if (!p) return s
      const settings = s.campaigns.find(c => c.campaign === action.campaign)!
      const [id, s1] = nextId(s, 'c')
      const at = action.at ?? (action.campaign === 'recall' ? toDateTime(addMonths(s.today, p.recallMonths), 11 * 60) : addHours(nowDT(s), 2))
      const call: Call = { id, patientId: p.id, campaign: action.campaign, scheduledAt: at, provider: settings.provider, lang: p.lang, attempt: 0, disposition: 'pending', consentRecorded: false, symptoms: [], flag: 'none', transcript: [], resolved: false }
      return log({ ...s1, calls: [...s1.calls, call] }, `Scheduled ${action.campaign} call for ${p.name}`, p.id)
    }
    case 'UPDATE_CAMPAIGN':
      return { ...s, campaigns: s.campaigns.map(c => (c.campaign === action.campaign ? { ...c, ...action.patch } : c)) }
    case 'SET_RECALL':
      return { ...s, patients: mapById(s.patients, action.patientId, p => ({ ...p, recallMonths: action.months, riskTier: action.riskTier })) }

    // ---------------- Payments ----------------
    case 'ACCEPT_PLAN':
      return { ...s, plans: mapById(s.plans, action.planId, pl => ({ ...pl, status: 'accepted', acceptedOn: s.today })) }
    case 'CREATE_PAYMENT_LINK': {
      const [id, s1] = nextId(s, 'pl')
      const link: PaymentLink = {
        id, patientId: action.patientId, amount: action.amount, purpose: action.purpose, provider: action.provider ?? 'Razorpay', channel: action.channel ?? 'whatsapp',
        createdAt: nowDT(s), expiresAt: addHours(nowDT(s), 24 * 30), status: 'sent', remindersSent: 0,
      }
      return log({ ...s1, payments: [...s1.payments, link] }, `Sent ${link.provider} payment link (₹${action.amount.toLocaleString('en-IN')}) to ${patientName(s, action.patientId)}`, action.patientId)
    }
    case 'ADVANCE_PAYMENT': {
      const l = s.payments.find(x => x.id === action.id)
      if (!l || l.status === 'paid' || l.status === 'expired') return s
      if (l.status === 'sent') return { ...s, payments: mapById(s.payments, l.id, x => ({ ...x, status: 'viewed' })) }
      const gst = /GST|whiten/i.test(l.purpose) ? 18 : 0
      const [invId, s1] = createInvoice(s, l.patientId, l.purpose, l.amount, gst)
      return log({ ...s1, payments: mapById(s1.payments, l.id, x => ({ ...x, status: 'paid', paidAt: nowDT(s), method: 'UPI', invoiceId: invId })) }, `${patientName(s, l.patientId)} paid ₹${l.amount.toLocaleString('en-IN')} by UPI`, l.patientId)
    }
    case 'SEND_PAYMENT_REMINDER':
      return { ...s, payments: mapById(s.payments, action.id, x => ({ ...x, remindersSent: x.remindersSent + 1 })) }
    case 'RECORD_CASH_PAYMENT': {
      const [, s1] = createInvoice(s, action.patientId, action.purpose, action.amount, 0)
      return log(s1, `Recorded cash payment ₹${action.amount.toLocaleString('en-IN')} from ${patientName(s, action.patientId)}`, action.patientId)
    }

    // ---------------- Training & day ops ----------------
    case 'TOGGLE_CHECKLIST':
      return { ...s, checklistDone: s.checklistDone.includes(action.itemId) ? s.checklistDone.filter(i => i !== action.itemId) : [...s.checklistDone, action.itemId] }
    case 'SET_TRAINING_STATUS': {
      const exists = s.training.some(t => t.staffId === action.staffId && t.moduleId === action.moduleId)
      const entry = { staffId: action.staffId, moduleId: action.moduleId, status: action.status, ...(action.status === 'validated' ? { validatedBy: ACTOR[s.role], validatedOn: s.today } : {}) }
      return {
        ...s,
        training: exists ? s.training.map(t => (t.staffId === action.staffId && t.moduleId === action.moduleId ? entry : t)) : [...s.training, entry],
      }
    }

    // ---------------- Guided demo ----------------
    case 'GUIDE_START':
      return applyGuide(0)
    case 'GUIDE_NEXT':
      return s.guideStep === null ? s : s.guideStep >= GUIDE.length - 1 ? s : applyGuide(s.guideStep + 1)
    case 'GUIDE_PREV':
      return s.guideStep === null || s.guideStep === 0 ? s : applyGuide(s.guideStep - 1)
    case 'GUIDE_GOTO':
      return applyGuide(Math.max(0, Math.min(GUIDE.length - 1, action.step)))
    case 'GUIDE_EXIT':
      return { ...s, guideStep: null }
    case 'RESET':
      return initialState()
  }
}

export const canSign = (n: Note) => MANDATORY_NOTE_FIELDS.every(f => n.confirmedFields.includes(f))

export const isFieldEmpty = (n: Note, f: NoteFieldKey) => {
  const v = n.fields[f]
  return Array.isArray(v) ? v.length === 0 : !String(v).trim()
}

// ---------------- Guided demo script ----------------
// Each step lists the domain actions that move the story forward. Going back replays from the start,
// so the state at every step is deterministic.

export const GUIDE_PATIENT_ID = 'p101'

interface GuideDef extends GuideStep {
  actions: (s: State) => Action[]
}

const findNewAppt = (s: State) => s.appointments.find(a => a.patientId === GUIDE_PATIENT_ID)
const findNewNote = (s: State) => s.notes.find(n => n.patientId === GUIDE_PATIENT_ID)
const findNewCall = (s: State) => s.calls.find(c => c.patientId === GUIDE_PATIENT_ID && c.campaign === 'post-op')
const findNewLink = (s: State) => s.payments.find(p => p.patientId === GUIDE_PATIENT_ID)

export const GUIDE: GuideDef[] = [
  {
    title: 'A normal Monday',
    caption: 'This is the morning huddle. Two dentists, two chairs. Red alerts, unpaid balances and AI call escalations are all on one screen.',
    view: 'today',
    actions: () => [],
  },
  {
    title: 'A new patient calls',
    caption: 'Sunita Patil calls with tooth pain. Priya takes only her name and WhatsApp number and sends the pre-registration link. The call takes under a minute.',
    view: 'patient', patientId: GUIDE_PATIENT_ID,
    actions: () => [{ type: 'START_REGISTRATION', name: 'Sunita Patil', phone: '+91 00000 00020', lang: 'mr', sex: 'F', area: 'Example Nagar East' }],
  },
  {
    title: 'She fills the form on her phone',
    caption: 'Sunita fills her medical history in Marathi. Priya reviews each answer and merges it. Her BP medicine becomes a red alert the doctor cannot miss.',
    view: 'patient', patientId: GUIDE_PATIENT_ID,
    actions: () => [{ type: 'SIMULATE_PREREG_SUBMIT', patientId: GUIDE_PATIENT_ID }, { type: 'MERGE_PREREG', patientId: GUIDE_PATIENT_ID }],
  },
  {
    title: 'Booked into a reserved slot',
    caption: 'She goes into today\'s emergency block with Dr Mehta. Booking confirmation goes out on WhatsApp, with reminders queued.',
    view: 'diary',
    actions: s => [{ type: 'BOOK_APPOINTMENT', patientId: GUIDE_PATIENT_ID, date: s.today, start: 13 * 60 + 20, chair: 1, dentistId: 'd-mehta', procedureId: 'extraction', tooth: '36', note: 'Pain lower left' }],
  },
  {
    title: 'The doctor speaks, the AI writes',
    caption: 'After the extraction, Dr Mehta dictates for 40 seconds. The AI drafts a structured note. The consent field is empty: the AI did not hear it, and the screen shows that clearly.',
    view: 'casefiles',
    actions: s => {
      const a = findNewAppt(s)!
      return [{ type: 'SET_APPT_STATUS', id: a.id, status: 'done' }, { type: 'CREATE_DRAFT_NOTE', patientId: GUIDE_PATIENT_ID, source: 'audio', appointmentId: a.id }]
    },
  },
  {
    title: 'Reviewed and signed',
    caption: 'Dr Mehta adds the consent line, checks each field and signs. The note is now locked. Any later change is a dated addendum.',
    view: 'patient', patientId: GUIDE_PATIENT_ID,
    actions: s => {
      const n = findNewNote(s)!
      return [
        { type: 'UPDATE_NOTE_FIELD', noteId: n.id, field: 'consent', value: 'Verbal and written consent for extraction 36. Risks explained.' },
        { type: 'CONFIRM_ALL_NOTE_FIELDS', noteId: n.id },
        { type: 'SIGN_NOTE', noteId: n.id },
      ]
    },
  },
  {
    title: 'Follow-ups set themselves up',
    caption: 'Because the procedure was an extraction, the clinic\'s extraction protocol scheduled a 48-hour AI call and a 7-day WhatsApp check.',
    view: 'followups',
    actions: () => [],
  },
  {
    title: '48 hours later: the AI calls',
    caption: 'The AI calls Sunita in Marathi. Her pain has gone from 4 to 7 and she felt feverish. The call is flagged same-day and lands in the escalation queue with a one-hour deadline.',
    view: 'calls',
    actions: s => [{ type: 'RUN_CALL', callId: findNewCall(s)!.id, scenario: 'worse' }],
  },
  {
    title: 'A human closes the loop',
    caption: 'Dr Mehta reads the transcript, calls Sunita back and books her for tomorrow morning. Nobody has to ask her the same questions again.',
    view: 'calls',
    actions: s => [{ type: 'RESOLVE_ESCALATION', callId: findNewCall(s)!.id, resolution: 'Dr Mehta called back. Suspected dry socket. Booked tomorrow 10:00 for dressing.' }],
  },
  {
    title: 'Payment on her phone',
    caption: 'A Razorpay link goes to her WhatsApp in Marathi. She pays by UPI. A Bill of Supply is generated, because clinical dental care is GST-exempt.',
    view: 'payments',
    actions: () => [
      { type: 'CREATE_PAYMENT_LINK', patientId: GUIDE_PATIENT_ID, amount: 1500, purpose: 'Extraction 36', provider: 'Razorpay' },
    ],
  },
  {
    title: 'Paid',
    caption: 'Status moves from sent to viewed to paid without anyone at the desk chasing it.',
    view: 'payments',
    actions: s => {
      const l = findNewLink(s)!
      return [{ type: 'ADVANCE_PAYMENT', id: l.id }, { type: 'ADVANCE_PAYMENT', id: l.id }]
    },
  },
  {
    title: 'When she comes back',
    caption: 'Months later, anyone who opens Sunita\'s file sees her alerts, every signed note, the AI call, her side notes and her open plan. Her recall call is already scheduled.',
    view: 'patient', patientId: GUIDE_PATIENT_ID,
    actions: () => [
      { type: 'SCHEDULE_CALL', patientId: GUIDE_PATIENT_ID, campaign: 'recall' },
      { type: 'ADD_SIDE_NOTE', patientId: GUIDE_PATIENT_ID, text: 'Runs a tiffin service, mornings are busy. Prefers evening slots. Prefers Marathi.', scope: 'patient' },
    ],
  },
]

export function applyGuide(step: number): State {
  let s: State = { ...initialState(), seq: 100 }
  for (let i = 0; i <= step; i++) {
    for (const a of GUIDE[i].actions(s)) s = reducer(s, a)
  }
  const g = GUIDE[step]
  return { ...s, guideStep: step, view: g.view, selectedPatientId: g.patientId ?? s.selectedPatientId, role: step >= 4 && step <= 5 ? 'doctor' : 'frontdesk' }
}

export const PROCEDURE_IDS = PROCEDURES.map(p => p.id)
