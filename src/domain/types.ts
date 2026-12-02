// Clinic Desk domain types. All data in this prototype is synthetic.

export type Lang = 'en' | 'hi' | 'mr'
export type Role = 'frontdesk' | 'doctor' | 'owner'
export type View =
  | 'today'
  | 'patients'
  | 'patient'
  | 'diary'
  | 'casefiles'
  | 'followups'
  | 'calls'
  | 'payments'
  | 'training'

/** ISO date 'YYYY-MM-DD' */
export type DateStr = string
/** ISO local datetime 'YYYY-MM-DDTHH:MM' */
export type DateTimeStr = string

export type AlertKind = 'allergy' | 'anticoagulant' | 'diabetes' | 'pregnancy' | 'cardiac' | 'other'
export interface Alert {
  kind: AlertKind
  label: string
}

export interface HistoryAnswer {
  question: string
  answer: boolean
  detail?: string
}

export type RiskTier = 'low' | 'medium' | 'high'
export type RecallMonths = 3 | 6 | 12 | 18 | 24

export interface Patient {
  id: string
  name: string
  sex: 'F' | 'M'
  age: number
  phone: string // +91 NNNNN NNNNN (demo numbers are +91 00000 000NN)
  lang: Lang
  area: string // neighbourhood
  occupation?: string
  abha?: string // ABDM health ID, optional
  referralSource: string
  registeredOn: DateStr
  /** prereg = name+mobile captured, waiting for patient to fill the WhatsApp form */
  status: 'prereg' | 'submitted' | 'active'
  whatsappOptInAt: DateTimeStr | null
  dpdpConsentAt: DateTimeStr | null
  medicalHistory: HistoryAnswer[]
  alerts: Alert[]
  /** date the medical history was last confirmed with the patient */
  historyConfirmedOn: DateStr | null
  riskTier: RiskTier
  recallMonths: RecallMonths
  /** patient-submitted form waiting for staff review (status 'submitted') */
  pendingSubmission?: PreRegSubmission
}

export interface PreRegSubmission {
  submittedAt: DateTimeStr
  dob: DateStr
  sex: 'F' | 'M'
  area: string
  occupation: string
  referralSource: string
  abha?: string
  medicalHistory: HistoryAnswer[]
  alerts: Alert[]
  whatsappOptIn: boolean
  dpdpConsent: boolean
}

export interface SideNote {
  id: string
  patientId: string
  text: string
  author: string
  createdOn: DateStr
  expiresOn?: DateStr
  scope: 'patient' | 'family'
}

export type ProcedureId =
  | 'consult'
  | 'scaling'
  | 'filling'
  | 'rct'
  | 'extraction'
  | 'surgical-extraction'
  | 'crown'
  | 'implant'
  | 'srp'
  | 'ortho-adjust'
  | 'denture'
  | 'whitening'
  | 'emergency'

export interface Procedure {
  id: ProcedureId
  name: string
  minutes: number // multiple of 10 (10-minute scheduling grid)
  fee: number // INR
  gstRate: 0 | 18 // cosmetic procedures attract 18% GST; clinical care is exempt
  colour: string // CSS colour for diary blocks
  protocolId?: string
}

export interface Dentist {
  id: string
  name: string
  short: string
  speciality: string
}

export interface Staff {
  id: string
  name: string
  role: 'Front desk' | 'Assistant' | 'Dentist' | 'Owner'
  joinedOn: DateStr
}

export type ApptStatus = 'booked' | 'confirmed' | 'arrived' | 'in-chair' | 'done' | 'no-show' | 'cancelled'

export interface Reminder {
  kind: 'booking' | '48h' | '24h'
  channel: 'whatsapp' | 'sms'
  at: DateTimeStr
  status: 'scheduled' | 'sent' | 'confirmed' | 'no-reply'
}

export interface Appointment {
  id: string
  patientId: string
  date: DateStr
  start: number // minutes from midnight
  minutes: number
  chair: 1 | 2
  dentistId: string
  procedureId: ProcedureId
  tooth?: string // FDI notation, e.g. '36'
  status: ApptStatus
  reminders: Reminder[]
  isNewPatient?: boolean
  note?: string
}

export interface ReservedBlock {
  id: string
  date: DateStr
  chair: 1 | 2
  start: number
  minutes: number
  kind: 'new-patient' | 'emergency'
}

export interface WaitlistEntry {
  id: string
  patientId: string
  procedureId: ProcedureId
  preferred: string // e.g. 'Weekday evenings, Dr Mehta'
  addedOn: DateStr
  removeAfter: DateStr
}

export type StepChannel = 'ai-call' | 'whatsapp' | 'visit'

export interface ProtocolStep {
  id: string
  offsetHours: number // from procedure completion
  channel: StepChannel
  purpose: string
  questions: string[]
  redFlags: string[]
  expected: string // expected recovery trajectory at this point
}

export interface Protocol {
  id: string
  procedureId: ProcedureId
  name: string
  steps: ProtocolStep[]
  basis: string // short note on where the default timings come from
  editedBy?: string
}

export type FollowUpStatus = 'scheduled' | 'due' | 'sent' | 'answered' | 'flagged' | 'closed'

export interface FollowUp {
  id: string
  patientId: string
  appointmentId: string
  protocolId: string
  stepId: string
  dueAt: DateTimeStr
  status: FollowUpStatus
  callId?: string
  reply?: string
}

export type Campaign = 'post-op' | 'recall' | 'payment'
export type Disposition = 'pending' | 'reached' | 'no-answer' | 'voicemail' | 'declined' | 'wrong-number'
export type FlagLevel = 'none' | 'next-day' | 'same-day' | 'emergency'

export interface TranscriptLine {
  speaker: 'ai' | 'patient' | 'staff'
  text: string
}

export interface Call {
  id: string
  patientId: string
  campaign: Campaign
  followUpId?: string
  scheduledAt: DateTimeStr
  provider: string
  lang: Lang
  attempt: number
  disposition: Disposition
  consentRecorded: boolean
  painScore?: number
  painTrend?: 'better' | 'same' | 'worse'
  symptoms: string[]
  medsAdherent?: boolean
  flag: FlagLevel
  transcript: TranscriptLine[]
  summary?: string
  resolved: boolean
  resolution?: string
  resolvedBy?: string
}

export interface CampaignSettings {
  campaign: Campaign
  label: string
  provider: string
  category: 'service' | 'promotional'
  numberSeries: '1600' | '140'
  callingWindow: string
  needsExplicitConsent: boolean
  retryAfterHours: number
  fallback: 'whatsapp' | 'sms' | 'none'
}

export interface NoteFinding {
  tooth: string
  surface?: string
  finding: string
}
export interface NoteProcedure {
  tooth: string
  procedure: string
  material?: string
  anaesthetic?: string
}
export interface Prescription {
  drug: string
  dose: string
  frequency: string
  days: number
}

export interface NoteFields {
  chiefComplaint: string
  historyUpdate: string
  extraOral: string
  intraOral: string
  findings: NoteFinding[]
  diagnosis: string
  procedures: NoteProcedure[]
  prescriptions: Prescription[]
  consent: string
  postOp: string
  nextVisit: string
}
export type NoteFieldKey = keyof NoteFields

export interface Note {
  id: string
  patientId: string
  appointmentId?: string
  source: 'audio' | 'scan' | 'typed'
  status: 'draft' | 'signed'
  author: string
  createdAt: DateTimeStr
  signedAt?: DateTimeStr
  transcript?: string // what the AI heard / read
  fields: NoteFields
  /** per-field quote from the transcript the AI used, for verification */
  sourceSpans: Partial<Record<NoteFieldKey, string>>
  /** fields the doctor has checked (or marked N/A) */
  confirmedFields: NoteFieldKey[]
  addenda: { at: DateTimeStr; author: string; text: string }[]
}

export interface PlanItem {
  procedureId: ProcedureId
  tooth?: string
  fee: number
  done: boolean
}
export interface TreatmentPlan {
  id: string
  patientId: string
  createdOn: DateStr
  items: PlanItem[]
  status: 'proposed' | 'accepted' | 'completed'
  acceptedOn?: DateStr
  depositRequired: number
}

export type PaymentStatus = 'sent' | 'viewed' | 'paid' | 'expired'
export interface PaymentLink {
  id: string
  patientId: string
  amount: number
  purpose: string
  provider: 'Razorpay' | 'Cashfree' | 'PhonePe'
  channel: 'whatsapp' | 'sms'
  createdAt: DateTimeStr
  expiresAt: DateTimeStr
  status: PaymentStatus
  paidAt?: DateTimeStr
  method?: 'UPI' | 'Card' | 'Netbanking'
  remindersSent: number
  invoiceId?: string
}

export interface InvoiceLine {
  description: string
  amount: number
  gstRate: 0 | 18
}
export interface Invoice {
  id: string
  number: string // e.g. BOS/26-27/0142 (Bill of Supply) or INV/... when GST applies
  patientId: string
  date: DateStr
  lines: InvoiceLine[]
  paid: number
}

export interface TrainingModule {
  id: string
  title: string
  forRole: 'Front desk' | 'Assistant' | 'All'
  window: 'Day 1' | 'Week 1' | 'Day 30' | 'Day 60' | 'Day 90'
  minutes: number
  steps: string[]
  why: string
  source: string
  practiceView?: View // screen where this is practised
}

export type TrainingStatus = 'assigned' | 'in-progress' | 'validated'
export interface TrainingProgress {
  staffId: string
  moduleId: string
  status: TrainingStatus
  validatedBy?: string
  validatedOn?: DateStr
}

export interface ChecklistItem {
  id: string
  list: 'open' | 'close'
  text: string
  why?: string
}

export interface PhoneScript {
  id: string
  title: string
  situation: string
  lines: { cue: string; say: string }[]
}

export interface ActivityEntry {
  at: DateTimeStr
  actor: string
  text: string
  patientId?: string
}

export interface GuideStep {
  title: string
  caption: string
  view: View
  patientId?: string
}

export interface State {
  today: DateStr
  now: number // minutes from midnight, demo clock
  role: Role
  view: View
  selectedPatientId: string | null
  previewLang: Lang
  seq: number
  patients: Patient[]
  sideNotes: SideNote[]
  appointments: Appointment[]
  blocks: ReservedBlock[]
  waitlist: WaitlistEntry[]
  protocols: Protocol[]
  followUps: FollowUp[]
  calls: Call[]
  campaigns: CampaignSettings[]
  notes: Note[]
  plans: TreatmentPlan[]
  payments: PaymentLink[]
  invoices: Invoice[]
  staff: Staff[]
  training: TrainingProgress[]
  checklistDone: string[] // ChecklistItem ids done today
  activity: ActivityEntry[]
  guideStep: number | null
}
